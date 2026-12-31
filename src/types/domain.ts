export type RoleId =
  | 'super_admin'
  | 'business_admin'
  | 'owner'
  | 'counter_clerk'
  | 'membership_coordinator'
  | 'stock_clerk'
  | 'reviewer'
  | 'employee';

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'approve'
  | 'review'
  | 'archive'
  | 'export'
  | 'configure';

export type ModuleKey =
  | 'dashboard'
  | 'catalogue'
  | 'members'
  | 'rentals'
  | 'returns'
  | 'retail'
  | 'billing'
  | 'reports'
  | 'communications'
  | 'assistant'
  | 'settings';

export type BranchId = string;

export interface Branch {
  id: BranchId;
  code: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  hours: string;
  isDefault: boolean;
  active: boolean;
}

export interface TimelineEvent {
  id: string;
  timestamp: string;
  actor: string;
  role: string;
  action: string;
  note: string;
}

export type ToyCategory =
  | 'Building Sets'
  | 'Board & Card Games'
  | 'STEM & Kits'
  | 'Puzzles'
  | 'Wooden Play'
  | 'Pretend Play'
  | 'Outdoor & Active';

export type AssetStockStatus =
  | 'available'
  | 'reserved'
  | 'rented_out'
  | 'in_review'
  | 'held'
  | 'maintenance'
  | 'archived';

export interface ToySku {
  id: string;
  sku: string;
  name: string;
  category: ToyCategory;
  manufacturerAgeLabel: string; // Strictly manufacturer-entered label, no safety recommendations
  variant: string;
  brandLabel: string;
  description: string;
  photoUrl: string;
  retailPrice: number;
  rentalRatePerWeek: number;
  replacementValue: number;
  retailStockByBranch: Record<BranchId, number>;
  reorderLevel: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ToyAsset {
  id: string;
  assetCode: string;
  skuId: string;
  branchId: BranchId;
  status: AssetStockStatus;
  conditionSummary: 'Like New' | 'Good' | 'Fair' | 'Needs Review';
  missingPartsFlag: boolean;
  lastMovementAt: string;
  notes: string;
  acquiredAt: string;
  archived: boolean;
  timeline: TimelineEvent[];
}

export interface SubscriptionPlan {
  id: string;
  code: string;
  name: string;
  monthlyFee: number;
  includedCredits: number;
  maxConcurrentItems: number;
  defaultDeposit: number;
  validityDays: number;
  lateFeePerDay: number;
  description: string;
  active: boolean;
}

export type MemberStatus = 'active' | 'expiring_soon' | 'paused' | 'expired' | 'archived';

export interface CreditLedgerEntry {
  id: string;
  date: string;
  type: 'grant' | 'redeem' | 'restore' | 'adjustment' | 'expiry';
  delta: number;
  balanceAfter: number;
  reference: string;
  note: string;
}

export interface Member {
  id: string;
  memberCode: string;
  alias: string; // Fictional adult alias only — no child data
  contactLabel: string; // Placeholder format only
  branchId: BranchId;
  planId: string;
  validFrom: string;
  validUntil: string;
  renewalDate: string;
  includedItemsLimit: number;
  creditBalance: number;
  depositHeld: number;
  status: MemberStatus;
  communicationConsent: boolean;
  optedOut: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
  creditLedger: CreditLedgerEntry[];
  timeline: TimelineEvent[];
}

export type RentalStatus =
  | 'reserved'
  | 'checked_out'
  | 'overdue'
  | 'returned_pending_review'
  | 'closed'
  | 'cancelled';

export interface RentalReservation {
  id: string;
  reservationCode: string;
  branchId: BranchId;
  memberId: string;
  assetId: string;
  skuId: string;
  startDate: string;
  dueDate: string;
  checkedOutAt?: string;
  returnedAt?: string;
  conditionNoteOut: string;
  planCreditUsed: number;
  rentalRateSnapshot: number;
  depositAllocated: number;
  status: RentalStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  timeline: TimelineEvent[];
}

export type ReturnCondition = 'Complete - Good' | 'Minor Wear' | 'Missing Parts' | 'Damaged';
export type ReviewDecision = 'pending' | 'approved_release' | 'hold_review' | 'charge_applied';

export interface ReturnReviewRecord {
  id: string;
  returnCode: string;
  branchId: BranchId;
  rentalId: string;
  assetId: string;
  memberId: string;
  returnDate: string;
  enteredCondition: ReturnCondition;
  missingPartsNote: string;
  reviewDecision: ReviewDecision;
  holdStatus: 'held' | 'released';
  feeAmount: number;
  lateDays: number;
  lateFeeAmount: number;
  damageOrMissingFee: number;
  reviewedBy?: string;
  reviewedAt?: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  timeline: TimelineEvent[];
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
  city: string;
  contactLabel: string;
  active: boolean;
}

export interface PurchaseReceipt {
  id: string;
  receiptCode: string;
  branchId: BranchId;
  supplierId: string;
  skuId: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  receiptDate: string;
  status: 'draft' | 'posted' | 'reversed';
  notes: string;
  createdAt: string;
}

export interface SaleLineItem {
  skuId: string;
  skuCode: string;
  name: string;
  quantity: number;
  unitRate: number;
  discountPercent: number;
  taxPercent: number;
  lineSubtotal: number;
  lineTax: number;
  lineTotal: number;
}

export interface RetailSale {
  id: string;
  invoiceCode: string;
  branchId: BranchId;
  customerAlias: string;
  memberId?: string;
  saleDate: string;
  lines: SaleLineItem[];
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  grandTotal: number;
  amountPaid: number;
  status: 'draft' | 'posted' | 'partially_paid' | 'paid' | 'voided' | 'returned';
  returnNote?: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type StockMovementType =
  | 'purchase_in'
  | 'retail_sale_out'
  | 'retail_return_in'
  | 'purchase_reversal'
  | 'discrepancy_adjustment'
  | 'branch_transfer_in'
  | 'branch_transfer_out';

export interface StockMovement {
  id: string;
  reference: string;
  branchId: BranchId;
  skuId: string;
  type: StockMovementType;
  quantityDelta: number;
  balanceAfter: number;
  date: string;
  actor: string;
  note: string;
}

export type BillingEntryType =
  | 'membership_renewal'
  | 'deposit_received'
  | 'deposit_refund'
  | 'return_fee'
  | 'retail_invoice'
  | 'stock_discrepancy'
  | 'payment';

export type BillingStatus = 'draft' | 'posted' | 'partially_paid' | 'paid' | 'voided';

export interface BillingRecord {
  id: string;
  docCode: string;
  branchId: BranchId;
  memberId?: string;
  linkedRef?: string;
  entryType: BillingEntryType;
  period: string;
  description: string;
  depositAmount: number;
  chargeAmount: number;
  taxAmount: number;
  paidAmount: number;
  refundAmount: number;
  stockDiscrepancyCount: number;
  dueAmount: number;
  status: BillingStatus;
  dueDate: string;
  createdAt: string;
  updatedAt: string;
  timeline: TimelineEvent[];
}

export interface CommunicationTemplate {
  id: string;
  code: string;
  title: string;
  eventType: 'reservation_confirmed' | 'due_reminder' | 'overdue_notice' | 'return_reviewed' | 'renewal_reminder' | 'invoice_ready';
  body: string;
}

export interface SimulatedMessageLog {
  id: string;
  createdAt: string;
  branchId: BranchId;
  recipientAlias: string;
  memberId?: string;
  templateTitle: string;
  messageBody: string;
  channel: 'whatsapp_demo' | 'local_reminder';
  status: 'draft' | 'simulated_sent';
  linkedRef?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  branchId: BranchId | 'all';
  actor: string;
  role: RoleId;
  module: ModuleKey | 'system';
  action: string;
  reference: string;
  summary: string;
}

export interface AppSettings {
  companyName: string;
  productName: string;
  tagline: string;
  website: string;
  gstinDemoPlaceholder: string;
  businessAddress: string;
  supportLabel: string;
  currencySymbol: string;
  currencyCode: string;
  locale: string;
  defaultTaxRate: number;
  taxLabel: string;
  theme: 'light' | 'dark' | 'system';
  dateFormat: 'dd MMM yyyy' | 'yyyy-MM-dd' | 'dd/MM/yyyy';
  numberingPrefixes: {
    asset: string;
    member: string;
    reservation: string;
    returnRec: string;
    purchase: string;
    invoice: string;
    billing: string;
  };
  borrowingPolicy: {
    maxReservationDays: number;
    defaultRentalDays: number;
    defaultLateFeePerDay: number;
    allowExpiredMemberCheckout: boolean;
  };
  invoiceFooterNote: string;
  workingHoursNote: string;
  categories: ToyCategory[];
  ageLabels: string[];
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  severity: 'info' | 'warning' | 'danger';
  route: string;
  timestamp: string;
  read: boolean;
}

export interface AppStateData {
  schemaVersion: number;
  settings: AppSettings;
  branches: Branch[];
  skus: ToySku[];
  assets: ToyAsset[];
  plans: SubscriptionPlan[];
  members: Member[];
  rentals: RentalReservation[];
  returns: ReturnReviewRecord[];
  suppliers: Supplier[];
  purchases: PurchaseReceipt[];
  sales: RetailSale[];
  stockMovements: StockMovement[];
  billing: BillingRecord[];
  templates: CommunicationTemplate[];
  messageLogs: SimulatedMessageLog[];
  auditLogs: AuditLogEntry[];
}
