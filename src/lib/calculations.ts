import type {
  Member,
  RentalReservation,
  SaleLineItem,
  SubscriptionPlan,
  ToyAsset,
  ToySku,
} from '../types/domain';
import { daysBetween, roundCurrency, todayIso } from './utils';

export function rangesOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  return startA <= endB && startB <= endA;
}

export function hasOverlappingRental(
  rentals: RentalReservation[],
  assetId: string,
  startDate: string,
  dueDate: string,
  excludeRentalId?: string
): RentalReservation | undefined {
  return rentals.find((r) => {
    if (r.id === excludeRentalId) return false;
    if (r.assetId !== assetId) return false;
    if (r.status === 'closed' || r.status === 'cancelled') return false;
    return rangesOverlap(startDate, dueDate, r.startDate, r.dueDate);
  });
}

export function countActiveMemberRentals(rentals: RentalReservation[], memberId: string): number {
  return rentals.filter(
    (r) =>
      r.memberId === memberId &&
      (r.status === 'reserved' ||
        r.status === 'checked_out' ||
        r.status === 'overdue' ||
        r.status === 'returned_pending_review')
  ).length;
}

export interface ReservationValidationResult {
  ok: boolean;
  errors: string[];
}

export function validateReservationInput(params: {
  member: Member | undefined;
  asset: ToyAsset | undefined;
  plan: SubscriptionPlan | undefined;
  rentals: RentalReservation[];
  startDate: string;
  dueDate: string;
  creditsRequested: number;
  allowExpiredCheckout: boolean;
  maxReservationDays: number;
  excludeRentalId?: string;
}): ReservationValidationResult {
  const errors: string[] = [];
  const {
    member,
    asset,
    plan,
    rentals,
    startDate,
    dueDate,
    creditsRequested,
    allowExpiredCheckout,
    maxReservationDays,
    excludeRentalId,
  } = params;

  if (!member) errors.push('Select a valid adult member profile.');
  if (!asset) errors.push('Select a valid toy asset copy.');

  if (!startDate || !dueDate) {
    errors.push('Start date and due date are required.');
  } else if (dueDate < startDate) {
    errors.push('Due date cannot be earlier than start date.');
  } else {
    const span = daysBetween(startDate, dueDate) + 1;
    if (span > maxReservationDays) {
      errors.push(`Reservation period (${span} days) exceeds policy limit of ${maxReservationDays} days.`);
    }
  }

  if (member) {
    if (member.status === 'archived' || member.status === 'paused') {
      errors.push(`Member status is "${member.status}" and cannot borrow assets.`);
    }
    if (member.status === 'expired' && !allowExpiredCheckout) {
      errors.push('Membership is expired. Renew membership before creating a reservation.');
    }
    if (creditsRequested < 0) {
      errors.push('Plan credits used cannot be negative.');
    }
    if (creditsRequested > member.creditBalance) {
      errors.push(
        `Insufficient plan credits (requested ${creditsRequested}, available ${member.creditBalance}).`
      );
    }
    const activeCount = countActiveMemberRentals(rentals, member.id);
    const maxItems = plan?.maxConcurrentItems ?? member.includedItemsLimit;
    if (!excludeRentalId && activeCount >= maxItems) {
      errors.push(`Member already has ${activeCount}/${maxItems} active rentals/reservations.`);
    }
  }

  if (asset) {
    if (asset.archived || asset.status === 'archived') {
      errors.push('Selected asset copy is archived.');
    }
    if (asset.status === 'held' || asset.status === 'maintenance' || asset.status === 'in_review') {
      errors.push(`Asset ${asset.assetCode} is currently "${asset.status.replace('_', ' ')}" and unavailable.`);
    }
    if (startDate && dueDate && dueDate >= startDate) {
      const conflict = hasOverlappingRental(rentals, asset.id, startDate, dueDate, excludeRentalId);
      if (conflict) {
        errors.push(
          `Overlapping reservation detected: ${conflict.reservationCode} (${conflict.startDate} to ${conflict.dueDate}).`
        );
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

export function calculateLateDays(dueDate: string, returnDate: string = todayIso()): number {
  const diff = daysBetween(dueDate, returnDate);
  return diff > 0 ? diff : 0;
}

export function calculateSaleLine(params: {
  sku: ToySku;
  quantity: number;
  unitRate: number;
  discountPercent: number;
  taxPercent: number;
}): SaleLineItem {
  const qty = Math.max(0, Math.floor(params.quantity));
  const rate = Math.max(0, roundCurrency(params.unitRate));
  const discPct = Math.min(100, Math.max(0, params.discountPercent));
  const taxPct = Math.min(50, Math.max(0, params.taxPercent));

  const gross = roundCurrency(qty * rate);
  const discAmt = roundCurrency(gross * (discPct / 100));
  const taxable = roundCurrency(gross - discAmt);
  const taxAmt = roundCurrency(taxable * (taxPct / 100));
  const total = roundCurrency(taxable + taxAmt);

  return {
    skuId: params.sku.id,
    skuCode: params.sku.sku,
    name: params.sku.name,
    quantity: qty,
    unitRate: rate,
    discountPercent: discPct,
    taxPercent: taxPct,
    lineSubtotal: taxable,
    lineTax: taxAmt,
    lineTotal: total,
  };
}

export function summarizeSaleLines(lines: SaleLineItem[]) {
  const grossSubtotal = roundCurrency(lines.reduce((sum, l) => sum + l.quantity * l.unitRate, 0));
  const taxableSubtotal = roundCurrency(lines.reduce((sum, l) => sum + l.lineSubtotal, 0));
  const discountTotal = roundCurrency(grossSubtotal - taxableSubtotal);
  const taxTotal = roundCurrency(lines.reduce((sum, l) => sum + l.lineTax, 0));
  const grandTotal = roundCurrency(taxableSubtotal + taxTotal);
  return {
    subtotal: taxableSubtotal,
    discountTotal,
    taxTotal,
    grandTotal,
  };
}

export function getBranchRetailStock(sku: ToySku, branchId: string): number {
  if (branchId === 'all') {
    return Object.values(sku.retailStockByBranch).reduce((sum, n) => sum + (n || 0), 0);
  }
  return sku.retailStockByBranch[branchId] ?? 0;
}

export function isRentalOverdue(rental: RentalReservation, refDate = todayIso()): boolean {
  return (
    (rental.status === 'checked_out' || rental.status === 'overdue') && rental.dueDate < refDate
  );
}
