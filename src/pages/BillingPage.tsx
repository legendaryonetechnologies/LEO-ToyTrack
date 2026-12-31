import React, { useMemo, useState } from 'react';
import { ReceiptIndianRupee, Download, Printer, Banknote, RotateCcw } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { hasPermission } from '../lib/permissions';
import { exportRowsToCsv, exportTableToPdf } from '../lib/exporters';
import { formatCurrency, formatDate } from '../lib/utils';
import type { BillingRecord } from '../types/domain';
import { PageHeader, RecordTimeline, StatusBadge } from '../components/shared/SharedWidgets';
import { Button, Card, Field, Input, Modal, Select, SlideOver } from '../components/ui/primitives';

export function BillingPage() {
  const { data, activeRole, activeBranchId, recordBillingPayment, recordDepositRefund, pushToast } = useAppStore();
  const canEdit = hasPermission(activeRole, 'billing', 'edit') || hasPermission(activeRole, 'billing', 'create');
  const canExport = hasPermission(activeRole, 'billing', 'export');

  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selected, setSelected] = useState<BillingRecord | null>(null);

  const [payTarget, setPayTarget] = useState<BillingRecord | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payNote, setPayNote] = useState('Counter settlement (Demo)');

  const [refundOpen, setRefundOpen] = useState(false);
  const [refundMemberId, setRefundMemberId] = useState(data.members[0]?.id ?? '');
  const [refundAmount, setRefundAmount] = useState(500);

  const entries = useMemo(() => {
    return data.billing.filter((b) => {
      if (activeBranchId !== 'all' && b.branchId !== activeBranchId) return false;
      if (typeFilter !== 'all' && b.entryType !== typeFilter) return false;
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      return true;
    });
  }, [data.billing, activeBranchId, typeFilter, statusFilter]);

  const totals = useMemo(() => {
    return entries.reduce(
      (acc, b) => {
        if (b.status === 'voided') return acc;
        acc.charges += b.chargeAmount + b.taxAmount;
        acc.paid += b.paidAmount;
        acc.due += b.dueAmount;
        acc.deposits += b.depositAmount;
        acc.refunds += b.refundAmount;
        return acc;
      },
      { charges: 0, paid: 0, due: 0, deposits: 0, refunds: 0 }
    );
  }, [entries]);

  const handlePay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    const res = recordBillingPayment(payTarget.id, Number(payAmount), payNote);
    if (!res.ok) {
      pushToast({ type: 'error', title: 'Payment blocked', message: res.error });
      return;
    }
    pushToast({ type: 'success', title: `Recorded payment on ${payTarget.docCode}` });
    setPayTarget(null);
  };

  const handleRefund = (e: React.FormEvent) => {
    e.preventDefault();
    const res = recordDepositRefund(refundMemberId, Number(refundAmount));
    if (!res.ok) {
      pushToast({ type: 'error', title: 'Refund blocked', message: res.error });
      return;
    }
    pushToast({ type: 'success', title: 'Deposit refund logged' });
    setRefundOpen(false);
  };

  const exportCsv = () => {
    exportRowsToCsv(
      'leo-toytrack-billing.csv',
      ['Doc', 'Type', 'Period', 'Description', 'Deposit', 'Charge', 'Tax', 'Paid', 'Refund', 'Due', 'Status'],
      entries.map((b) => [b.docCode, b.entryType, b.period, b.description, b.depositAmount, b.chargeAmount, b.taxAmount, b.paidAmount, b.refundAmount, b.dueAmount, b.status])
    );
    pushToast({ type: 'success', title: 'Billing ledger exported (CSV)' });
  };

  const exportPdf = () => {
    exportTableToPdf({
      filename: 'leo-toytrack-billing.pdf',
      title: 'Billing & Deposits Ledger',
      subtitle: `Scope: ${activeBranchId === 'all' ? 'All Branches' : activeBranchId} • ${entries.length} entries`,
      headers: ['Doc', 'Type', 'Period', 'Charge+Tax', 'Paid', 'Deposit', 'Refund', 'Due', 'Status'],
      rows: entries.map((b) => [b.docCode, b.entryType, b.period, formatCurrency(b.chargeAmount + b.taxAmount), formatCurrency(b.paidAmount), formatCurrency(b.depositAmount), formatCurrency(b.refundAmount), formatCurrency(b.dueAmount), b.status]),
      companyName: data.settings.companyName,
      footerNote: data.settings.invoiceFooterNote,
    });
    pushToast({ type: 'success', title: 'Billing PDF exported' });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Billing & Ledger"
        subtitle="Track membership renewals, deposits separately from revenue, return fees, retail invoices, and stock discrepancies. (Synthetic demo documents)"
        actions={
          <>
            {canExport && <Button variant="secondary" size="sm" onClick={exportCsv}><Download className="w-4 h-4" /> CSV</Button>}
            {canExport && <Button variant="secondary" size="sm" onClick={exportPdf}><Printer className="w-4 h-4" /> PDF</Button>}
            {canEdit && (
              <Button variant="butter" size="sm" onClick={() => setRefundOpen(true)}>
                <RotateCcw className="w-4 h-4" /> Refund Deposit
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Card className="p-3.5"><span className="text-[11px] text-slate-500">Charges + Tax</span><div className="text-lg font-extrabold tabular-nums mt-0.5">{formatCurrency(totals.charges)}</div></Card>
        <Card className="p-3.5"><span className="text-[11px] text-slate-500">Paid</span><div className="text-lg font-extrabold text-emerald-600 tabular-nums mt-0.5">{formatCurrency(totals.paid)}</div></Card>
        <Card className="p-3.5"><span className="text-[11px] text-slate-500">Outstanding Due</span><div className="text-lg font-extrabold text-rose-600 tabular-nums mt-0.5">{formatCurrency(totals.due)}</div></Card>
        <Card className="p-3.5"><span className="text-[11px] text-slate-500">Deposits Recorded</span><div className="text-lg font-extrabold text-sky-700 dark:text-sky-300 tabular-nums mt-0.5">{formatCurrency(totals.deposits)}</div></Card>
        <Card className="p-3.5"><span className="text-[11px] text-slate-500">Refunds</span><div className="text-lg font-extrabold text-amber-700 dark:text-amber-300 tabular-nums mt-0.5">{formatCurrency(totals.refunds)}</div></Card>
      </div>

      <Card className="p-4 flex flex-wrap gap-2">
        <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="w-52">
          <option value="all">All Entry Types</option>
          <option value="membership_renewal">Membership Renewals</option>
          <option value="retail_invoice">Retail Invoices</option>
          <option value="return_fee">Return Fees</option>
          <option value="deposit_refund">Deposit Refunds</option>
          <option value="stock_discrepancy">Stock Discrepancies</option>
        </Select>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-44">
          <option value="all">All Statuses</option>
          <option value="paid">Paid</option>
          <option value="partially_paid">Partially Paid</option>
          <option value="posted">Posted (Due)</option>
          <option value="voided">Voided</option>
        </Select>
      </Card>

      <Card className="overflow-hidden">
        <div className="table-wrapper" tabIndex={0} role="region" aria-label="Billing ledger table">
          <table className="leo-table text-xs">
            <thead>
              <tr className="bg-sky-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-left">
                <th className="px-4 py-3 font-semibold">Document</th>
                <th className="px-3 py-3 font-semibold">Description</th>
                <th className="px-3 py-3 font-semibold">Period</th>
                <th className="px-3 py-3 font-semibold text-right">Deposit</th>
                <th className="px-3 py-3 font-semibold text-right">Charge + Tax</th>
                <th className="px-3 py-3 font-semibold text-right">Paid</th>
                <th className="px-3 py-3 font-semibold text-right">Due</th>
                <th className="px-3 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {entries.map((b) => (
                <tr key={b.id} className="hover:bg-sky-50/40 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <div className="font-bold text-sky-700 dark:text-sky-300">{b.docCode}</div>
                    <div className="text-[10px] text-slate-400">{b.linkedRef}</div>
                  </td>
                  <td className="px-3 py-3">{b.description}</td>
                  <td className="px-3 py-3 tabular-nums">{b.period}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{formatCurrency(b.depositAmount)}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{formatCurrency(b.chargeAmount + b.taxAmount)}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-emerald-700 dark:text-emerald-400">{formatCurrency(b.paidAmount)}</td>
                  <td className="px-3 py-3 text-right tabular-nums font-bold text-rose-600">{formatCurrency(b.dueAmount)}</td>
                  <td className="px-3 py-3"><StatusBadge status={b.status} /></td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <Button variant="ghost" size="sm" onClick={() => setSelected(b)}>Receipt</Button>
                    {canEdit && b.dueAmount > 0 && b.status !== 'voided' && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setPayTarget(b);
                          setPayAmount(b.dueAmount);
                        }}
                      >
                        <Banknote className="w-3.5 h-3.5" /> Pay
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Record Payment Modal */}
      <Modal open={!!payTarget} onClose={() => setPayTarget(null)} title={`Record Demo Payment — ${payTarget?.docCode}`} maxWidth="max-w-md">
        <form onSubmit={handlePay} className="space-y-3">
          <p className="text-xs text-slate-500">Outstanding balance: <strong>{formatCurrency(payTarget?.dueAmount ?? 0)}</strong>. No real payment gateway is connected.</p>
          <Field label="Amount (₹)" required><Input type="number" step="0.01" min={0.01} max={payTarget?.dueAmount} value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} /></Field>
          <Field label="Note"><Input value={payNote} onChange={(e) => setPayNote(e.target.value)} /></Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setPayTarget(null)}>Cancel</Button>
            <Button type="submit" variant="primary">Record Payment</Button>
          </div>
        </form>
      </Modal>

      {/* Refund Deposit Modal */}
      <Modal open={refundOpen} onClose={() => setRefundOpen(false)} title="Refund Member Deposit (Demo)" maxWidth="max-w-md">
        <form onSubmit={handleRefund} className="space-y-3">
          <Field label="Member" required>
            <Select value={refundMemberId} onChange={(e) => setRefundMemberId(e.target.value)}>
              {data.members.filter((m) => m.depositHeld > 0).map((m) => (
                <option key={m.id} value={m.id}>{m.memberCode} — {m.alias} (Held: {formatCurrency(m.depositHeld)})</option>
              ))}
            </Select>
          </Field>
          <Field label="Refund Amount (₹)" required><Input type="number" min={1} value={refundAmount} onChange={(e) => setRefundAmount(Number(e.target.value))} /></Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRefundOpen(false)}>Cancel</Button>
            <Button type="submit" variant="butter">Post Deposit Refund</Button>
          </div>
        </form>
      </Modal>

      {/* Printable Receipt SlideOver */}
      <SlideOver open={!!selected} onClose={() => setSelected(null)} title={selected?.docCode ?? ''} subtitle="Printable Demo Billing Document">
        {selected && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-2 print-surface">
              <div className="flex items-center justify-between">
                <div className="font-extrabold text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                  <ReceiptIndianRupee className="w-4 h-4" /> {data.settings.productName}
                </div>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-900">Demo Document</span>
              </div>
              <div className="text-[11px] text-slate-500">
                <div>{data.settings.companyName}</div>
                <div>{data.settings.businessAddress}</div>
                <div>GSTIN: {data.settings.gstinDemoPlaceholder}</div>
              </div>
              <div className="border-t border-dashed border-slate-300 dark:border-slate-700 pt-2 text-xs space-y-1">
                <div className="flex justify-between"><span>Document</span><span className="font-bold">{selected.docCode}</span></div>
                <div className="flex justify-between"><span>Due Date</span><span>{formatDate(selected.dueDate)}</span></div>
                <div className="flex justify-between"><span>Description</span><span>{selected.description}</span></div>
                <div className="flex justify-between"><span>Charge</span><span className="tabular-nums">{formatCurrency(selected.chargeAmount)}</span></div>
                <div className="flex justify-between"><span>{data.settings.taxLabel}</span><span className="tabular-nums">{formatCurrency(selected.taxAmount)}</span></div>
                <div className="flex justify-between"><span>Deposit</span><span className="tabular-nums">{formatCurrency(selected.depositAmount)}</span></div>
                <div className="flex justify-between font-bold text-sm border-t border-slate-200 dark:border-slate-700 pt-1">
                  <span>Paid / Due</span>
                  <span className="tabular-nums">{formatCurrency(selected.paidAmount)} / {formatCurrency(selected.dueAmount)}</span>
                </div>
              </div>
              <p className="text-[10px] text-slate-400 pt-2">{data.settings.invoiceFooterNote}</p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => window.print()}>
              <Printer className="w-3.5 h-3.5" /> Print Receipt
            </Button>
            <div>
              <h3 className="text-xs font-bold uppercase text-slate-500 mb-3">Document History</h3>
              <RecordTimeline events={selected.timeline} />
            </div>
          </div>
        )}
      </SlideOver>
    </div>
  );
}
