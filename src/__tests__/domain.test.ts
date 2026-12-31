import { describe, expect, it } from 'vitest';
import { buildSeedData } from '../data/seed';
import {
  calculateLateDays,
  calculateSaleLine,
  hasOverlappingRental,
  rangesOverlap,
  summarizeSaleLines,
  validateReservationInput,
} from '../lib/calculations';
import { runLocalAssistant } from '../lib/assistant';
import { validateBackupPayload } from '../lib/exporters';
import { hasPermission } from '../lib/permissions';

describe('LEO ToyTrack domain logic', () => {
  it('detects overlapping rental periods accurately', () => {
    expect(rangesOverlap('2026-12-01', '2026-12-07', '2026-12-05', '2026-12-12')).toBe(true);
    expect(rangesOverlap('2026-12-01', '2026-12-07', '2026-12-08', '2026-12-12')).toBe(false);
  });

  it('blocks double reservation of the same asset on overlapping dates', () => {
    const seed = buildSeedData();
    const existing = seed.rentals.find((r) => r.status === 'checked_out')!;
    const conflict = hasOverlappingRental(seed.rentals, existing.assetId, existing.startDate, existing.dueDate);
    expect(conflict?.id).toBe(existing.id);

    const member = seed.members.find((m) => m.status === 'active')!;
    const asset = seed.assets.find((a) => a.id === existing.assetId)!;
    const plan = seed.plans.find((p) => p.id === member.planId)!;

    const check = validateReservationInput({
      member,
      asset,
      plan,
      rentals: seed.rentals,
      startDate: existing.startDate,
      dueDate: existing.dueDate,
      creditsRequested: 1,
      allowExpiredCheckout: false,
      maxReservationDays: 28,
    });
    expect(check.ok).toBe(false);
    expect(check.errors.some((e) => e.toLowerCase().includes('overlap'))).toBe(true);
  });

  it('computes retail line discount, tax, and rounding accurately', () => {
    const seed = buildSeedData();
    const sku = seed.skus[0];
    const line = calculateSaleLine({ sku, quantity: 2, unitRate: 1000, discountPercent: 10, taxPercent: 12 });
    expect(line.lineSubtotal).toBe(1800);
    expect(line.lineTax).toBe(216);
    expect(line.lineTotal).toBe(2016);

    const summary = summarizeSaleLines([line]);
    expect(summary.discountTotal).toBe(200);
    expect(summary.grandTotal).toBe(2016);
  });

  it('calculates late days only when return date is after due date', () => {
    expect(calculateLateDays('2026-12-10', '2026-12-10')).toBe(0);
    expect(calculateLateDays('2026-12-10', '2026-12-08')).toBe(0);
    expect(calculateLateDays('2026-12-10', '2026-12-14')).toBe(4);
  });

  it('local assistant answers from stored records and abstains on unknown queries', () => {
    const seed = buildSeedData();
    const overdueAns = runLocalAssistant(seed, 'all', 'Which rentals are overdue?');
    expect(overdueAns.supported).toBe(true);
    expect(overdueAns.summary).toContain('overdue');

    const unknownAns = runLocalAssistant(seed, 'all', 'Predict next quarter stock market price');
    expect(unknownAns.supported).toBe(false);
  });

  it('validates JSON backup payload and rejects broken references', () => {
    const seed = buildSeedData();
    expect(validateBackupPayload(JSON.stringify(seed)).ok).toBe(true);

    const broken = { ...seed, assets: [{ ...seed.assets[0], skuId: 'MISSING-SKU' }] };
    const result = validateBackupPayload(JSON.stringify(broken));
    expect(result.ok).toBe(false);
  });

  it('enforces demo permissions matrix for specialized roles', () => {
    expect(hasPermission('reviewer', 'returns', 'review')).toBe(true);
    expect(hasPermission('reviewer', 'settings', 'configure')).toBe(false);
    expect(hasPermission('super_admin', 'settings', 'configure')).toBe(true);
    expect(hasPermission('employee', 'catalogue', 'create')).toBe(false);
  });
});
