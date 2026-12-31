import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ClipboardCheck, Search, ShieldAlert, CheckCircle2, PauseCircle, Download, Printer } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { hasPermission } from '../lib/permissions';
import { exportRowsToCsv } from '../lib/exporters';
import { formatCurrency, formatDate } from '../lib/utils';
import type { ReturnReviewRecord, ReviewDecision } from '../types/domain';
import { PageHeader, RecordTimeline, StatusBadge } from '../components/shared/SharedWidgets';
import { Badge, Button, Card, EmptyState, Field, Input, Select, Textarea } from '../components/ui/primitives';

export function ReturnsPage() {
  const [params] = useSearchParams();
  const { data, activeRole, activeBranchId, reviewReturnRecord, pushToast } = useAppStore();

  const canReview = hasPermission(activeRole, 'returns', 'review');
  const canExport = hasPermission(activeRole, 'returns', 'export');

  const [filter, setFilter] = useState(params.get('filter') ?? 'all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(params.get('selected'));

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.returns.filter((r) => {
      if (activeBranchId !== 'all' && r.branchId !== activeBranchId) return false;
      if (filter === 'pending' && r.reviewDecision !== 'pending') return false;
      if (filter === 'held' && r.holdStatus !== 'held') return false;
      if (filter === 'released' && r.holdStatus !== 'released') return false;
      const a = data.assets.find((x) => x.id === r.assetId);
      const m = data.members.find((x) => x.id === r.memberId);
      const rent = data.rentals.find((x) => x.id === r.rentalId);
      if (q && !`${r.returnCode} ${a?.assetCode ?? ''} ${m?.alias ?? ''} ${rent?.reservationCode ?? ''}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [data, activeBranchId, filter, search]);

  const activeReturn: ReturnReviewRecord | null = useMemo(() => {
    if (selectedId) {
      const found = data.returns.find((r) => r.id === selectedId);
      if (found) return found;
    }
    return filtered[0] ?? null;
  }, [data.returns, filtered, selectedId]);

  const [decision, setDecision] = useState<ReviewDecision>('approved_release');
  const [holdStatus, setHoldStatus] = useState<'held' | 'released'>('released');
  const [lateFee, setLateFee] = useState(0);
  const [damageFee, setDamageFee] = useState(0);
  const [reviewNotes, setReviewNotes] = useState('');

  const selectRecord = (r: ReturnReviewRecord) => {
    setSelectedId(r.id);
    setDecision(r.reviewDecision === 'pending' ? (r.enteredCondition === 'Complete - Good' ? 'approved_release' : 'charge_applied') : r.reviewDecision);
    setHoldStatus(r.holdStatus === 'held' && r.enteredCondition === 'Complete - Good' ? 'released' : r.holdStatus);
    setLateFee(r.lateFeeAmount);
    setDamageFee(r.damageOrMissingFee);
    setReviewNotes(r.notes);
  };

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReturn) return;
    const res = reviewReturnRecord({
      returnId: activeReturn.id,
      reviewDecision: decision,
      holdStatus,
      lateFeeAmount: Number(lateFee),
      damageOrMissingFee: Number(damageFee),
      notes: reviewNotes || 'Manual counter review completed.',
    });
    if (!res.ok) {
      pushToast({ type: 'error', title: 'Review failed', message: res.error });
      return;
    }
    pushToast({
      type: 'success',
      title: `Reviewed ${activeReturn.returnCode}`,
      message: `Asset ${holdStatus === 'released' ? 'released to available pool' : 'kept on hold'}.`,
    });
  };

  const exportCsv = () => {
    exportRowsToCsv(
      'leo-toytrack-returns.csv',
      ['Return Code', 'Rental', 'Asset', 'Member', 'Return Date', 'Entered Condition', 'Missing Parts', 'Decision', 'Hold/Released', 'Total Fee'],
      filtered.map((r) => [
        r.returnCode,
        data.rentals.find((x) => x.id === r.rentalId)?.reservationCode ?? r.rentalId,
        data.assets.find((x) => x.id === r.assetId)?.assetCode ?? r.assetId,
        data.members.find((x) => x.id === r.memberId)?.alias ?? r.memberId,
        r.returnDate,
        r.enteredCondition,
        r.missingPartsNote,
        r.reviewDecision,
        r.holdStatus,
        r.feeAmount,
      ])
    );
    pushToast({ type: 'success', title: 'Returns exported (CSV)' });
  };

  const pendingCount = filtered.filter((r) => r.reviewDecision === 'pending').length;
  const heldCount = filtered.filter((r) => r.holdStatus === 'held').length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Returns & Review Queue"
        subtitle="Playful side-by-side review workbench for entered condition notes, missing parts, holds/releases, and reviewed return charges."
        actions={
          <>
            {canExport && (
              <Button variant="secondary" size="sm" onClick={exportCsv}>
                <Download className="w-4 h-4" /> CSV
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={() => window.print()}>
              <Printer className="w-4 h-4" /> Print Queue
            </Button>
          </>
        }
      />

      {/* Disclaimer */}
      <div className="rounded-xl border border-amber-300/80 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/25 px-4 py-2.5 flex items-center gap-2.5 text-xs text-amber-950 dark:text-amber-200">
        <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600" />
        <span>
          Manual return review statuses are administrative condition records only — <strong>not</strong> toy safety certifications or suitability approvals.
        </span>
      </div>

      {/* Filters */}
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-amber-50 dark:bg-slate-800 p-1">
            {[
              { id: 'all', label: `All (${data.returns.filter((r) => activeBranchId === 'all' || r.branchId === activeBranchId).length})` },
              { id: 'pending', label: `Pending (${pendingCount})` },
              { id: 'held', label: `Held (${heldCount})` },
              { id: 'released', label: 'Released' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  filter === t.id ? 'bg-white dark:bg-slate-900 text-amber-900 dark:text-amber-200 shadow-xs' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search RET, asset, member…" className="pl-9 w-56" />
          </div>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="w-6 h-6" />}
          title="Return queue is clear"
          description="Log a return from the Reservations & Checkout page to populate this review workbench."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Queue list */}
          <div className="lg:col-span-5 space-y-2.5">
            {filtered.map((r) => {
              const asset = data.assets.find((a) => a.id === r.assetId);
              const member = data.members.find((m) => m.id === r.memberId);
              const isSelected = activeReturn?.id === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => selectRecord(r)}
                  className={`w-full text-left rounded-2xl border p-3.5 transition-all cursor-pointer ${
                    isSelected
                      ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-900/20 ring-2 ring-sky-500/20'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-400'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100">{r.returnCode}</span>
                        <span className="text-xs font-semibold text-sky-700 dark:text-sky-300">{asset?.assetCode}</span>
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{member?.alias}</div>
                    </div>
                    <StatusBadge status={r.reviewDecision} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-500">{r.enteredCondition}</span>
                    <div className="flex items-center gap-1.5">
                      <Badge tone={r.holdStatus === 'held' ? 'coral' : 'green'}>
                        {r.holdStatus === 'held' ? <PauseCircle className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                        {r.holdStatus}
                      </Badge>
                      <span className="font-bold tabular-nums">{formatCurrency(r.feeAmount)}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Review Workbench Detail */}
          <Card className="lg:col-span-7 p-5 space-y-5 print-surface">
            {activeReturn && (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-50">{activeReturn.returnCode}</h2>
                    <p className="text-xs text-slate-500">
                      Rental {data.rentals.find((x) => x.id === activeReturn.rentalId)?.reservationCode} • Returned {formatDate(activeReturn.returnDate)} • Late: {activeReturn.lateDays} day(s)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={activeReturn.reviewDecision} />
                    <StatusBadge status={activeReturn.holdStatus} />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-sky-50 dark:bg-slate-800 p-3">
                    <div className="text-[10px] font-semibold uppercase text-slate-500">Asset Copy</div>
                    <div className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                      {data.assets.find((a) => a.id === activeReturn.assetId)?.assetCode}
                    </div>
                    <div className="text-slate-500">{activeReturn.enteredCondition}</div>
                  </div>
                  <div className="rounded-xl bg-amber-50 dark:bg-slate-800 p-3">
                    <div className="text-[10px] font-semibold uppercase text-slate-500">Missing Parts Note</div>
                    <div className="text-slate-800 dark:text-slate-200 mt-0.5">
                      {activeReturn.missingPartsNote || 'No missing parts reported.'}
                    </div>
                  </div>
                </div>

                {canReview ? (
                  <form onSubmit={handleReviewSubmit} className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-700 p-4 bg-slate-50/50 dark:bg-slate-800/30 no-print">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                      Reviewer Decision Panel
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Field label="Review Decision">
                        <Select value={decision} onChange={(e) => setDecision(e.target.value as ReviewDecision)}>
                          <option value="approved_release">Approve &amp; Release</option>
                          <option value="hold_review">Keep on Hold for Follow-up</option>
                          <option value="charge_applied">Apply Return Fee Charge</option>
                        </Select>
                      </Field>
                      <Field label="Asset Pool Status">
                        <Select value={holdStatus} onChange={(e) => setHoldStatus(e.target.value as 'held' | 'released')}>
                          <option value="released">Released (Available for Rent)</option>
                          <option value="held">Held (Unavailable)</option>
                        </Select>
                      </Field>
                      <Field label="Late Fee (₹)">
                        <Input type="number" min={0} value={lateFee} onChange={(e) => setLateFee(Number(e.target.value))} />
                      </Field>
                      <Field label="Missing / Damage Fee (₹)">
                        <Input type="number" min={0} value={damageFee} onChange={(e) => setDamageFee(Number(e.target.value))} />
                      </Field>
                    </div>
                    <Field label="Reviewer Notes">
                      <Textarea rows={2} value={reviewNotes} onChange={(e) => setReviewNotes(e.target.value)} placeholder="Record manual review summary…" />
                    </Field>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="text-xs font-semibold">
                        Total Charge Preview: <span className="text-sky-700 dark:text-sky-300 text-sm tabular-nums">{formatCurrency(Number(lateFee) + Number(damageFee))}</span>
                      </div>
                      <Button type="submit" variant="primary">
                        Save Review Decision
                      </Button>
                    </div>
                  </form>
                ) : (
                  <p className="text-xs text-slate-500 italic">Your current demo role ({activeRole.replace('_', ' ')}) has read-only access to return reviews.</p>
                )}

                <div>
                  <h3 className="text-xs font-bold uppercase text-slate-500 mb-3">Return Review Timeline</h3>
                  <RecordTimeline events={activeReturn.timeline} />
                </div>
              </>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
