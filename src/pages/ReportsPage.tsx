import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { useAppStore } from '../store/useAppStore';
import { getBranchRetailStock, isRentalOverdue } from '../lib/calculations';
import { exportRowsToCsv, exportRowsToExcel, exportTableToPdf } from '../lib/exporters';
import { formatCurrency, formatCurrencyCompact, todayIso } from '../lib/utils';
import { PageHeader } from '../components/shared/SharedWidgets';
import { Button, Card, Select } from '../components/ui/primitives';

type ReportKind = 'asset_usage' | 'outstanding_rentals' | 'membership_summary' | 'stock_reconciliation' | 'sales_tax';

export function ReportsPage() {
  const { data, activeBranchId, pushToast } = useAppStore();
  const [reportKind, setReportKind] = useState<ReportKind>('asset_usage');
  const today = todayIso();

  const inBranch = (bId: string) => activeBranchId === 'all' || bId === activeBranchId;

  const reportData = useMemo(() => {
    switch (reportKind) {
      case 'asset_usage': {
        const headers = ['Asset ID', 'SKU', 'Category', 'Branch', 'Status', 'Condition', 'Rental Count'];
        const rows = data.assets
          .filter((a) => !a.archived && inBranch(a.branchId))
          .map((a) => {
            const sku = data.skus.find((s) => s.id === a.skuId);
            const count = data.rentals.filter((r) => r.assetId === a.id && r.status !== 'cancelled').length;
            return [a.assetCode, sku?.sku ?? '', sku?.category ?? '', data.branches.find((b) => b.id === a.branchId)?.code ?? a.branchId, a.status, a.conditionSummary, count];
          });
        const chart = data.branches
          .filter((b) => activeBranchId === 'all' || b.id === activeBranchId)
          .map((b) => ({
            name: b.code,
            value: data.assets.filter((a) => !a.archived && a.branchId === b.id).length,
          }));
        return { title: 'Asset Usage & Pool Status', headers, rows, chart, chartLabel: 'Active Asset Copies' };
      }
      case 'outstanding_rentals': {
        const headers = ['Reservation', 'Member', 'Asset', 'Start', 'Due', 'Status', 'Overdue?'];
        const rows = data.rentals
          .filter((r) => inBranch(r.branchId) && (r.status === 'reserved' || r.status === 'checked_out' || r.status === 'overdue' || r.status === 'returned_pending_review'))
          .map((r) => [
            r.reservationCode,
            data.members.find((m) => m.id === r.memberId)?.alias ?? '',
            data.assets.find((a) => a.id === r.assetId)?.assetCode ?? '',
            r.startDate,
            r.dueDate,
            r.status,
            isRentalOverdue(r, today) ? 'YES' : 'No',
          ]);
        const chart = [
          { name: 'Reserved', value: rows.filter((r) => r[5] === 'reserved').length },
          { name: 'Out', value: rows.filter((r) => r[5] === 'checked_out').length },
          { name: 'Overdue', value: rows.filter((r) => r[6] === 'YES').length },
          { name: 'Pending Rev', value: rows.filter((r) => r[5] === 'returned_pending_review').length },
        ];
        return { title: 'Outstanding Rentals & Overdue', headers, rows, chart, chartLabel: 'Rentals' };
      }
      case 'membership_summary': {
        const headers = ['Member', 'Alias', 'Plan', 'Branch', 'Credits', 'Deposit Held', 'Renewal', 'Status'];
        const rows = data.members
          .filter((m) => inBranch(m.branchId))
          .map((m) => [
            m.memberCode,
            m.alias,
            data.plans.find((p) => p.id === m.planId)?.name ?? '',
            data.branches.find((b) => b.id === m.branchId)?.code ?? '',
            m.creditBalance,
            m.depositHeld,
            m.renewalDate,
            m.status,
          ]);
        const chart = data.plans.map((p) => ({
          name: p.code,
          value: data.members.filter((m) => inBranch(m.branchId) && m.planId === p.id).length,
        }));
        return { title: 'Membership & Deposit Summary', headers, rows, chart, chartLabel: 'Members' };
      }
      case 'stock_reconciliation': {
        const headers = ['SKU', 'Name', 'Category', 'Retail Stock', 'Reorder Level', 'Rental Copies', 'Retail Value'];
        const rows = data.skus.map((s) => {
          const ret = getBranchRetailStock(s, activeBranchId);
          const copies = data.assets.filter((a) => !a.archived && a.skuId === s.id && inBranch(a.branchId)).length;
          return [s.sku, s.name, s.category, ret, s.reorderLevel, copies, ret * s.retailPrice];
        });
        const chart = data.skus.slice(0, 8).map((s) => ({
          name: s.sku.split('-').slice(-1)[0],
          value: getBranchRetailStock(s, activeBranchId),
        }));
        return { title: 'Retail Stock vs Rental Reconciliation', headers, rows, chart, chartLabel: 'Retail Units' };
      }
      case 'sales_tax': {
        const headers = ['Invoice', 'Date', 'Customer', 'Subtotal', 'Tax', 'Grand Total', 'Paid', 'Status'];
        const rows = data.sales
          .filter((s) => inBranch(s.branchId))
          .map((s) => [s.invoiceCode, s.saleDate, s.customerAlias, s.subtotal, s.taxTotal, s.grandTotal, s.amountPaid, s.status]);
        const chart = data.sales
          .filter((s) => inBranch(s.branchId) && s.status !== 'voided')
          .map((s) => ({ name: s.invoiceCode, value: s.grandTotal }));
        return { title: 'Retail Sales & Tax Snapshot (Demo)', headers, rows, chart, chartLabel: 'INR Total' };
      }
    }
  }, [data, activeBranchId, reportKind, today]);

  const handleExport = (kind: 'csv' | 'xlsx' | 'pdf') => {
    const base = `leo-toytrack-${reportKind}`;
    if (kind === 'csv') exportRowsToCsv(`${base}.csv`, reportData.headers, reportData.rows);
    if (kind === 'xlsx') exportRowsToExcel(`${base}.xlsx`, reportData.title, reportData.headers, reportData.rows);
    if (kind === 'pdf') {
      exportTableToPdf({
        filename: `${base}.pdf`,
        title: reportData.title,
        subtitle: `Branch Scope: ${activeBranchId === 'all' ? 'All Branches' : activeBranchId} • Rows: ${reportData.rows.length}`,
        headers: reportData.headers,
        rows: reportData.rows,
        companyName: data.settings.companyName,
        footerNote: data.settings.invoiceFooterNote,
      });
    }
    pushToast({ type: 'success', title: `Exported ${reportData.rows.length} rows (${kind.toUpperCase()})` });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Report Centre"
        subtitle="Filtered operational and financial snapshots matching exported CSV, Excel, and PDF rows."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => handleExport('csv')}><Download className="w-4 h-4" /> CSV</Button>
            <Button variant="secondary" size="sm" onClick={() => handleExport('xlsx')}><FileSpreadsheet className="w-4 h-4" /> Excel</Button>
            <Button variant="secondary" size="sm" onClick={() => handleExport('pdf')}><Printer className="w-4 h-4" /> PDF</Button>
            <Button variant="primary" size="sm" onClick={() => window.print()}><Printer className="w-4 h-4" /> Print</Button>
          </>
        }
      />

      <Card className="p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <Select value={reportKind} onChange={(e) => setReportKind(e.target.value as ReportKind)} className="w-72">
          <option value="asset_usage">Asset Usage &amp; Pool Status</option>
          <option value="outstanding_rentals">Outstanding Rentals &amp; Overdue</option>
          <option value="membership_summary">Membership &amp; Deposit Summary</option>
          <option value="stock_reconciliation">Retail Stock vs Rental Reconciliation</option>
          <option value="sales_tax">Retail Sales &amp; Tax Snapshot (Demo)</option>
        </Select>
        <span className="text-xs text-slate-500">Rows shown: <strong>{reportData.rows.length}</strong> (Scope: {activeBranchId === 'all' ? 'All Branches' : activeBranchId})</span>
      </Card>

      <Card className="p-4 print-surface">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-3">{reportData.title} — Visual Summary</h2>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={reportData.chart}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.5} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="value" name={reportData.chartLabel} fill="#0284c7" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card className="overflow-hidden print-surface">
        <div className="table-wrapper" tabIndex={0} role="region" aria-label={reportData.title}>
          <table className="leo-table text-xs">
            <thead>
              <tr className="bg-sky-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-left">
                {reportData.headers.map((h) => (
                  <th key={h} className="px-4 py-3 font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {reportData.rows.map((row, idx) => (
                <tr key={idx} className="hover:bg-sky-50/40 dark:hover:bg-slate-800/40">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-4 py-2.5 tabular-nums">
                      {typeof cell === 'number' && reportData.headers[cIdx]?.includes('Value')
                        ? formatCurrencyCompact(cell)
                        : typeof cell === 'number' && ['Subtotal', 'Tax', 'Grand Total', 'Paid'].includes(reportData.headers[cIdx])
                          ? formatCurrency(cell)
                          : String(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
