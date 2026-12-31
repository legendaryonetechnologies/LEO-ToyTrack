import { create } from 'zustand';
import { addDays, format } from 'date-fns';
import type {
  AppSettings,
  AppStateData,
  AssetStockStatus,
  AuditLogEntry,
  BillingRecord,
  Branch,
  BranchId,
  CommunicationTemplate,
  Member,
  ModuleKey,
  PurchaseReceipt,
  RentalReservation,
  ReturnCondition,
  ReturnReviewRecord,
  ReviewDecision,
  RoleId,
  SaleLineItem,
  SimulatedMessageLog,
  StockMovement,
  SubscriptionPlan,
  Supplier,
  TimelineEvent,
  ToyAsset,
  ToySku,
} from '../types/domain';
import { buildSeedData } from '../data/seed';
import { generateToySvgDataUrl } from '../data/toyArt';
import { stateRepository } from '../repositories/storageAdapter';
import { getRoleMeta } from '../lib/permissions';
import {
  calculateLateDays,
  getBranchRetailStock,
  summarizeSaleLines,
  validateReservationInput,
} from '../lib/calculations';
import { createId, nextDocCode, nowIso, roundCurrency, todayIso } from '../lib/utils';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message?: string;
}

interface ActionResult {
  ok: boolean;
  error?: string;
  id?: string;
}

interface AppStore {
  data: AppStateData;
  activeRole: RoleId;
  activeBranchId: BranchId | 'all';
  toasts: ToastItem[];

  // UI / session
  setRole: (role: RoleId) => void;
  setActiveBranch: (branchId: BranchId | 'all') => void;
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;

  // Settings / Backup / Reset
  updateSettings: (partial: Partial<AppSettings>) => void;
  addBranch: (branch: Omit<Branch, 'id'>) => ActionResult;
  updateBranch: (id: string, partial: Partial<Branch>) => void;
  restoreBackup: (nextData: AppStateData) => ActionResult;
  resetDemoData: () => void;

  // Module 01: Catalogue & Assets
  upsertSku: (sku: Omit<ToySku, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => ActionResult;
  toggleSkuActive: (skuId: string) => void;
  createAsset: (params: {
    skuId: string;
    branchId: BranchId;
    conditionSummary: ToyAsset['conditionSummary'];
    notes?: string;
  }) => ActionResult;
  updateAsset: (assetId: string, partial: Partial<Pick<ToyAsset, 'branchId' | 'status' | 'conditionSummary' | 'missingPartsFlag' | 'notes'>>) => ActionResult;
  toggleArchiveAsset: (assetId: string) => void;

  // Module 02: Members & Plans
  upsertMember: (member: Omit<Member, 'id' | 'memberCode' | 'createdAt' | 'updatedAt' | 'creditLedger' | 'timeline'> & { id?: string }) => ActionResult;
  renewMember: (memberId: string, planId?: string) => ActionResult;
  adjustMemberCredit: (memberId: string, delta: number, note: string) => ActionResult;
  archiveMember: (memberId: string) => void;
  upsertPlan: (plan: Omit<SubscriptionPlan, 'id'> & { id?: string }) => ActionResult;

  // Module 03: Rentals & Reservations
  createReservation: (params: {
    branchId: BranchId;
    memberId: string;
    assetId: string;
    startDate: string;
    dueDate: string;
    planCreditUsed: number;
    conditionNoteOut: string;
    depositAllocated?: number;
  }) => ActionResult;
  checkoutReservation: (rentalId: string, conditionNoteOut?: string) => ActionResult;
  cancelReservation: (rentalId: string, reason: string) => ActionResult;

  // Module 04: Returns & Review
  logReturnIntake: (params: {
    rentalId: string;
    returnDate: string;
    enteredCondition: ReturnCondition;
    missingPartsNote: string;
    damageOrMissingFee: number;
    notes?: string;
  }) => ActionResult;
  reviewReturnRecord: (params: {
    returnId: string;
    reviewDecision: ReviewDecision;
    holdStatus: 'held' | 'released';
    damageOrMissingFee: number;
    lateFeeAmount: number;
    notes: string;
  }) => ActionResult;

  // Module 05: Retail Sales & Purchases
  upsertSupplier: (supplier: Omit<Supplier, 'id'> & { id?: string }) => ActionResult;
  createPurchaseReceipt: (params: {
    branchId: BranchId;
    supplierId: string;
    skuId: string;
    quantity: number;
    unitCost: number;
    receiptDate: string;
    notes?: string;
  }) => ActionResult;
  reversePurchaseReceipt: (purchaseId: string, reason: string) => ActionResult;
  createRetailSale: (params: {
    branchId: BranchId;
    customerAlias: string;
    memberId?: string;
    saleDate: string;
    lines: SaleLineItem[];
    amountPaid: number;
    notes?: string;
  }) => ActionResult;
  voidRetailSale: (saleId: string, reason: string) => ActionResult;
  recordStockDiscrepancy: (params: {
    branchId: BranchId;
    skuId: string;
    quantityDelta: number;
    reason: string;
  }) => ActionResult;

  // Module 06: Billing
  recordBillingPayment: (billingId: string, amount: number, note?: string) => ActionResult;
  recordDepositRefund: (memberId: string, amount: number, note?: string) => ActionResult;
  voidBillingEntry: (billingId: string, reason: string) => ActionResult;

  // Communications
  upsertTemplate: (tpl: Omit<CommunicationTemplate, 'id'> & { id?: string }) => void;
  logSimulatedMessage: (msg: Omit<SimulatedMessageLog, 'id' | 'createdAt'>) => ActionResult;
  markMessageSimulatedSent: (msgId: string) => void;
}

function loadInitialData(): AppStateData {
  const existing = stateRepository.load();
  if (existing && existing.skus && existing.branches && existing.members) {
    return existing;
  }
  const seeded = buildSeedData();
  stateRepository.save(seeded);
  return seeded;
}

function makeAudit(
  role: RoleId,
  branchId: BranchId | 'all',
  module: ModuleKey | 'system',
  action: string,
  reference: string,
  summary: string
): AuditLogEntry {
  const meta = getRoleMeta(role);
  return {
    id: createId('AUD'),
    timestamp: nowIso(),
    branchId,
    actor: meta.defaultActorName,
    role,
    module,
    action,
    reference,
    summary,
  };
}

function makeTimeline(role: RoleId, action: string, note: string): TimelineEvent {
  const meta = getRoleMeta(role);
  return {
    id: createId('EV'),
    timestamp: nowIso(),
    actor: meta.defaultActorName,
    role,
    action,
    note,
  };
}

export const useAppStore = create<AppStore>((set, get) => {
  const commit = (updater: (prev: AppStateData) => AppStateData) => {
    set((state) => {
      const next = updater(state.data);
      stateRepository.save(next);
      return { data: next };
    });
  };

  return {
    data: loadInitialData(),
    activeRole: 'super_admin',
    activeBranchId: 'all',
    toasts: [],

    setRole: (role) => {
      set({ activeRole: role });
      get().pushToast({
        type: 'info',
        title: `Switched demo role`,
        message: `Now viewing as ${getRoleMeta(role).label} (not secure authentication).`,
      });
    },

    setActiveBranch: (branchId) => set({ activeBranchId: branchId }),

    pushToast: (toast) => {
      const id = createId('TST');
      set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
      setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, 4200);
    },

    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

    updateSettings: (partial) => {
      const role = get().activeRole;
      commit((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...partial },
        auditLogs: [
          makeAudit(role, 'all', 'settings', 'SETTINGS_UPDATED', 'SETTINGS', 'Updated application settings.'),
          ...prev.auditLogs,
        ],
      }));
      get().pushToast({ type: 'success', title: 'Settings saved locally' });
    },

    addBranch: (branch) => {
      const data = get().data;
      if (data.branches.some((b) => b.code.toLowerCase() === branch.code.toLowerCase())) {
        return { ok: false, error: `Branch code "${branch.code}" already exists.` };
      }
      const id = `BR-${branch.code.toUpperCase()}`;
      const newBranch: Branch = { ...branch, id };
      commit((prev) => ({
        ...prev,
        branches: [...prev.branches, newBranch],
        skus: prev.skus.map((s) => ({
          ...s,
          retailStockByBranch: { ...s.retailStockByBranch, [id]: 0 },
        })),
        auditLogs: [
          makeAudit(get().activeRole, id, 'settings', 'BRANCH_ADDED', branch.code, `Added branch ${branch.name}.`),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, id };
    },

    updateBranch: (id, partial) => {
      commit((prev) => ({
        ...prev,
        branches: prev.branches.map((b) => (b.id === id ? { ...b, ...partial } : b)),
      }));
    },

    restoreBackup: (nextData) => {
      try {
        stateRepository.save(nextData);
        set({ data: nextData, activeBranchId: 'all' });
        get().pushToast({ type: 'success', title: 'Backup restored', message: 'Validated local dataset loaded.' });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Failed to save restored backup to localStorage.' };
      }
    },

    resetDemoData: () => {
      const seeded = buildSeedData();
      stateRepository.save(seeded);
      set({ data: seeded, activeBranchId: 'all' });
      get().pushToast({ type: 'info', title: 'Demo data reset', message: 'Initial synthetic fixtures restored.' });
    },

    upsertSku: (input) => {
      const role = get().activeRole;
      const data = get().data;
      const duplicate = data.skus.find(
        (s) => s.sku.toLowerCase() === input.sku.trim().toLowerCase() && s.id !== input.id
      );
      if (duplicate) {
        return { ok: false, error: `SKU "${input.sku}" already exists.` };
      }
      const ts = nowIso();
      if (input.id) {
        commit((prev) => ({
          ...prev,
          skus: prev.skus.map((s) =>
            s.id === input.id
              ? {
                  ...s,
                  ...input,
                  photoUrl: input.photoUrl || generateToySvgDataUrl(input.category, input.sku),
                  updatedAt: ts,
                }
              : s
          ),
          auditLogs: [
            makeAudit(role, 'all', 'catalogue', 'SKU_UPDATED', input.sku, `Updated SKU ${input.name}.`),
            ...prev.auditLogs,
          ],
        }));
        return { ok: true, id: input.id };
      }
      const id = createId('SKU');
      const newSku: ToySku = {
        ...input,
        id,
        photoUrl: input.photoUrl || generateToySvgDataUrl(input.category, input.sku),
        createdAt: ts,
        updatedAt: ts,
      };
      commit((prev) => ({
        ...prev,
        skus: [newSku, ...prev.skus],
        auditLogs: [
          makeAudit(role, 'all', 'catalogue', 'SKU_CREATED', input.sku, `Registered new SKU ${input.name}.`),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, id };
    },

    toggleSkuActive: (skuId) => {
      commit((prev) => ({
        ...prev,
        skus: prev.skus.map((s) => (s.id === skuId ? { ...s, active: !s.active, updatedAt: nowIso() } : s)),
      }));
    },

    createAsset: ({ skuId, branchId, conditionSummary, notes }) => {
      const data = get().data;
      const sku = data.skus.find((s) => s.id === skuId);
      if (!sku) return { ok: false, error: 'Selected SKU does not exist.' };
      const prefix = data.settings.numberingPrefixes.asset || 'AST';
      const assetCode = nextDocCode(
        prefix,
        data.assets.map((a) => a.assetCode)
      );
      const id = createId('AST');
      const role = get().activeRole;
      const asset: ToyAsset = {
        id,
        assetCode,
        skuId,
        branchId,
        status: 'available',
        conditionSummary,
        missingPartsFlag: false,
        lastMovementAt: nowIso(),
        notes: notes ?? '',
        acquiredAt: todayIso(),
        archived: false,
        timeline: [makeTimeline(role, 'Registered', `Asset copy ${assetCode} added for ${sku.sku}.`)],
      };
      commit((prev) => ({
        ...prev,
        assets: [asset, ...prev.assets],
        auditLogs: [
          makeAudit(role, branchId, 'catalogue', 'ASSET_CREATED', assetCode, `Registered rental asset ${assetCode} (${sku.sku}).`),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, id };
    },

    updateAsset: (assetId, partial) => {
      const role = get().activeRole;
      const asset = get().data.assets.find((a) => a.id === assetId);
      if (!asset) return { ok: false, error: 'Asset not found.' };
      commit((prev) => ({
        ...prev,
        assets: prev.assets.map((a) =>
          a.id === assetId
            ? {
                ...a,
                ...partial,
                lastMovementAt: nowIso(),
                timeline: [makeTimeline(role, 'Updated', `Status/condition updated.`), ...a.timeline],
              }
            : a
        ),
        auditLogs: [
          makeAudit(role, partial.branchId ?? asset.branchId, 'catalogue', 'ASSET_UPDATED', asset.assetCode, `Updated asset ${asset.assetCode}.`),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, id: assetId };
    },

    toggleArchiveAsset: (assetId) => {
      const data = get().data;
      const asset = data.assets.find((a) => a.id === assetId);
      if (!asset) return;
      const hasOpenRental = data.rentals.some(
        (r) =>
          r.assetId === assetId &&
          (r.status === 'reserved' || r.status === 'checked_out' || r.status === 'overdue' || r.status === 'returned_pending_review')
      );
      if (!asset.archived && hasOpenRental) {
        get().pushToast({
          type: 'error',
          title: 'Cannot archive asset',
          message: `${asset.assetCode} is linked to an active rental or pending review.`,
        });
        return;
      }
      const nextArchived = !asset.archived;
      const nextStatus: AssetStockStatus = nextArchived ? 'archived' : 'available';
      commit((prev) => ({
        ...prev,
        assets: prev.assets.map((a) =>
          a.id === assetId
            ? {
                ...a,
                archived: nextArchived,
                status: nextStatus,
                lastMovementAt: nowIso(),
                timeline: [makeTimeline(get().activeRole, nextArchived ? 'Archived' : 'Restored', ''), ...a.timeline],
              }
            : a
        ),
      }));
      get().pushToast({
        type: 'success',
        title: nextArchived ? `Archived ${asset.assetCode}` : `Restored ${asset.assetCode}`,
      });
    },

    upsertMember: (input) => {
      const role = get().activeRole;
      const data = get().data;
      if (input.validUntil < input.validFrom) {
        return { ok: false, error: 'Validity end date cannot precede start date.' };
      }
      const ts = nowIso();
      if (input.id) {
        commit((prev) => ({
          ...prev,
          members: prev.members.map((m) =>
            m.id === input.id
              ? {
                  ...m,
                  ...input,
                  updatedAt: ts,
                  timeline: [makeTimeline(role, 'Profile Updated', 'Updated member profile & plan settings.'), ...m.timeline],
                }
              : m
          ),
          auditLogs: [
            makeAudit(role, input.branchId, 'members', 'MEMBER_UPDATED', input.alias, `Updated member ${input.alias}.`),
            ...prev.auditLogs,
          ],
        }));
        return { ok: true, id: input.id };
      }
      const id = createId('MEM');
      const memberCode = nextDocCode(
        data.settings.numberingPrefixes.member || 'MEM',
        data.members.map((m) => m.memberCode)
      );
      const plan = data.plans.find((p) => p.id === input.planId);
      const billCode = nextDocCode(
        data.settings.numberingPrefixes.billing || 'BIL',
        data.billing.map((b) => b.docCode)
      );
      const taxRate = data.settings.defaultTaxRate;
      const charge = plan?.monthlyFee ?? 0;
      const tax = roundCurrency(charge * (taxRate / 100));
      const newMember: Member = {
        ...input,
        id,
        memberCode,
        createdAt: ts,
        updatedAt: ts,
        creditLedger: [
          {
            id: createId('CL'),
            date: todayIso(),
            type: 'grant',
            delta: input.creditBalance,
            balanceAfter: input.creditBalance,
            reference: billCode,
            note: `Initial plan credit grant (${plan?.name ?? 'Plan'})`,
          },
        ],
        timeline: [makeTimeline(role, 'Enrolled', `Created adult member profile ${memberCode}.`)],
      };
      const billingEntry: BillingRecord = {
        id: createId('BIL'),
        docCode: billCode,
        branchId: input.branchId,
        memberId: id,
        linkedRef: input.planId,
        entryType: 'membership_renewal',
        period: format(new Date(), 'yyyy-MM'),
        description: `New membership (${plan?.name ?? 'Plan'}) — ${input.alias}`,
        depositAmount: input.depositHeld,
        chargeAmount: charge,
        taxAmount: tax,
        paidAmount: roundCurrency(charge + tax + input.depositHeld),
        refundAmount: 0,
        stockDiscrepancyCount: 0,
        dueAmount: 0,
        status: 'paid',
        dueDate: todayIso(),
        createdAt: ts,
        updatedAt: ts,
        timeline: [makeTimeline(role, 'Posted', 'Initial membership & deposit recorded (demo).')],
      };
      commit((prev) => ({
        ...prev,
        members: [newMember, ...prev.members],
        billing: [billingEntry, ...prev.billing],
        auditLogs: [
          makeAudit(role, input.branchId, 'members', 'MEMBER_CREATED', memberCode, `Enrolled ${input.alias} on ${plan?.name ?? 'plan'}.`),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, id };
    },

    renewMember: (memberId, planId) => {
      const data = get().data;
      const member = data.members.find((m) => m.id === memberId);
      if (!member) return { ok: false, error: 'Member not found.' };
      const plan = data.plans.find((p) => p.id === (planId ?? member.planId));
      if (!plan) return { ok: false, error: 'Subscription plan not found.' };
      const role = get().activeRole;
      const nextStart = todayIso();
      const nextEnd = format(addDays(new Date(), plan.validityDays), 'yyyy-MM-dd');
      const nextBalance = member.creditBalance + plan.includedCredits;
      const billCode = nextDocCode(
        data.settings.numberingPrefixes.billing || 'BIL',
        data.billing.map((b) => b.docCode)
      );
      const tax = roundCurrency(plan.monthlyFee * (data.settings.defaultTaxRate / 100));
      const billingEntry: BillingRecord = {
        id: createId('BIL'),
        docCode: billCode,
        branchId: member.branchId,
        memberId: member.id,
        linkedRef: plan.id,
        entryType: 'membership_renewal',
        period: format(new Date(), 'yyyy-MM'),
        description: `Renewal (${plan.name}) — ${member.alias}`,
        depositAmount: 0,
        chargeAmount: plan.monthlyFee,
        taxAmount: tax,
        paidAmount: roundCurrency(plan.monthlyFee + tax),
        refundAmount: 0,
        stockDiscrepancyCount: 0,
        dueAmount: 0,
        status: 'paid',
        dueDate: nextStart,
        createdAt: nowIso(),
        updatedAt: nowIso(),
        timeline: [makeTimeline(role, 'Renewed', `Granted ${plan.includedCredits} credits.`)],
      };

      commit((prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.id === memberId
            ? {
                ...m,
                planId: plan.id,
                validFrom: nextStart,
                validUntil: nextEnd,
                renewalDate: nextEnd,
                includedItemsLimit: plan.maxConcurrentItems,
                creditBalance: nextBalance,
                status: 'active',
                updatedAt: nowIso(),
                creditLedger: [
                  {
                    id: createId('CL'),
                    date: nextStart,
                    type: 'grant',
                    delta: plan.includedCredits,
                    balanceAfter: nextBalance,
                    reference: billCode,
                    note: `Renewed ${plan.name}`,
                  },
                  ...m.creditLedger,
                ],
                timeline: [makeTimeline(role, 'Renewed', `Extended until ${nextEnd}.`), ...m.timeline],
              }
            : m
        ),
        billing: [billingEntry, ...prev.billing],
        auditLogs: [
          makeAudit(role, member.branchId, 'members', 'MEMBER_RENEWED', member.memberCode, `Renewed ${member.alias} (+${plan.includedCredits} credits).`),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, id: memberId };
    },

    adjustMemberCredit: (memberId, delta, note) => {
      const member = get().data.members.find((m) => m.id === memberId);
      if (!member) return { ok: false, error: 'Member not found.' };
      const nextBalance = member.creditBalance + delta;
      if (nextBalance < 0) return { ok: false, error: 'Credit balance cannot become negative.' };
      const role = get().activeRole;
      commit((prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.id === memberId
            ? {
                ...m,
                creditBalance: nextBalance,
                updatedAt: nowIso(),
                creditLedger: [
                  {
                    id: createId('CL'),
                    date: todayIso(),
                    type: 'adjustment',
                    delta,
                    balanceAfter: nextBalance,
                    reference: 'MANUAL-ADJ',
                    note: note || 'Manual credit adjustment',
                  },
                  ...m.creditLedger,
                ],
                timeline: [makeTimeline(role, 'Credit Adjusted', `${delta >= 0 ? '+' : ''}${delta} (${note})`), ...m.timeline],
              }
            : m
        ),
        auditLogs: [
          makeAudit(role, member.branchId, 'members', 'CREDIT_ADJUSTED', member.memberCode, `Credit adjusted by ${delta} for ${member.alias}.`),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, id: memberId };
    },

    archiveMember: (memberId) => {
      const data = get().data;
      const member = data.members.find((m) => m.id === memberId);
      if (!member) return;
      const hasOpen = data.rentals.some(
        (r) =>
          r.memberId === memberId &&
          (r.status === 'reserved' || r.status === 'checked_out' || r.status === 'overdue' || r.status === 'returned_pending_review')
      );
      if (hasOpen) {
        get().pushToast({
          type: 'error',
          title: 'Cannot archive member',
          message: 'Close active rentals or pending returns first.',
        });
        return;
      }
      commit((prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.id === memberId ? { ...m, status: m.status === 'archived' ? 'active' : 'archived', updatedAt: nowIso() } : m
        ),
      }));
    },

    upsertPlan: (plan) => {
      const data = get().data;
      if (plan.id) {
        commit((prev) => ({
          ...prev,
          plans: prev.plans.map((p) => (p.id === plan.id ? { ...p, ...plan } : p)),
        }));
        return { ok: true, id: plan.id };
      }
      if (data.plans.some((p) => p.code.toLowerCase() === plan.code.toLowerCase())) {
        return { ok: false, error: 'Plan code already exists.' };
      }
      const id = createId('PLN');
      commit((prev) => ({ ...prev, plans: [...prev.plans, { ...plan, id }] }));
      return { ok: true, id };
    },

    createReservation: (params) => {
      const data = get().data;
      const member = data.members.find((m) => m.id === params.memberId);
      const asset = data.assets.find((a) => a.id === params.assetId);
      const plan = member ? data.plans.find((p) => p.id === member.planId) : undefined;
      const sku = asset ? data.skus.find((s) => s.id === asset.skuId) : undefined;

      const check = validateReservationInput({
        member,
        asset,
        plan,
        rentals: data.rentals,
        startDate: params.startDate,
        dueDate: params.dueDate,
        creditsRequested: params.planCreditUsed,
        allowExpiredCheckout: data.settings.borrowingPolicy.allowExpiredMemberCheckout,
        maxReservationDays: data.settings.borrowingPolicy.maxReservationDays,
      });
      if (!check.ok) {
        return { ok: false, error: check.errors[0] };
      }

      const role = get().activeRole;
      const resCode = nextDocCode(
        data.settings.numberingPrefixes.reservation || 'RNT',
        data.rentals.map((r) => r.reservationCode)
      );
      const id = createId('RNT');
      const ts = nowIso();
      const rental: RentalReservation = {
        id,
        reservationCode: resCode,
        branchId: params.branchId,
        memberId: member!.id,
        assetId: asset!.id,
        skuId: asset!.skuId,
        startDate: params.startDate,
        dueDate: params.dueDate,
        conditionNoteOut: params.conditionNoteOut,
        planCreditUsed: params.planCreditUsed,
        rentalRateSnapshot: sku?.rentalRatePerWeek ?? 0,
        depositAllocated: params.depositAllocated ?? Math.min(500, member!.depositHeld),
        status: 'reserved',
        createdBy: getRoleMeta(role).defaultActorName,
        createdAt: ts,
        updatedAt: ts,
        timeline: [makeTimeline(role, 'Reserved', `Reserved ${asset!.assetCode} for ${member!.alias}.`)],
      };

      const nextBalance = member!.creditBalance - params.planCreditUsed;
      commit((prev) => ({
        ...prev,
        rentals: [rental, ...prev.rentals],
        assets: prev.assets.map((a) =>
          a.id === asset!.id
            ? {
                ...a,
                status: 'reserved',
                lastMovementAt: ts,
                timeline: [makeTimeline(role, 'Reserved', `Held under ${resCode}.`), ...a.timeline],
              }
            : a
        ),
        members: prev.members.map((m) =>
          m.id === member!.id
            ? {
                ...m,
                creditBalance: nextBalance,
                updatedAt: ts,
                creditLedger:
                  params.planCreditUsed > 0
                    ? [
                        {
                          id: createId('CL'),
                          date: todayIso(),
                          type: 'redeem',
                          delta: -params.planCreditUsed,
                          balanceAfter: nextBalance,
                          reference: resCode,
                          note: `Reserved ${asset!.assetCode}`,
                        },
                        ...m.creditLedger,
                      ]
                    : m.creditLedger,
                timeline: [makeTimeline(role, 'Reservation Created', `${resCode} (${asset!.assetCode})`), ...m.timeline],
              }
            : m
        ),
        auditLogs: [
          makeAudit(role, params.branchId, 'rentals', 'RESERVATION_CREATED', resCode, `Reserved ${asset!.assetCode} for ${member!.alias}.`),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, id };
    },

    checkoutReservation: (rentalId, conditionNoteOut) => {
      const data = get().data;
      const rental = data.rentals.find((r) => r.id === rentalId);
      if (!rental) return { ok: false, error: 'Reservation not found.' };
      if (rental.status !== 'reserved') return { ok: false, error: 'Only reserved rentals can be checked out.' };
      const role = get().activeRole;
      const ts = nowIso();
      commit((prev) => ({
        ...prev,
        rentals: prev.rentals.map((r) =>
          r.id === rentalId
            ? {
                ...r,
                status: 'checked_out',
                checkedOutAt: ts,
                conditionNoteOut: conditionNoteOut || r.conditionNoteOut,
                updatedAt: ts,
                timeline: [makeTimeline(role, 'Checked Out', 'Asset released at counter.'), ...r.timeline],
              }
            : r
        ),
        assets: prev.assets.map((a) =>
          a.id === rental.assetId
            ? {
                ...a,
                status: 'rented_out',
                lastMovementAt: ts,
                timeline: [makeTimeline(role, 'Checked Out', `Out on ${rental.reservationCode}.`), ...a.timeline],
              }
            : a
        ),
        auditLogs: [
          makeAudit(role, rental.branchId, 'rentals', 'CHECKED_OUT', rental.reservationCode, `Checked out ${rental.reservationCode}.`),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, id: rentalId };
    },

    cancelReservation: (rentalId, reason) => {
      const data = get().data;
      const rental = data.rentals.find((r) => r.id === rentalId);
      if (!rental) return { ok: false, error: 'Reservation not found.' };
      if (rental.status !== 'reserved') {
        return { ok: false, error: 'Only un-checked-out reservations can be cancelled.' };
      }
      const member = data.members.find((m) => m.id === rental.memberId);
      const role = get().activeRole;
      const ts = nowIso();
      commit((prev) => ({
        ...prev,
        rentals: prev.rentals.map((r) =>
          r.id === rentalId
            ? {
                ...r,
                status: 'cancelled',
                updatedAt: ts,
                timeline: [makeTimeline(role, 'Cancelled', reason || 'Cancelled prior to pickup.'), ...r.timeline],
              }
            : r
        ),
        assets: prev.assets.map((a) =>
          a.id === rental.assetId
            ? {
                ...a,
                status: 'available',
                lastMovementAt: ts,
                timeline: [makeTimeline(role, 'Released', `Reservation ${rental.reservationCode} cancelled.`), ...a.timeline],
              }
            : a
        ),
        members: member && rental.planCreditUsed > 0
          ? prev.members.map((m) =>
              m.id === member.id
                ? {
                    ...m,
                    creditBalance: m.creditBalance + rental.planCreditUsed,
                    creditLedger: [
                      {
                        id: createId('CL'),
                        date: todayIso(),
                        type: 'restore',
                        delta: rental.planCreditUsed,
                        balanceAfter: m.creditBalance + rental.planCreditUsed,
                        reference: rental.reservationCode,
                        note: 'Restored on cancellation',
                      },
                      ...m.creditLedger,
                    ],
                  }
                : m
            )
          : prev.members,
        auditLogs: [
          makeAudit(role, rental.branchId, 'rentals', 'RESERVATION_CANCELLED', rental.reservationCode, `Cancelled ${rental.reservationCode}: ${reason}`),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, id: rentalId };
    },

    logReturnIntake: (params) => {
      const data = get().data;
      const rental = data.rentals.find((r) => r.id === params.rentalId);
      if (!rental) return { ok: false, error: 'Rental not found.' };
      if (rental.status !== 'checked_out' && rental.status !== 'overdue') {
        return { ok: false, error: 'Only checked-out or overdue rentals can be returned.' };
      }
      if (data.returns.some((rt) => rt.rentalId === rental.id)) {
        return { ok: false, error: 'A return record already exists for this rental.' };
      }
      const member = data.members.find((m) => m.id === rental.memberId);
      const plan = member ? data.plans.find((p) => p.id === member.planId) : undefined;
      const lateDays = calculateLateDays(rental.dueDate, params.returnDate);
      const lateFeeRate = plan?.lateFeePerDay ?? data.settings.borrowingPolicy.defaultLateFeePerDay;
      const lateFeeAmount = roundCurrency(lateDays * lateFeeRate);
      const dmgFee = Math.max(0, roundCurrency(params.damageOrMissingFee));
      const totalFee = roundCurrency(lateFeeAmount + dmgFee);

      const retCode = nextDocCode(
        data.settings.numberingPrefixes.returnRec || 'RET',
        data.returns.map((rt) => rt.returnCode)
      );
      const id = createId('RET');
      const role = get().activeRole;
      const ts = nowIso();
      const missingFlag = params.enteredCondition === 'Missing Parts' || params.enteredCondition === 'Damaged';

      const newReturn: ReturnReviewRecord = {
        id,
        returnCode: retCode,
        branchId: rental.branchId,
        rentalId: rental.id,
        assetId: rental.assetId,
        memberId: rental.memberId,
        returnDate: params.returnDate,
        enteredCondition: params.enteredCondition,
        missingPartsNote: params.missingPartsNote,
        reviewDecision: 'pending',
        holdStatus: 'held',
        feeAmount: totalFee,
        lateDays,
        lateFeeAmount,
        damageOrMissingFee: dmgFee,
        notes: params.notes ?? '',
        createdAt: ts,
        updatedAt: ts,
        timeline: [makeTimeline(role, 'Return Logged', `Condition: ${params.enteredCondition}.`)],
      };

      commit((prev) => ({
        ...prev,
        returns: [newReturn, ...prev.returns],
        rentals: prev.rentals.map((r) =>
          r.id === rental.id
            ? {
                ...r,
                status: 'returned_pending_review',
                returnedAt: ts,
                updatedAt: ts,
                timeline: [makeTimeline(role, 'Returned', `Logged return ${retCode}.`), ...r.timeline],
              }
            : r
        ),
        assets: prev.assets.map((a) =>
          a.id === rental.assetId
            ? {
                ...a,
                status: 'in_review',
                missingPartsFlag: missingFlag,
                conditionSummary: missingFlag ? 'Needs Review' : params.enteredCondition === 'Minor Wear' ? 'Fair' : 'Good',
                lastMovementAt: ts,
                timeline: [makeTimeline(role, 'In Review', `Return intake ${retCode}.`), ...a.timeline],
              }
            : a
        ),
        auditLogs: [
          makeAudit(role, rental.branchId, 'returns', 'RETURN_LOGGED', retCode, `Logged return ${retCode} for ${rental.reservationCode}.`),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, id };
    },

    reviewReturnRecord: (params) => {
      const data = get().data;
      const ret = data.returns.find((r) => r.id === params.returnId);
      if (!ret) return { ok: false, error: 'Return record not found.' };
      const role = get().activeRole;
      const meta = getRoleMeta(role);
      const ts = nowIso();
      const totalFee = roundCurrency(Math.max(0, params.lateFeeAmount) + Math.max(0, params.damageOrMissingFee));

      const nextAssetStatus: AssetStockStatus =
        params.holdStatus === 'held' ? 'held' : 'available';

      const newBillingEntries: BillingRecord[] = [];
      if (params.reviewDecision === 'charge_applied' && totalFee > 0) {
        const exists = data.billing.some((b) => b.linkedRef === ret.returnCode && b.entryType === 'return_fee');
        if (!exists) {
          const billCode = nextDocCode(
            data.settings.numberingPrefixes.billing || 'BIL',
            data.billing.map((b) => b.docCode)
          );
          newBillingEntries.push({
            id: createId('BIL'),
            docCode: billCode,
            branchId: ret.branchId,
            memberId: ret.memberId,
            linkedRef: ret.returnCode,
            entryType: 'return_fee',
            period: format(new Date(), 'yyyy-MM'),
            description: `Reviewed return fee — ${ret.returnCode}`,
            depositAmount: 0,
            chargeAmount: totalFee,
            taxAmount: 0,
            paidAmount: 0,
            refundAmount: 0,
            stockDiscrepancyCount: 0,
            dueAmount: totalFee,
            status: 'posted',
            dueDate: format(addDays(new Date(), 7), 'yyyy-MM-dd'),
            createdAt: ts,
            updatedAt: ts,
            timeline: [makeTimeline(role, 'Posted', `Approved charge from ${ret.returnCode}.`)],
          });
        }
      }

      commit((prev) => ({
        ...prev,
        returns: prev.returns.map((r) =>
          r.id === ret.id
            ? {
                ...r,
                reviewDecision: params.reviewDecision,
                holdStatus: params.holdStatus,
                lateFeeAmount: roundCurrency(Math.max(0, params.lateFeeAmount)),
                damageOrMissingFee: roundCurrency(Math.max(0, params.damageOrMissingFee)),
                feeAmount: totalFee,
                reviewedBy: meta.defaultActorName,
                reviewedAt: ts,
                notes: params.notes,
                updatedAt: ts,
                timeline: [
                  makeTimeline(role, 'Reviewed', `Decision: ${params.reviewDecision}, Asset: ${params.holdStatus}, Fee: ₹${totalFee}.`),
                  ...r.timeline,
                ],
              }
            : r
        ),
        rentals: prev.rentals.map((r) =>
          r.id === ret.rentalId
            ? {
                ...r,
                status: 'closed',
                updatedAt: ts,
                timeline: [makeTimeline(role, 'Closed', `Return review ${ret.returnCode} completed.`), ...r.timeline],
              }
            : r
        ),
        assets: prev.assets.map((a) =>
          a.id === ret.assetId
            ? {
                ...a,
                status: nextAssetStatus,
                missingPartsFlag: params.holdStatus === 'held' ? a.missingPartsFlag : false,
                conditionSummary: params.holdStatus === 'released' ? 'Good' : 'Needs Review',
                lastMovementAt: ts,
                timeline: [makeTimeline(role, params.holdStatus === 'released' ? 'Released' : 'Held', params.notes), ...a.timeline],
              }
            : a
        ),
        billing: [...newBillingEntries, ...prev.billing],
        auditLogs: [
          makeAudit(role, ret.branchId, 'returns', 'RETURN_REVIEWED', ret.returnCode, `Reviewed ${ret.returnCode}: ${params.reviewDecision} / ${params.holdStatus}.`),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, id: ret.id };
    },

    upsertSupplier: (supplier) => {
      if (supplier.id) {
        commit((prev) => ({
          ...prev,
          suppliers: prev.suppliers.map((s) => (s.id === supplier.id ? { ...s, ...supplier } : s)),
        }));
        return { ok: true, id: supplier.id };
      }
      const id = createId('SUP');
      commit((prev) => ({ ...prev, suppliers: [...prev.suppliers, { ...supplier, id }] }));
      return { ok: true, id };
    },

    createPurchaseReceipt: (params) => {
      const data = get().data;
      const sku = data.skus.find((s) => s.id === params.skuId);
      if (!sku) return { ok: false, error: 'SKU not found.' };
      if (params.quantity < 1) return { ok: false, error: 'Receipt quantity must be at least 1.' };

      const code = nextDocCode(
        data.settings.numberingPrefixes.purchase || 'PO',
        data.purchases.map((p) => p.receiptCode)
      );
      const id = createId('PO');
      const totalCost = roundCurrency(params.quantity * params.unitCost);
      const currentStock = getBranchRetailStock(sku, params.branchId);
      const nextStock = currentStock + params.quantity;
      const role = get().activeRole;

      const receipt: PurchaseReceipt = {
        id,
        receiptCode: code,
        branchId: params.branchId,
        supplierId: params.supplierId,
        skuId: params.skuId,
        quantity: params.quantity,
        unitCost: roundCurrency(params.unitCost),
        totalCost,
        receiptDate: params.receiptDate,
        status: 'posted',
        notes: params.notes ?? '',
        createdAt: nowIso(),
      };
      const movement: StockMovement = {
        id: createId('SM'),
        reference: code,
        branchId: params.branchId,
        skuId: params.skuId,
        type: 'purchase_in',
        quantityDelta: params.quantity,
        balanceAfter: nextStock,
        date: params.receiptDate,
        actor: getRoleMeta(role).defaultActorName,
        note: `Purchase receipt from supplier`,
      };

      commit((prev) => ({
        ...prev,
        purchases: [receipt, ...prev.purchases],
        skus: prev.skus.map((s) =>
          s.id === params.skuId
            ? {
                ...s,
                retailStockByBranch: { ...s.retailStockByBranch, [params.branchId]: nextStock },
                updatedAt: nowIso(),
              }
            : s
        ),
        stockMovements: [movement, ...prev.stockMovements],
        auditLogs: [
          makeAudit(role, params.branchId, 'retail', 'PURCHASE_POSTED', code, `Received +${params.quantity} of ${sku.sku}.`),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, id };
    },

    reversePurchaseReceipt: (purchaseId, reason) => {
      const data = get().data;
      const po = data.purchases.find((p) => p.id === purchaseId);
      if (!po || po.status === 'reversed') return { ok: false, error: 'Purchase receipt unavailable for reversal.' };
      const sku = data.skus.find((s) => s.id === po.skuId);
      if (!sku) return { ok: false, error: 'Linked SKU not found.' };
      const current = getBranchRetailStock(sku, po.branchId);
      if (current - po.quantity < 0) {
        return { ok: false, error: 'Cannot reverse receipt: retail stock would become negative.' };
      }
      const nextStock = current - po.quantity;
      const role = get().activeRole;
      commit((prev) => ({
        ...prev,
        purchases: prev.purchases.map((p) => (p.id === purchaseId ? { ...p, status: 'reversed', notes: `${p.notes} [Reversed: ${reason}]`.trim() } : p)),
        skus: prev.skus.map((s) =>
          s.id === po.skuId
            ? { ...s, retailStockByBranch: { ...s.retailStockByBranch, [po.branchId]: nextStock }, updatedAt: nowIso() }
            : s
        ),
        stockMovements: [
          {
            id: createId('SM'),
            reference: po.receiptCode,
            branchId: po.branchId,
            skuId: po.skuId,
            type: 'purchase_reversal',
            quantityDelta: -po.quantity,
            balanceAfter: nextStock,
            date: todayIso(),
            actor: getRoleMeta(role).defaultActorName,
            note: reason || 'Purchase reversed',
          },
          ...prev.stockMovements,
        ],
        auditLogs: [
          makeAudit(role, po.branchId, 'retail', 'PURCHASE_REVERSED', po.receiptCode, `Reversed ${po.receiptCode}.`),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, id: purchaseId };
    },

    createRetailSale: (params) => {
      const data = get().data;
      if (params.lines.length === 0) return { ok: false, error: 'Add at least one SKU line item.' };

      // Check retail stock availability (no negative inventory)
      for (const line of params.lines) {
        const sku = data.skus.find((s) => s.id === line.skuId);
        if (!sku) return { ok: false, error: `SKU ${line.skuCode} not found.` };
        const stock = getBranchRetailStock(sku, params.branchId);
        if (line.quantity > stock) {
          return { ok: false, error: `Insufficient retail stock for ${sku.sku} (${stock} available, ${line.quantity} requested).` };
        }
      }

      const totals = summarizeSaleLines(params.lines);
      const paid = roundCurrency(Math.min(totals.grandTotal, Math.max(0, params.amountPaid)));
      const due = roundCurrency(totals.grandTotal - paid);
      const status = due === 0 ? 'paid' : paid > 0 ? 'partially_paid' : 'posted';
      const invCode = nextDocCode(
        data.settings.numberingPrefixes.invoice || 'INV',
        data.sales.map((s) => s.invoiceCode)
      );
      const billCode = nextDocCode(
        data.settings.numberingPrefixes.billing || 'BIL',
        data.billing.map((b) => b.docCode)
      );
      const role = get().activeRole;
      const ts = nowIso();
      const id = createId('INV');

      const sale = {
        id,
        invoiceCode: invCode,
        branchId: params.branchId,
        customerAlias: params.customerAlias.trim() || 'Walk-in Customer',
        memberId: params.memberId,
        saleDate: params.saleDate,
        lines: params.lines,
        ...totals,
        amountPaid: paid,
        status: status as 'paid' | 'partially_paid' | 'posted',
        notes: params.notes ?? '',
        createdAt: ts,
        updatedAt: ts,
      };

      const movements: StockMovement[] = [];
      const nextSkus = data.skus.map((s) => {
        const matched = params.lines.find((l) => l.skuId === s.id);
        if (!matched) return s;
        const curr = getBranchRetailStock(s, params.branchId);
        const bal = curr - matched.quantity;
        movements.push({
          id: createId('SM'),
          reference: invCode,
          branchId: params.branchId,
          skuId: s.id,
          type: 'retail_sale_out',
          quantityDelta: -matched.quantity,
          balanceAfter: bal,
          date: params.saleDate,
          actor: getRoleMeta(role).defaultActorName,
          note: `POS sale (${sale.customerAlias})`,
        });
        return {
          ...s,
          retailStockByBranch: { ...s.retailStockByBranch, [params.branchId]: bal },
          updatedAt: ts,
        };
      });

      const billingEntry: BillingRecord = {
        id: createId('BIL'),
        docCode: billCode,
        branchId: params.branchId,
        memberId: params.memberId,
        linkedRef: invCode,
        entryType: 'retail_invoice',
        period: format(new Date(), 'yyyy-MM'),
        description: `Retail invoice ${invCode} — ${sale.customerAlias}`,
        depositAmount: 0,
        chargeAmount: totals.subtotal,
        taxAmount: totals.taxTotal,
        paidAmount: paid,
        refundAmount: 0,
        stockDiscrepancyCount: 0,
        dueAmount: due,
        status,
        dueDate: params.saleDate,
        createdAt: ts,
        updatedAt: ts,
        timeline: [makeTimeline(role, 'Posted', `POS checkout ${invCode}.`)],
      };

      commit((prev) => ({
        ...prev,
        sales: [sale, ...prev.sales],
        skus: nextSkus,
        stockMovements: [...movements, ...prev.stockMovements],
        billing: [billingEntry, ...prev.billing],
        auditLogs: [
          makeAudit(role, params.branchId, 'retail', 'INVOICE_POSTED', invCode, `Posted POS sale ${invCode} for ₹${totals.grandTotal}.`),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, id };
    },

    voidRetailSale: (saleId, reason) => {
      const data = get().data;
      const sale = data.sales.find((s) => s.id === saleId);
      if (!sale || sale.status === 'voided') return { ok: false, error: 'Sale already voided or missing.' };
      const role = get().activeRole;
      const ts = nowIso();
      const movements: StockMovement[] = [];
      const nextSkus = data.skus.map((s) => {
        const line = sale.lines.find((l) => l.skuId === s.id);
        if (!line) return s;
        const curr = getBranchRetailStock(s, sale.branchId);
        const bal = curr + line.quantity;
        movements.push({
          id: createId('SM'),
          reference: sale.invoiceCode,
          branchId: sale.branchId,
          skuId: s.id,
          type: 'retail_return_in',
          quantityDelta: line.quantity,
          balanceAfter: bal,
          date: todayIso(),
          actor: getRoleMeta(role).defaultActorName,
          note: `Void/return: ${reason}`,
        });
        return {
          ...s,
          retailStockByBranch: { ...s.retailStockByBranch, [sale.branchId]: bal },
          updatedAt: ts,
        };
      });

      commit((prev) => ({
        ...prev,
        sales: prev.sales.map((s) => (s.id === saleId ? { ...s, status: 'voided', returnNote: reason, updatedAt: ts } : s)),
        skus: nextSkus,
        stockMovements: [...movements, ...prev.stockMovements],
        billing: prev.billing.map((b) =>
          b.linkedRef === sale.invoiceCode ? { ...b, status: 'voided', dueAmount: 0, updatedAt: ts } : b
        ),
        auditLogs: [
          makeAudit(role, sale.branchId, 'retail', 'INVOICE_VOIDED', sale.invoiceCode, `Voided ${sale.invoiceCode}: ${reason}`),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, id: saleId };
    },

    recordStockDiscrepancy: ({ branchId, skuId, quantityDelta, reason }) => {
      const data = get().data;
      const sku = data.skus.find((s) => s.id === skuId);
      if (!sku) return { ok: false, error: 'SKU not found.' };
      const curr = getBranchRetailStock(sku, branchId);
      const next = curr + quantityDelta;
      if (next < 0) return { ok: false, error: 'Adjustment would result in negative retail stock.' };
      const role = get().activeRole;
      const ref = `ADJ-${Date.now().toString().slice(-4)}`;
      const billCode = nextDocCode(
        data.settings.numberingPrefixes.billing || 'BIL',
        data.billing.map((b) => b.docCode)
      );

      commit((prev) => ({
        ...prev,
        skus: prev.skus.map((s) =>
          s.id === skuId
            ? { ...s, retailStockByBranch: { ...s.retailStockByBranch, [branchId]: next }, updatedAt: nowIso() }
            : s
        ),
        stockMovements: [
          {
            id: createId('SM'),
            reference: ref,
            branchId,
            skuId,
            type: 'discrepancy_adjustment',
            quantityDelta,
            balanceAfter: next,
            date: todayIso(),
            actor: getRoleMeta(role).defaultActorName,
            note: reason,
          },
          ...prev.stockMovements,
        ],
        billing: [
          {
            id: createId('BIL'),
            docCode: billCode,
            branchId,
            linkedRef: ref,
            entryType: 'stock_discrepancy',
            period: format(new Date(), 'yyyy-MM'),
            description: `Stock discrepancy ${sku.sku} (${quantityDelta >= 0 ? '+' : ''}${quantityDelta}) — ${reason}`,
            depositAmount: 0,
            chargeAmount: 0,
            taxAmount: 0,
            paidAmount: 0,
            refundAmount: 0,
            stockDiscrepancyCount: Math.abs(quantityDelta),
            dueAmount: 0,
            status: 'posted',
            dueDate: todayIso(),
            createdAt: nowIso(),
            updatedAt: nowIso(),
            timeline: [makeTimeline(role, 'Logged', reason)],
          },
          ...prev.billing,
        ],
        auditLogs: [
          makeAudit(role, branchId, 'retail', 'STOCK_DISCREPANCY', ref, `Adjusted ${sku.sku} by ${quantityDelta}: ${reason}`),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, id: ref };
    },

    recordBillingPayment: (billingId, amount, note) => {
      const data = get().data;
      const entry = data.billing.find((b) => b.id === billingId);
      if (!entry) return { ok: false, error: 'Billing entry not found.' };
      if (entry.status === 'voided') return { ok: false, error: 'Cannot record payment on a voided document.' };
      const payAmt = roundCurrency(amount);
      if (payAmt <= 0 || payAmt > entry.dueAmount) {
        return { ok: false, error: `Payment amount must be between ₹0.01 and ₹${entry.dueAmount}.` };
      }
      const nextPaid = roundCurrency(entry.paidAmount + payAmt);
      const nextDue = roundCurrency(entry.dueAmount - payAmt);
      const nextStatus = nextDue === 0 ? 'paid' : 'partially_paid';
      const role = get().activeRole;

      commit((prev) => ({
        ...prev,
        billing: prev.billing.map((b) =>
          b.id === billingId
            ? {
                ...b,
                paidAmount: nextPaid,
                dueAmount: nextDue,
                status: nextStatus,
                updatedAt: nowIso(),
                timeline: [makeTimeline(role, 'Payment Recorded', `₹${payAmt} ${note || ''}`.trim()), ...b.timeline],
              }
            : b
        ),
        sales: entry.linkedRef
          ? prev.sales.map((s) =>
              s.invoiceCode === entry.linkedRef
                ? { ...s, amountPaid: nextPaid, status: nextStatus, updatedAt: nowIso() }
                : s
            )
          : prev.sales,
        auditLogs: [
          makeAudit(role, entry.branchId, 'billing', 'PAYMENT_RECORDED', entry.docCode, `Recorded ₹${payAmt} payment on ${entry.docCode}.`),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, id: billingId };
    },

    recordDepositRefund: (memberId, amount, note) => {
      const data = get().data;
      const member = data.members.find((m) => m.id === memberId);
      if (!member) return { ok: false, error: 'Member not found.' };
      const refundAmt = roundCurrency(amount);
      if (refundAmt <= 0 || refundAmt > member.depositHeld) {
        return { ok: false, error: `Refund must be between ₹0.01 and ₹${member.depositHeld}.` };
      }
      const billCode = nextDocCode(
        data.settings.numberingPrefixes.billing || 'BIL',
        data.billing.map((b) => b.docCode)
      );
      const role = get().activeRole;
      commit((prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.id === memberId
            ? { ...m, depositHeld: roundCurrency(m.depositHeld - refundAmt), updatedAt: nowIso() }
            : m
        ),
        billing: [
          {
            id: createId('BIL'),
            docCode: billCode,
            branchId: member.branchId,
            memberId: member.id,
            linkedRef: member.memberCode,
            entryType: 'deposit_refund',
            period: format(new Date(), 'yyyy-MM'),
            description: `Deposit refund — ${member.alias}`,
            depositAmount: 0,
            chargeAmount: 0,
            taxAmount: 0,
            paidAmount: 0,
            refundAmount: refundAmt,
            stockDiscrepancyCount: 0,
            dueAmount: 0,
            status: 'paid',
            dueDate: todayIso(),
            createdAt: nowIso(),
            updatedAt: nowIso(),
            timeline: [makeTimeline(role, 'Refunded', note || 'Refunded refundable deposit (demo).')],
          },
          ...prev.billing,
        ],
        auditLogs: [
          makeAudit(role, member.branchId, 'billing', 'DEPOSIT_REFUNDED', billCode, `Refunded ₹${refundAmt} deposit to ${member.alias}.`),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, id: billCode };
    },

    voidBillingEntry: (billingId, reason) => {
      const entry = get().data.billing.find((b) => b.id === billingId);
      if (!entry) return { ok: false, error: 'Entry not found.' };
      commit((prev) => ({
        ...prev,
        billing: prev.billing.map((b) =>
          b.id === billingId
            ? {
                ...b,
                status: 'voided',
                dueAmount: 0,
                updatedAt: nowIso(),
                timeline: [makeTimeline(get().activeRole, 'Voided', reason), ...b.timeline],
              }
            : b
        ),
      }));
      return { ok: true, id: billingId };
    },

    upsertTemplate: (tpl) => {
      if (tpl.id) {
        commit((prev) => ({
          ...prev,
          templates: prev.templates.map((t) => (t.id === tpl.id ? { ...t, ...tpl } : t)),
        }));
        return;
      }
      commit((prev) => ({
        ...prev,
        templates: [...prev.templates, { ...tpl, id: createId('TPL') }],
      }));
    },

    logSimulatedMessage: (msg) => {
      const data = get().data;
      if (msg.memberId) {
        const m = data.members.find((x) => x.id === msg.memberId);
        if (m && (m.optedOut || !m.communicationConsent)) {
          return {
            ok: false,
            error: `${m.alias} has opted out of communication reminders. Respect consent before queueing.`,
          };
        }
      }
      const id = createId('MSG');
      commit((prev) => ({
        ...prev,
        messageLogs: [{ ...msg, id, createdAt: nowIso() }, ...prev.messageLogs],
        auditLogs: [
          makeAudit(get().activeRole, msg.branchId, 'communications', 'DEMO_MSG_LOGGED', id, `Logged simulated message (${msg.status}) for ${msg.recipientAlias}.`),
          ...prev.auditLogs,
        ],
      }));
      return { ok: true, id };
    },

    markMessageSimulatedSent: (msgId) => {
      commit((prev) => ({
        ...prev,
        messageLogs: prev.messageLogs.map((m) => (m.id === msgId ? { ...m, status: 'simulated_sent' } : m)),
      }));
    },
  };
});
