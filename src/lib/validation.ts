import { z } from 'zod';

export const skuSchema = z.object({
  sku: z.string().trim().min(3, 'SKU must be at least 3 characters').max(28),
  name: z.string().trim().min(2, 'Toy name is required').max(120),
  category: z.enum([
    'Building Sets',
    'Board & Card Games',
    'STEM & Kits',
    'Puzzles',
    'Wooden Play',
    'Pretend Play',
    'Outdoor & Active',
  ]),
  manufacturerAgeLabel: z.string().trim().min(2, 'Manufacturer age label is required'),
  variant: z.string().trim().min(1, 'Variant is required'),
  brandLabel: z.string().trim().min(1, 'Brand label is required'),
  retailPrice: z.number().min(0, 'Retail price cannot be negative').max(500000),
  rentalRatePerWeek: z.number().min(0, 'Rental rate cannot be negative').max(50000),
  replacementValue: z.number().min(0, 'Replacement value cannot be negative').max(500000),
  reorderLevel: z.number().int().min(0).max(500),
});

export const memberSchema = z.object({
  alias: z.string().trim().min(2, 'Adult member alias is required').max(80),
  contactLabel: z.string().trim().min(5, 'Placeholder contact label is required').max(80),
  branchId: z.string().min(1, 'Branch is required'),
  planId: z.string().min(1, 'Subscription plan is required'),
  validFrom: z.string().min(10, 'Valid from date is required'),
  validUntil: z.string().min(10, 'Valid until date is required'),
  renewalDate: z.string().min(10, 'Renewal date is required'),
  depositHeld: z.number().min(0, 'Deposit cannot be negative').max(100000),
  creditBalance: z.number().int().min(0).max(200),
  communicationConsent: z.boolean(),
  optedOut: z.boolean(),
});

export const purchaseSchema = z.object({
  branchId: z.string().min(1, 'Branch is required'),
  supplierId: z.string().min(1, 'Supplier is required'),
  skuId: z.string().min(1, 'SKU is required'),
  quantity: z.number().int().min(1, 'Quantity must be at least 1').max(5000),
  unitCost: z.number().min(0, 'Unit cost cannot be negative').max(500000),
  receiptDate: z.string().min(10, 'Receipt date is required'),
});
