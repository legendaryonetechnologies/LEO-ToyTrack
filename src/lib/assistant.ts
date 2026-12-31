import type { AppStateData, BranchId } from '../types/domain';
import { getBranchRetailStock, isRentalOverdue } from './calculations';
import { formatCurrency, todayIso } from './utils';

export interface AssistantLink {
  label: string;
  route: string;
  meta: string;
}

export interface AssistantAnswer {
  query: string;
  summary: string;
  appliedFilter: string;
  highlights: Array<{ label: string; value: string }>;
  links: AssistantLink[];
  supported: boolean;
}

export const SUGGESTED_ASSISTANT_QUESTIONS = [
  'Which rentals are overdue right now?',
  'How many returns are pending review?',
  'Show toy stock summary and low retail stock SKUs',
  'Which memberships are expiring soon or expired?',
  'Summarize active rentals and redemptions',
  'What is our total retail sales and billing due?',
];

export function runLocalAssistant(
  data: AppStateData,
  branchId: BranchId | 'all',
  rawQuery: string
): AssistantAnswer {
  const q = rawQuery.trim().toLowerCase();
  const branchLabel =
    branchId === 'all'
      ? 'All Branches'
      : data.branches.find((b) => b.id === branchId)?.name ?? branchId;
  const inBranch = (bId: string) => branchId === 'all' || bId === branchId;
  const today = todayIso();

  if (!q) {
    return {
      query: rawQuery,
      summary: 'Enter a question about toy stock, rentals, overdue returns, memberships, reviews, or sales.',
      appliedFilter: `Scope: ${branchLabel}`,
      highlights: [],
      links: [],
      supported: false,
    };
  }

  // Explicitly abstain on predictive, safety, legal, medical, or external market queries
  const unsupportedKeywords = ['predict', 'forecast', 'stock market', 'weather', 'legal', 'medical', 'safety rating', 'recommend'];
  if (unsupportedKeywords.some((k) => q.includes(k))) {
    return {
      query: rawQuery,
      summary:
        'I cannot answer that request from the stored local records. This simulated assistant only summarizes verified counts for toy stock, rentals, overdue returns, memberships, reviews, retail sales, and billing — it does not make predictions, safety recommendations, or call external AI.',
      appliedFilter: `Branch: ${branchLabel} • Abstained (unsupported request type)`,
      highlights: [],
      links: [
        { label: 'Open Dashboard', route: '/', meta: 'View all live KPIs' },
        { label: 'Open Report Centre', route: '/reports', meta: 'Explore filtered exports' },
      ],
      supported: false,
    };
  }

  // Overdue rentals
  if (q.includes('overdue') || q.includes('late')) {
    const overdue = data.rentals.filter((r) => inBranch(r.branchId) && isRentalOverdue(r, today));
    return {
      query: rawQuery,
      summary:
        overdue.length > 0
          ? `Found ${overdue.length} overdue rental(s) in ${branchLabel} based on due date < ${today}.`
          : `There are currently 0 overdue rentals in ${branchLabel} as of ${today}.`,
      appliedFilter: `Branch: ${branchLabel} • Filter: dueDate < ${today} & status in (checked_out, overdue)`,
      highlights: [
        { label: 'Overdue Rentals', value: String(overdue.length) },
        { label: 'Checked Out Total', value: String(data.rentals.filter((r) => inBranch(r.branchId) && (r.status === 'checked_out' || r.status === 'overdue')).length) },
      ],
      links: overdue.slice(0, 6).map((r) => {
        const m = data.members.find((x) => x.id === r.memberId);
        const a = data.assets.find((x) => x.id === r.assetId);
        return {
          label: `${r.reservationCode} — ${m?.alias ?? 'Member'} (${a?.assetCode ?? 'Asset'})`,
          route: '/rentals?status=overdue',
          meta: `Due ${r.dueDate}`,
        };
      }),
      supported: true,
    };
  }

  // Returns / inspections / held
  if (q.includes('return') || q.includes('review') || q.includes('inspect') || q.includes('held')) {
    const pending = data.returns.filter((r) => inBranch(r.branchId) && r.reviewDecision === 'pending');
    const held = data.returns.filter((r) => inBranch(r.branchId) && r.holdStatus === 'held');
    const fees = data.returns
      .filter((r) => inBranch(r.branchId))
      .reduce((sum, r) => sum + r.feeAmount, 0);
    return {
      query: rawQuery,
      summary: `In ${branchLabel}, there are ${pending.length} return record(s) awaiting manual review and ${held.length} asset(s) currently held. Total recorded return fees: ${formatCurrency(fees)}.`,
      appliedFilter: `Branch: ${branchLabel} • Source: returns queue`,
      highlights: [
        { label: 'Pending Review', value: String(pending.length) },
        { label: 'Held Assets', value: String(held.length) },
        { label: 'Recorded Fees', value: formatCurrency(fees) },
      ],
      links: [...pending, ...held.filter((h) => h.reviewDecision !== 'pending')]
        .slice(0, 6)
        .map((r) => ({
          label: `${r.returnCode} — ${r.enteredCondition}`,
          route: '/returns?filter=pending',
          meta: r.holdStatus === 'held' ? 'Held' : 'Pending',
        })),
      supported: true,
    };
  }

  // Stock / catalogue / sku / low stock
  if (q.includes('stock') || q.includes('sku') || q.includes('catalogue') || q.includes('inventory') || q.includes('toy')) {
    const activeAssets = data.assets.filter((a) => !a.archived && inBranch(a.branchId));
    const availableAssets = activeAssets.filter((a) => a.status === 'available');
    const retailUnits = data.skus.reduce((sum, s) => sum + getBranchRetailStock(s, branchId), 0);
    const lowSkus = data.skus.filter((s) => getBranchRetailStock(s, branchId) <= s.reorderLevel);
    return {
      query: rawQuery,
      summary: `${branchLabel} holds ${activeAssets.length} active rental asset copies (${availableAssets.length} available now) and ${retailUnits} retail stock units across ${data.skus.length} SKUs. ${lowSkus.length} SKU(s) are at or below reorder level.`,
      appliedFilter: `Branch: ${branchLabel} • Source: skus + assets`,
      highlights: [
        { label: 'Rental Assets', value: String(activeAssets.length) },
        { label: 'Available Copies', value: String(availableAssets.length) },
        { label: 'Retail Units', value: String(retailUnits) },
        { label: 'Low Stock SKUs', value: String(lowSkus.length) },
      ],
      links: lowSkus.slice(0, 6).map((s) => ({
        label: `${s.sku} — ${s.name}`,
        route: `/catalogue?search=${encodeURIComponent(s.sku)}`,
        meta: `Retail: ${getBranchRetailStock(s, branchId)} / Reorder ${s.reorderLevel}`,
      })),
      supported: true,
    };
  }

  // Members / subscription / expiring / renewals
  if (q.includes('member') || q.includes('plan') || q.includes('expir') || q.includes('renew') || q.includes('credit')) {
    const members = data.members.filter((m) => inBranch(m.branchId) && m.status !== 'archived');
    const expiring = members.filter((m) => m.status === 'expiring_soon' || m.status === 'expired');
    const totalCredits = members.reduce((sum, m) => sum + m.creditBalance, 0);
    return {
      query: rawQuery,
      summary: `${branchLabel} has ${members.length} active/managed adult member profiles holding ${totalCredits} total plan credits. ${expiring.length} membership(s) are expiring soon or expired.`,
      appliedFilter: `Branch: ${branchLabel} • Source: members (excludes archived)`,
      highlights: [
        { label: 'Members', value: String(members.length) },
        { label: 'Expiring / Expired', value: String(expiring.length) },
        { label: 'Total Credits', value: String(totalCredits) },
      ],
      links: expiring.slice(0, 6).map((m) => ({
        label: `${m.memberCode} — ${m.alias}`,
        route: '/members',
        meta: `${m.status.replace('_', ' ')} • Renew ${m.renewalDate}`,
      })),
      supported: true,
    };
  }

  // Rentals / redemptions / reserved
  if (q.includes('rental') || q.includes('reserv') || q.includes('redemption') || q.includes('active')) {
    const active = data.rentals.filter(
      (r) => inBranch(r.branchId) && (r.status === 'reserved' || r.status === 'checked_out' || r.status === 'overdue')
    );
    const creditsUsed = data.rentals
      .filter((r) => inBranch(r.branchId) && r.status !== 'cancelled')
      .reduce((sum, r) => sum + r.planCreditUsed, 0);
    return {
      query: rawQuery,
      summary: `${branchLabel} has ${active.length} active rental/reservation record(s). Total membership plan credits redeemed across recorded rentals: ${creditsUsed}.`,
      appliedFilter: `Branch: ${branchLabel} • Source: rentals`,
      highlights: [
        { label: 'Active / Reserved', value: String(active.length) },
        { label: 'Credits Redeemed', value: String(creditsUsed) },
      ],
      links: active.slice(0, 6).map((r) => ({
        label: `${r.reservationCode} — ${r.status.replace('_', ' ')}`,
        route: '/rentals',
        meta: `${r.startDate} → ${r.dueDate}`,
      })),
      supported: true,
    };
  }

  // Sales / billing / invoice / due / deposit
  if (q.includes('sale') || q.includes('bill') || q.includes('invoice') || q.includes('due') || q.includes('deposit') || q.includes('revenue')) {
    const validSales = data.sales.filter((s) => inBranch(s.branchId) && s.status !== 'voided' && s.status !== 'draft');
    const salesTotal = validSales.reduce((sum, s) => sum + s.grandTotal, 0);
    const billingDue = data.billing
      .filter((b) => inBranch(b.branchId) && b.status !== 'voided')
      .reduce((sum, b) => sum + b.dueAmount, 0);
    const depositsHeld = data.members
      .filter((m) => inBranch(m.branchId) && m.status !== 'archived')
      .reduce((sum, m) => sum + m.depositHeld, 0);
    return {
      query: rawQuery,
      summary: `In ${branchLabel}, posted retail sales total ${formatCurrency(salesTotal)} across ${validSales.length} invoice(s). Outstanding billing due is ${formatCurrency(billingDue)}, and refundable member deposits held total ${formatCurrency(depositsHeld)}.`,
      appliedFilter: `Branch: ${branchLabel} • Source: sales + billing + members`,
      highlights: [
        { label: 'Retail Sales', value: formatCurrency(salesTotal) },
        { label: 'Billing Due', value: formatCurrency(billingDue) },
        { label: 'Deposits Held', value: formatCurrency(depositsHeld) },
      ],
      links: [
        { label: 'Open Retail Sales & POS', route: '/retail', meta: `${validSales.length} posted invoices` },
        { label: 'Open Billing Ledger', route: '/billing', meta: `Due: ${formatCurrency(billingDue)}` },
      ],
      supported: true,
    };
  }

  return {
    query: rawQuery,
    summary:
      'I cannot answer that request from the stored local records. This simulated assistant only summarizes verified counts for toy stock, rentals, overdue returns, memberships, reviews, retail sales, and billing — it does not make predictions, safety recommendations, or call external AI.',
    appliedFilter: `Branch: ${branchLabel} • No matching rule`,
    highlights: [],
    links: [
      { label: 'Open Dashboard', route: '/', meta: 'View all live KPIs' },
      { label: 'Open Report Centre', route: '/reports', meta: 'Explore filtered exports' },
    ],
    supported: false,
  };
}
