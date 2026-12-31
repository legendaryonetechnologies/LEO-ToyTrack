import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, ShoppingBag, PackagePlus, Trash2, RotateCcw, Download, SlidersHorizontal } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { hasPermission } from '../lib/permissions';
import { calculateSaleLine, getBranchRetailStock, summarizeSaleLines } from '../lib/calculations';
import { exportRowsToCsv } from '../lib/exporters';
import { formatCurrency, formatDate, todayIso } from '../lib/utils';
import type { SaleLineItem } from '../types/domain';
import { PageHeader, StatusBadge } from '../components/shared/SharedWidgets';
import { Button, Card, EmptyState, Field, Input, Modal, Select, Textarea } from '../components/ui/primitives';

export function RetailPage() {
  const [params] = useSearchParams();
  const {
    data,
    activeRole,
    activeBranchId,
    createRetailSale,
    voidRetailSale,
    createPurchaseReceipt,
    reversePurchaseReceipt,
    recordStockDiscrepancy,
    pushToast,
  } = useAppStore();

  const canCreate = hasPermission(activeRole, 'retail', 'create');
  const canEdit = hasPermission(activeRole, 'retail', 'edit');
  const canExport = hasPermission(activeRole, 'retail', 'export');

  const [tab, setTab] = useState<'sales' | 'purchases' | 'movements'>(
    (params.get('tab') as 'sales' | 'purchases' | 'movements') || 'sales'
  );

  // POS Sale Modal
  const [posOpen, setPosOpen] = useState(false);
  const [saleBranch, setSaleBranch] = useState(activeBranchId === 'all' ? data.branches[0]?.id ?? 'BR-ADY' : activeBranchId);
  const [customerAlias, setCustomerAlias] = useState('Walk-in Customer');
  const [memberId, setMemberId] = useState('');
  const [saleDate, setSaleDate] = useState(todayIso());
  const [lines, setLines] = useState<SaleLineItem[]>([]);
  const [pickSkuId, setPickSkuId] = useState(data.skus[0]?.id ?? '');
  const [pickQty, setPickQty] = useState(1);
  const [pickDiscount, setPickDiscount] = useState(0);
  const [amountPaid, setAmountPaid] = useState<number>(0);

  // Purchase Receipt Modal
  const [poOpen, setPoOpen] = useState(false);
  const [poForm, setPoForm] = useState({
    branchId: activeBranchId === 'all' ? data.branches[0]?.id ?? 'BR-ADY' : activeBranchId,
    supplierId: data.suppliers[0]?.id ?? 'SUP-01',
    skuId: data.skus[0]?.id ?? 'SKU-01',
    quantity: 5,
    unitCost: 1000,
    receiptDate: todayIso(),
    notes: '',
  });

  // Discrepancy Modal
  const [adjOpen, setAdjOpen] = useState(false);
  const [adjForm, setAdjForm] = useState({
    branchId: activeBranchId === 'all' ? data.branches[0]?.id ?? 'BR-ADY' : activeBranchId,
    skuId: data.skus[0]?.id ?? 'SKU-01',
    quantityDelta: -1,
    reason: 'Physical shelf count variance',
  });

  const branchSales = useMemo(
    () => data.sales.filter((s) => activeBranchId === 'all' || s.branchId === activeBranchId),
    [data.sales, activeBranchId]
  );
  const branchPurchases = useMemo(
    () => data.purchases.filter((p) => activeBranchId === 'all' || p.branchId === activeBranchId),
    [data.purchases, activeBranchId]
  );
  const branchMovements = useMemo(
    () => data.stockMovements.filter((m) => activeBranchId === 'all' || m.branchId === activeBranchId),
    [data.stockMovements, activeBranchId]
  );

  const saleSummary = useMemo(() => summarizeSaleLines(lines), [lines]);

  const addLine = () => {
    const sku = data.skus.find((s) => s.id === pickSkuId);
    if (!sku) return;
    const stock = getBranchRetailStock(sku, saleBranch);
    if (pickQty < 1 || pickQty > stock) {
      pushToast({ type: 'error', title: 'Insufficient retail stock', message: `Only ${stock} retail unit(s) available at selected branch.` });
      return;
    }
    const line = calculateSaleLine({
      sku,
      quantity: pickQty,
      unitRate: sku.retailPrice,
      discountPercent: pickDiscount,
      taxPercent: data.settings.defaultTaxRate,
    });
    const nextLines = [...lines, line];
    setLines(nextLines);
    setAmountPaid(summarizeSaleLines(nextLines).grandTotal);
  };

  const submitSale = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createRetailSale({
      branchId: saleBranch,
      customerAlias,
      memberId: memberId || undefined,
      saleDate,
      lines,
      amountPaid: Number(amountPaid),
    });
    if (!res.ok) {
      pushToast({ type: 'error', title: 'Sale blocked', message: res.error });
      return;
    }
    pushToast({ type: 'success', title: 'Retail invoice posted & stock updated' });
    setPosOpen(false);
    setLines([]);
  };

  const submitPo = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createPurchaseReceipt({
      ...poForm,
      quantity: Number(poForm.quantity),
      unitCost: Number(poForm.unitCost),
    });
    if (!res.ok) {
      pushToast({ type: 'error', title: 'Receipt failed', message: res.error });
      return;
    }
    pushToast({ type: 'success', title: 'Purchase receipt posted to retail stock' });
    setPoOpen(false);
  };

  const submitAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    const res = recordStockDiscrepancy({ ...adjForm, quantityDelta: Number(adjForm.quantityDelta) });
    if (!res.ok) {
      pushToast({ type: 'error', title: 'Adjustment blocked', message: res.error });
      return;
    }
    pushToast({ type: 'success', title: 'Stock discrepancy recorded' });
    setAdjOpen(false);
  };

  const exportCsv = () => {
    if (tab === 'sales') {
      exportRowsToCsv(
        'leo-toytrack-retail-sales.csv',
        ['Invoice', 'Customer', 'Date', 'Subtotal', 'Tax', 'Grand Total', 'Paid', 'Status'],
        branchSales.map((s) => [s.invoiceCode, s.customerAlias, s.saleDate, s.subtotal, s.taxTotal, s.grandTotal, s.amountPaid, s.status])
      );
    } else if (tab === 'purchases') {
      exportRowsToCsv(
        'leo-toytrack-purchases.csv',
        ['Receipt', 'Supplier', 'SKU', 'Qty', 'Unit Cost', 'Total Cost', 'Date', 'Status'],
        branchPurchases.map((p) => [
          p.receiptCode,
          data.suppliers.find((x) => x.id === p.supplierId)?.name ?? p.supplierId,
          data.skus.find((x) => x.id === p.skuId)?.sku ?? p.skuId,
          p.quantity,
          p.unitCost,
          p.totalCost,
          p.receiptDate,
          p.status,
        ])
      );
    } else {
      exportRowsToCsv(
        'leo-toytrack-stock-movements.csv',
        ['Reference', 'SKU', 'Type', 'Delta', 'Balance After', 'Date', 'Actor', 'Note'],
        branchMovements.map((m) => [m.reference, data.skus.find((x) => x.id === m.skuId)?.sku ?? m.skuId, m.type, m.quantityDelta, m.balanceAfter, m.date, m.actor, m.note])
      );
    }
    pushToast({ type: 'success', title: 'Exported CSV' });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Retail Sales & Purchases"
        subtitle="Separate retail stock ledger from library rental assets. Handle POS invoicing, supplier receipts, and discrepancy adjustments."
        actions={
          <>
            {canExport && (
              <Button variant="secondary" size="sm" onClick={exportCsv}>
                <Download className="w-4 h-4" /> CSV
              </Button>
            )}
            {canEdit && (
              <Button variant="secondary" size="sm" onClick={() => setAdjOpen(true)}>
                <SlidersHorizontal className="w-4 h-4" /> Discrepancy
              </Button>
            )}
            {canCreate && (
              <Button variant="butter" size="sm" onClick={() => setPoOpen(true)}>
                <PackagePlus className="w-4 h-4" /> Receive Purchase
              </Button>
            )}
            {canCreate && (
              <Button variant="primary" size="sm" onClick={() => { setLines([]); setPosOpen(true); }}>
                <Plus className="w-4 h-4" /> New POS Sale
              </Button>
            )}
          </>
        }
      />

      <Card className="p-4">
        <div className="inline-flex rounded-xl bg-sky-50 dark:bg-slate-800 p-1">
          {[
            { id: 'sales', label: `Retail Invoices (${branchSales.length})` },
            { id: 'purchases', label: `Purchase Receipts (${branchPurchases.length})` },
            { id: 'movements', label: `Stock Movements (${branchMovements.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                tab === t.id ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-xs' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </Card>

      {tab === 'sales' && (
        branchSales.length === 0 ? (
          <EmptyState icon={<ShoppingBag className="w-6 h-6" />} title="No retail invoices yet" description="Use New POS Sale to create a retail transaction." />
        ) : (
          <Card className="overflow-hidden">
            <div className="table-wrapper" tabIndex={0} role="region" aria-label="Retail sales table">
              <table className="leo-table text-xs">
                <thead>
                  <tr className="bg-sky-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-left">
                    <th className="px-4 py-3 font-semibold">Invoice</th>
                    <th className="px-3 py-3 font-semibold">Customer</th>
                    <th className="px-3 py-3 font-semibold">Date</th>
                    <th className="px-3 py-3 font-semibold text-center">Lines</th>
                    <th className="px-3 py-3 font-semibold text-right">Tax</th>
                    <th className="px-3 py-3 font-semibold text-right">Grand Total</th>
                    <th className="px-3 py-3 font-semibold text-right">Paid</th>
                    <th className="px-3 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {branchSales.map((s) => (
                    <tr key={s.id} className="hover:bg-sky-50/40 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-bold text-sky-700 dark:text-sky-300">{s.invoiceCode}</td>
                      <td className="px-3 py-3 font-medium">{s.customerAlias}</td>
                      <td className="px-3 py-3 tabular-nums">{formatDate(s.saleDate)}</td>
                      <td className="px-3 py-3 text-center tabular-nums">{s.lines.length}</td>
                      <td className="px-3 py-3 text-right tabular-nums text-slate-500">{formatCurrency(s.taxTotal)}</td>
                      <td className="px-3 py-3 text-right tabular-nums font-bold">{formatCurrency(s.grandTotal)}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{formatCurrency(s.amountPaid)}</td>
                      <td className="px-3 py-3"><StatusBadge status={s.status} /></td>
                      <td className="px-4 py-3 text-right">
                        {canEdit && s.status !== 'voided' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              const res = voidRetailSale(s.id, 'Returned at counter');
                              if (res.ok) pushToast({ type: 'info', title: `Voided ${s.invoiceCode} & restored stock` });
                            }}
                          >
                            <RotateCcw className="w-3.5 h-3.5 text-rose-500" /> Return/Void
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )
      )}

      {tab === 'purchases' && (
        <Card className="overflow-hidden">
          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Purchase receipts table">
            <table className="leo-table text-xs">
              <thead>
                <tr className="bg-sky-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-left">
                  <th className="px-4 py-3 font-semibold">Receipt</th>
                  <th className="px-3 py-3 font-semibold">Supplier</th>
                  <th className="px-3 py-3 font-semibold">SKU</th>
                  <th className="px-3 py-3 font-semibold text-right">Qty</th>
                  <th className="px-3 py-3 font-semibold text-right">Unit Cost</th>
                  <th className="px-3 py-3 font-semibold text-right">Total Cost</th>
                  <th className="px-3 py-3 font-semibold">Date</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {branchPurchases.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-bold text-sky-700 dark:text-sky-300">{p.receiptCode}</td>
                    <td className="px-3 py-3">{data.suppliers.find((x) => x.id === p.supplierId)?.name ?? p.supplierId}</td>
                    <td className="px-3 py-3 font-semibold">{data.skus.find((x) => x.id === p.skuId)?.sku ?? p.skuId}</td>
                    <td className="px-3 py-3 text-right tabular-nums font-bold">{p.quantity}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatCurrency(p.unitCost)}</td>
                    <td className="px-3 py-3 text-right tabular-nums font-bold">{formatCurrency(p.totalCost)}</td>
                    <td className="px-3 py-3 tabular-nums">{formatDate(p.receiptDate)}</td>
                    <td className="px-3 py-3"><StatusBadge status={p.status} /></td>
                    <td className="px-4 py-3 text-right">
                      {canEdit && p.status === 'posted' && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            const res = reversePurchaseReceipt(p.id, 'Supplier return');
                            if (res.ok) pushToast({ type: 'info', title: `Reversed ${p.receiptCode}` });
                            else pushToast({ type: 'error', title: 'Cannot reverse', message: res.error });
                          }}
                        >
                          Reverse
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'movements' && (
        <Card className="overflow-hidden">
          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Stock movements journal">
            <table className="leo-table text-xs">
              <thead>
                <tr className="bg-sky-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-left">
                  <th className="px-4 py-3 font-semibold">Reference</th>
                  <th className="px-3 py-3 font-semibold">SKU</th>
                  <th className="px-3 py-3 font-semibold">Type</th>
                  <th className="px-3 py-3 font-semibold text-right">Delta</th>
                  <th className="px-3 py-3 font-semibold text-right">Balance After</th>
                  <th className="px-3 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {branchMovements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-bold">{m.reference}</td>
                    <td className="px-3 py-3">{data.skus.find((x) => x.id === m.skuId)?.sku ?? m.skuId}</td>
                    <td className="px-3 py-3"><StatusBadge status={m.type} /></td>
                    <td className={`px-3 py-3 text-right tabular-nums font-bold ${m.quantityDelta >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {m.quantityDelta >= 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{m.balanceAfter}</td>
                    <td className="px-3 py-3 tabular-nums">{formatDate(m.date)}</td>
                    <td className="px-4 py-3 text-slate-500">{m.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* POS Sale Modal */}
      <Modal open={posOpen} onClose={() => setPosOpen(false)} title="New Retail POS Invoice (Demo)" subtitle="Deducts from retail stock pool only — never from rental library copies." maxWidth="max-w-3xl">
        <form onSubmit={submitSale} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Branch">
              <Select value={saleBranch} onChange={(e) => setSaleBranch(e.target.value)}>
                {data.branches.filter((b) => b.active).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </Field>
            <Field label="Customer Alias">
              <Input value={customerAlias} onChange={(e) => setCustomerAlias(e.target.value)} />
            </Field>
            <Field label="Link Member (Optional)">
              <Select
                value={memberId}
                onChange={(e) => {
                  setMemberId(e.target.value);
                  const m = data.members.find((x) => x.id === e.target.value);
                  if (m) setCustomerAlias(m.alias);
                }}
              >
                <option value="">Walk-in (no member)</option>
                {data.members.filter((m) => m.status !== 'archived').map((m) => (
                  <option key={m.id} value={m.id}>{m.memberCode} — {m.alias}</option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="rounded-xl bg-sky-50/70 dark:bg-slate-800/60 p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
            <div className="sm:col-span-5">
              <Field label="SKU">
                <Select value={pickSkuId} onChange={(e) => setPickSkuId(e.target.value)}>
                  {data.skus.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.sku} — {s.name} (Stock: {getBranchRetailStock(s, saleBranch)})
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Qty"><Input type="number" min={1} value={pickQty} onChange={(e) => setPickQty(Number(e.target.value))} /></Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Disc %"><Input type="number" min={0} max={50} value={pickDiscount} onChange={(e) => setPickDiscount(Number(e.target.value))} /></Field>
            </div>
            <div className="sm:col-span-3">
              <Button type="button" variant="butter" className="w-full" onClick={addLine}>Add Line</Button>
            </div>
          </div>

          {lines.length > 0 && (
            <div className="border rounded-xl border-slate-200 dark:border-slate-700 overflow-hidden">
              <table className="leo-table text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800 text-left">
                    <th className="px-3 py-2">SKU</th>
                    <th className="px-2 py-2 text-right">Qty</th>
                    <th className="px-2 py-2 text-right">Rate</th>
                    <th className="px-2 py-2 text-right">Tax ({data.settings.defaultTaxRate}%)</th>
                    <th className="px-3 py-2 text-right">Total</th>
                    <th className="px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {lines.map((l, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2 font-medium">{l.skuCode} — {l.name}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{l.quantity}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{formatCurrency(l.unitRate)}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{formatCurrency(l.lineTax)}</td>
                      <td className="px-3 py-2 text-right tabular-nums font-bold">{formatCurrency(l.lineTotal)}</td>
                      <td className="px-2 py-2 text-right">
                        <button type="button" onClick={() => setLines(lines.filter((_, i) => i !== idx))} className="text-rose-500 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap items-end justify-between gap-4 border-t border-slate-200 dark:border-slate-800 pt-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Sale Date"><Input type="date" value={saleDate} onChange={(e) => setSaleDate(e.target.value)} /></Field>
              <Field label="Amount Paid (₹)"><Input type="number" min={0} step="0.01" value={amountPaid} onChange={(e) => setAmountPaid(Number(e.target.value))} /></Field>
            </div>
            <div className="text-right text-xs space-y-0.5 tabular-nums">
              <div>Subtotal: {formatCurrency(saleSummary.subtotal)} • {data.settings.taxLabel}: {formatCurrency(saleSummary.taxTotal)}</div>
              <div className="text-lg font-extrabold text-sky-700 dark:text-sky-300">Grand Total: {formatCurrency(saleSummary.grandTotal)}</div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setPosOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={lines.length === 0}>Post Demo Invoice</Button>
          </div>
        </form>
      </Modal>

      {/* Purchase Receipt Modal */}
      <Modal open={poOpen} onClose={() => setPoOpen(false)} title="Receive Supplier Purchase" maxWidth="max-w-lg">
        <form onSubmit={submitPo} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Branch"><Select value={poForm.branchId} onChange={(e) => setPoForm({ ...poForm, branchId: e.target.value })}>{data.branches.filter((b) => b.active).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
            <Field label="Supplier"><Select value={poForm.supplierId} onChange={(e) => setPoForm({ ...poForm, supplierId: e.target.value })}>{data.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
            <Field label="SKU"><Select value={poForm.skuId} onChange={(e) => setPoForm({ ...poForm, skuId: e.target.value })}>{data.skus.map((s) => <option key={s.id} value={s.id}>{s.sku} — {s.name}</option>)}</Select></Field>
            <Field label="Receipt Date"><Input type="date" value={poForm.receiptDate} onChange={(e) => setPoForm({ ...poForm, receiptDate: e.target.value })} /></Field>
            <Field label="Quantity"><Input type="number" min={1} value={poForm.quantity} onChange={(e) => setPoForm({ ...poForm, quantity: Number(e.target.value) })} /></Field>
            <Field label="Unit Cost (₹)"><Input type="number" min={0} value={poForm.unitCost} onChange={(e) => setPoForm({ ...poForm, unitCost: Number(e.target.value) })} /></Field>
          </div>
          <Field label="Notes"><Textarea rows={2} value={poForm.notes} onChange={(e) => setPoForm({ ...poForm, notes: e.target.value })} /></Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setPoOpen(false)}>Cancel</Button>
            <Button type="submit" variant="butter">Post Receipt (+{poForm.quantity})</Button>
          </div>
        </form>
      </Modal>

      {/* Discrepancy Modal */}
      <Modal open={adjOpen} onClose={() => setAdjOpen(false)} title="Record Retail Stock Discrepancy" maxWidth="max-w-md">
        <form onSubmit={submitAdjustment} className="space-y-3">
          <Field label="Branch"><Select value={adjForm.branchId} onChange={(e) => setAdjForm({ ...adjForm, branchId: e.target.value })}>{data.branches.filter((b) => b.active).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
          <Field label="SKU"><Select value={adjForm.skuId} onChange={(e) => setAdjForm({ ...adjForm, skuId: e.target.value })}>{data.skus.map((s) => <option key={s.id} value={s.id}>{s.sku} (Curr: {getBranchRetailStock(s, adjForm.branchId)})</option>)}</Select></Field>
          <Field label="Quantity Adjustment (e.g. -1 or +2)"><Input type="number" value={adjForm.quantityDelta} onChange={(e) => setAdjForm({ ...adjForm, quantityDelta: Number(e.target.value) })} /></Field>
          <Field label="Reason"><Textarea rows={2} value={adjForm.reason} onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })} /></Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAdjOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Record Adjustment</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
