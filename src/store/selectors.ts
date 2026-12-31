import type { AppStateData, BranchId, NotificationItem } from '../types/domain';
import { getBranchRetailStock, isRentalOverdue } from '../lib/calculations';
import { todayIso } from '../lib/utils';

export function selectDashboardKpis(data: AppStateData, branchId: BranchId | 'all') {
  const inBranch = (bId: string) => branchId === 'all' || bId === branchId;
  const today = todayIso();

  const activeAssets = data.assets.filter((a) => !a.archived && inBranch(a.branchId));
  const availableAssets = activeAssets.filter((a) => a.status === 'available');
  const retailUnits = data.skus.reduce((sum, s) => sum + getBranchRetailStock(s, branchId), 0);
  const lowStockSkus = data.skus.filter((s) => getBranchRetailStock(s, branchId) <= s.reorderLevel);

  const branchRentals = data.rentals.filter((r) => inBranch(r.branchId));
  const activeRentals = branchRentals.filter(
    (r) => r.status === 'checked_out' || r.status === 'overdue' || r.status === 'reserved'
  );
  const overdueRentals = branchRentals.filter((r) => isRentalOverdue(r, today));

  const membershipRedemptions = branchRentals
    .filter((r) => r.status !== 'cancelled')
    .reduce((sum, r) => sum + r.planCreditUsed, 0);

  const branchReturns = data.returns.filter((r) => inBranch(r.branchId));
  const pendingInspections = branchReturns.filter((r) => r.reviewDecision === 'pending' || r.holdStatus === 'held');

  const validSales = data.sales.filter((s) => inBranch(s.branchId) && s.status !== 'voided' && s.status !== 'draft');
  const totalSales = validSales.reduce((sum, s) => sum + s.grandTotal, 0);
  const totalBillingDue = data.billing
    .filter((b) => inBranch(b.branchId) && b.status !== 'voided')
    .reduce((sum, b) => sum + b.dueAmount, 0);

  const totalDeposits = data.members
    .filter((m) => inBranch(m.branchId) && m.status !== 'archived')
    .reduce((sum, m) => sum + m.depositHeld, 0);

  return {
    totalAssets: activeAssets.length,
    availableAssets: availableAssets.length,
    retailUnits,
    lowStockCount: lowStockSkus.length,
    activeRentals: activeRentals.length,
    checkedOutCount: branchRentals.filter((r) => r.status === 'checked_out' || r.status === 'overdue').length,
    reservedCount: branchRentals.filter((r) => r.status === 'reserved').length,
    overdueReturns: overdueRentals.length,
    membershipRedemptions,
    pendingInspections: pendingInspections.length,
    totalSales,
    salesCount: validSales.length,
    totalBillingDue,
    totalDeposits,
    activeMembers: data.members.filter((m) => inBranch(m.branchId) && m.status === 'active').length,
    expiringMembers: data.members.filter((m) => inBranch(m.branchId) && (m.status === 'expiring_soon' || m.status === 'expired')).length,
  };
}

export function selectNotifications(data: AppStateData, branchId: BranchId | 'all'): NotificationItem[] {
  const inBranch = (bId: string) => branchId === 'all' || bId === branchId;
  const today = todayIso();
  const items: NotificationItem[] = [];

  for (const r of data.rentals) {
    if (!inBranch(r.branchId)) continue;
    if (isRentalOverdue(r, today)) {
      const m = data.members.find((x) => x.id === r.memberId);
      items.push({
        id: `NT-OV-${r.id}`,
        title: `Overdue rental ${r.reservationCode}`,
        detail: `${m?.alias ?? 'Member'} was due ${r.dueDate}.`,
        severity: 'danger',
        route: '/rentals?status=overdue',
        timestamp: r.updatedAt,
        read: false,
      });
    }
  }

  for (const rt of data.returns) {
    if (!inBranch(rt.branchId)) continue;
    if (rt.reviewDecision === 'pending') {
      items.push({
        id: `NT-RT-${rt.id}`,
        title: `Pending review ${rt.returnCode}`,
        detail: `${rt.enteredCondition}${rt.missingPartsNote ? ` — ${rt.missingPartsNote}` : ''}`,
        severity: 'warning',
        route: '/returns?filter=pending',
        timestamp: rt.updatedAt,
        read: false,
      });
    }
  }

  for (const m of data.members) {
    if (!inBranch(m.branchId)) continue;
    if (m.status === 'expiring_soon' || m.status === 'expired') {
      items.push({
        id: `NT-MEM-${m.id}`,
        title: m.status === 'expired' ? `Expired membership: ${m.memberCode}` : `Expiring soon: ${m.memberCode}`,
        detail: `${m.alias} • Renewal ${m.renewalDate}`,
        severity: m.status === 'expired' ? 'danger' : 'info',
        route: '/members',
        timestamp: m.updatedAt,
        read: false,
      });
    }
  }

  return items.slice(0, 12);
}

export function selectAssetDistribution(data: AppStateData, branchId: BranchId | 'all') {
  const inBranch = (bId: string) => branchId === 'all' || bId === branchId;
  const counts: Record<string, number> = {
    Available: 0,
    Reserved: 0,
    'Rented Out': 0,
    'In Review': 0,
    Held: 0,
    Maintenance: 0,
  };
  for (const a of data.assets) {
    if (a.archived || !inBranch(a.branchId)) continue;
    switch (a.status) {
      case 'available':
        counts.Available++;
        break;
      case 'reserved':
        counts.Reserved++;
        break;
      case 'rented_out':
        counts['Rented Out']++;
        break;
      case 'in_review':
        counts['In Review']++;
        break;
      case 'held':
        counts.Held++;
        break;
      case 'maintenance':
        counts.Maintenance++;
        break;
    }
  }
  const colors: Record<string, string> = {
    Available: '#0ea5e9',
    Reserved: '#facc15',
    'Rented Out': '#f43f5e',
    'In Review': '#f59e0b',
    Held: '#e11d48',
    Maintenance: '#64748b',
  };
  return Object.entries(counts)
    .filter(([, value]) => value > 0)
    .map(([name, value]) => ({ name, value, color: colors[name] }));
}

export function selectCategoryStockChart(data: AppStateData, branchId: BranchId | 'all') {
  const inBranch = (bId: string) => branchId === 'all' || bId === branchId;
  const map = new Map<string, { category: string; retailUnits: number; rentalAssets: number }>();
  for (const s of data.skus) {
    const entry = map.get(s.category) ?? { category: s.category.split(' ')[0], retailUnits: 0, rentalAssets: 0 };
    entry.retailUnits += getBranchRetailStock(s, branchId);
    entry.rentalAssets += data.assets.filter((a) => !a.archived && a.skuId === s.id && inBranch(a.branchId)).length;
    map.set(s.category, entry);
  }
  return Array.from(map.values());
}
