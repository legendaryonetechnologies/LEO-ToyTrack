import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { addDays, format, startOfWeek } from 'date-fns';
import {
  Plus,
  Search,
  CalendarRange,
  Table2,
  ArrowUpRight,
  XCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { hasPermission } from '../lib/permissions';
import { isRentalOverdue, validateReservationInput } from '../lib/calculations';
import { exportRowsToCsv } from '../lib/exporters';
import { formatDate, todayIso } from '../lib/utils';
import type { ReturnCondition } from '../types/domain';
import { PageHeader, StatusBadge } from '../components/shared/SharedWidgets';
import { Button, Card, EmptyState, Field, Input, Modal, Select, Textarea } from '../components/ui/primitives';

export function RentalsPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const {
    data,
    activeRole,
    activeBranchId,
    createReservation,
    checkoutReservation,
    cancelReservation,
    logReturnIntake,
    pushToast,
  } = useAppStore();

  const canCreate = hasPermission(activeRole, 'rentals', 'create');
  const canEdit = hasPermission(activeRole, 'rentals', 'edit');
  const canExport = hasPermission(activeRole, 'rentals', 'export');

  const [viewMode, setViewMode] = useState<'table' | 'calendar'>('table');
  const [search, setSearch] = useState(params.get('search') ?? '');
  const [statusFilter, setStatusFilter] = useState(params.get('status') ?? 'all');
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));

  const [newModalOpen, setNewModalOpen] = useState(params.get('action') === 'new');
  const [form, setForm] = useState({
    branchId: activeBranchId === 'all' ? data.branches[0]?.id ?? 'BR-ADY' : activeBranchId,
    memberId: data.members.find((m) => m.status === 'active')?.id ?? '',
    assetId: data.assets.find((a) => a.status === 'available' && !a.archived)?.id ?? '',
    startDate: todayIso(),
    dueDate: format(addDays(new Date(), 7), 'yyyy-MM-dd'),
    planCreditUsed: 1,
    conditionNoteOut: 'All pieces checked prior to reservation.',
  });

  // Return Intake quick modal
  const [returnTargetId, setReturnTargetId] = useState<string | null>(null);
  const [returnForm, setReturnForm] = useState({
    returnDate: todayIso(),
    enteredCondition: 'Complete - Good' as ReturnCondition,
    missingPartsNote: '',
    damageOrMissingFee: 0,
    notes: '',
  });

  const today = todayIso();

  const filteredRentals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.rentals.filter((r) => {
      if (activeBranchId !== 'all' && r.branchId !== activeBranchId) return false;
      const overdue = isRentalOverdue(r, today);
      if (statusFilter === 'overdue' && !overdue) return false;
      if (statusFilter !== 'all' && statusFilter !== 'overdue' && r.status !== statusFilter) return false;
      const m = data.members.find((x) => x.id === r.memberId);
      const a = data.assets.find((x) => x.id === r.assetId);
      if (q && !`${r.reservationCode} ${m?.alias ?? ''} ${a?.assetCode ?? ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data.rentals, data.members, data.assets, activeBranchId, statusFilter, search, today]);

  const liveValidation = useMemo(() => {
    const member = data.members.find((m) => m.id === form.memberId);
    const asset = data.assets.find((a) => a.id === form.assetId);
    const plan = member ? data.plans.find((p) => p.id === member.planId) : undefined;
    return validateReservationInput({
      member,
      asset,
      plan,
      rentals: data.rentals,
      startDate: form.startDate,
      dueDate: form.dueDate,
      creditsRequested: Number(form.planCreditUsed),
      allowExpiredCheckout: data.settings.borrowingPolicy.allowExpiredMemberCheckout,
      maxReservationDays: data.settings.borrowingPolicy.maxReservationDays,
    });
  }, [data, form]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createReservation({ ...form, planCreditUsed: Number(form.planCreditUsed) });
    if (!res.ok) {
      pushToast({ type: 'error', title: 'Reservation blocked', message: res.error });
      return;
    }
    pushToast({ type: 'success', title: 'Reservation created & asset held' });
    setNewModalOpen(false);
  };

  const handleLogReturn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTargetId) return;
    const res = logReturnIntake({
      rentalId: returnTargetId,
      ...returnForm,
      damageOrMissingFee: Number(returnForm.damageOrMissingFee),
    });
    if (!res.ok) {
      pushToast({ type: 'error', title: 'Return intake failed', message: res.error });
      return;
    }
    pushToast({ type: 'success', title: 'Return logged', message: 'Moved to Return & Review Queue.' });
    setReturnTargetId(null);
    navigate('/returns');
  };

  const calendarDays = useMemo(
    () => Array.from({ length: 14 }, (_, i) => format(addDays(weekStart, i), 'yyyy-MM-dd')),
    [weekStart]
  );

  const exportCsv = () => {
    exportRowsToCsv(
      'leo-toytrack-rentals.csv',
      ['Reservation', 'Member', 'Asset', 'Start', 'Due', 'Credits', 'Status'],
      filteredRentals.map((r) => [
        r.reservationCode,
        data.members.find((m) => m.id === r.memberId)?.alias ?? r.memberId,
        data.assets.find((a) => a.id === r.assetId)?.assetCode ?? r.assetId,
        r.startDate,
        r.dueDate,
        r.planCreditUsed,
        isRentalOverdue(r, today) ? 'overdue' : r.status,
      ])
    );
    pushToast({ type: 'success', title: 'Rentals exported (CSV)' });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Rental Reservations & Checkout"
        subtitle="Prevent overlapping asset periods, validate member credit balance, check out at counter, and route returns to review."
        actions={
          <>
            {canExport && (
              <Button variant="secondary" size="sm" onClick={exportCsv}>
                <Download className="w-4 h-4" /> CSV
              </Button>
            )}
            {canCreate && (
              <Button variant="primary" size="sm" onClick={() => setNewModalOpen(true)}>
                <Plus className="w-4 h-4" /> New Reservation
              </Button>
            )}
          </>
        }
      />

      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search RNT, member, asset…" className="pl-9 w-56" />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-44">
            <option value="all">All Statuses</option>
            <option value="reserved">Reserved</option>
            <option value="checked_out">Checked Out</option>
            <option value="overdue">Overdue</option>
            <option value="returned_pending_review">Returned (Pending Review)</option>
            <option value="closed">Closed</option>
            <option value="cancelled">Cancelled</option>
          </Select>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer ${viewMode === 'table' ? 'bg-sky-600 text-white' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'}`}
          >
            <Table2 className="w-3.5 h-3.5" /> Table
          </button>
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer ${viewMode === 'calendar' ? 'bg-sky-600 text-white' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'}`}
          >
            <CalendarRange className="w-3.5 h-3.5" /> 14-Day Grid
          </button>
        </div>
      </Card>

      {viewMode === 'table' ? (
        filteredRentals.length === 0 ? (
          <EmptyState icon={<CalendarRange className="w-6 h-6" />} title="No rentals match filters" description="Create a new reservation or adjust filters." />
        ) : (
          <Card className="overflow-hidden">
            <div className="table-wrapper" tabIndex={0} role="region" aria-label="Rental reservations table">
              <table className="leo-table text-xs">
                <thead>
                  <tr className="bg-sky-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-left">
                    <th className="px-4 py-3 font-semibold">Reservation</th>
                    <th className="px-3 py-3 font-semibold">Member</th>
                    <th className="px-3 py-3 font-semibold">Asset Copy</th>
                    <th className="px-3 py-3 font-semibold">Dates</th>
                    <th className="px-3 py-3 font-semibold text-center">Credits</th>
                    <th className="px-3 py-3 font-semibold">Condition Note</th>
                    <th className="px-3 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRentals.map((r) => {
                    const m = data.members.find((x) => x.id === r.memberId);
                    const a = data.assets.find((x) => x.id === r.assetId);
                    const sku = data.skus.find((x) => x.id === r.skuId);
                    const overdue = isRentalOverdue(r, today);
                    return (
                      <tr key={r.id} className="hover:bg-sky-50/40 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-bold text-sky-700 dark:text-sky-300">{r.reservationCode}</td>
                        <td className="px-3 py-3">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{m?.alias}</div>
                          <div className="text-[10px] text-slate-500">{m?.memberCode}</div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-semibold">{a?.assetCode}</div>
                          <div className="text-[10px] text-slate-500">{sku?.sku}</div>
                        </td>
                        <td className="px-3 py-3 tabular-nums">
                          <div>{formatDate(r.startDate)}</div>
                          <div className={`text-[10px] ${overdue ? 'text-rose-600 font-bold' : 'text-slate-500'}`}>Due {formatDate(r.dueDate)}</div>
                        </td>
                        <td className="px-3 py-3 text-center tabular-nums font-semibold">{r.planCreditUsed}</td>
                        <td className="px-3 py-3 max-w-[200px] truncate text-slate-600 dark:text-slate-300">{r.conditionNoteOut}</td>
                        <td className="px-3 py-3"><StatusBadge status={overdue ? 'overdue' : r.status} /></td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                          {canEdit && r.status === 'reserved' && (
                            <>
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => {
                                  const res = checkoutReservation(r.id);
                                  if (res.ok) pushToast({ type: 'success', title: `Checked out ${r.reservationCode}` });
                                }}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" /> Check Out
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  cancelReservation(r.id, 'Cancelled at counter');
                                  pushToast({ type: 'info', title: `Cancelled ${r.reservationCode}` });
                                }}
                                aria-label="Cancel reservation"
                              >
                                <XCircle className="w-3.5 h-3.5 text-rose-500" />
                              </Button>
                            </>
                          )}
                          {(r.status === 'checked_out' || r.status === 'overdue') && (
                            <Button
                              size="sm"
                              variant="butter"
                              onClick={() => {
                                setReturnForm({
                                  returnDate: todayIso(),
                                  enteredCondition: 'Complete - Good',
                                  missingPartsNote: '',
                                  damageOrMissingFee: 0,
                                  notes: '',
                                });
                                setReturnTargetId(r.id);
                              }}
                            >
                              <ArrowUpRight className="w-3.5 h-3.5" /> Log Return
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )
      ) : (
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">14-Day Asset Reservation Grid</h2>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => setWeekStart(addDays(weekStart, -7))}><ChevronLeft className="w-4 h-4" /></Button>
              <span className="text-xs font-semibold">{format(weekStart, 'dd MMM')} – {format(addDays(weekStart, 13), 'dd MMM yyyy')}</span>
              <Button variant="secondary" size="sm" onClick={() => setWeekStart(addDays(weekStart, 7))}><ChevronRight className="w-4 h-4" /></Button>
            </div>
          </div>
          <div className="table-wrapper border border-slate-200 dark:border-slate-700 rounded-xl">
            <table className="leo-table text-[10px]">
              <thead>
                <tr className="bg-sky-50 dark:bg-slate-800">
                  <th className="px-3 py-2 text-left font-bold sticky left-0 bg-sky-50 dark:bg-slate-800 z-20 min-w-[140px]">Asset</th>
                  {calendarDays.map((day) => (
                    <th key={day} className={`px-1.5 py-2 text-center font-semibold min-w-[42px] ${day === today ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200' : ''}`}>
                      {day.slice(5)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.assets
                  .filter((a) => !a.archived && (activeBranchId === 'all' || a.branchId === activeBranchId))
                  .map((a) => {
                    const activeRentals = data.rentals.filter(
                      (r) => r.assetId === a.id && r.status !== 'cancelled' && r.status !== 'closed'
                    );
                    return (
                      <tr key={a.id}>
                        <td className="px-3 py-2 font-bold sticky left-0 bg-white dark:bg-slate-900 z-10 border-r border-slate-100 dark:border-slate-800">
                          <div>{a.assetCode}</div>
                          <div className="text-[9px] text-slate-400 font-normal">{a.status.replace('_', ' ')}</div>
                        </td>
                        {calendarDays.map((day) => {
                          const hit = activeRentals.find((r) => r.startDate <= day && day <= r.dueDate);
                          return (
                            <td key={day} className="p-0.5 text-center">
                              {hit ? (
                                <div
                                  title={`${hit.reservationCode} (${hit.startDate} → ${hit.dueDate})`}
                                  className={`h-6 rounded-md flex items-center justify-center font-bold text-white ${
                                    isRentalOverdue(hit, today)
                                      ? 'bg-rose-500'
                                      : hit.status === 'reserved'
                                        ? 'bg-amber-400 text-amber-950'
                                        : 'bg-sky-600'
                                  }`}
                                >
                                  {hit.reservationCode.slice(-2)}
                                </div>
                              ) : (
                                <div className="h-6 rounded-md bg-slate-50 dark:bg-slate-800/40" />
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-4 text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-sky-600" /> Checked Out</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-amber-400" /> Reserved</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-rose-500" /> Overdue</span>
          </div>
        </Card>
      )}

      {/* New Reservation Modal */}
      <Modal
        open={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        title="New Rental Reservation"
        subtitle="Automatically checks overlapping dates, asset availability, active limits, and member credits."
      >
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Branch" required>
              <Select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                {data.branches.filter((b) => b.active).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </Field>
            <Field label="Adult Member" required>
              <Select value={form.memberId} onChange={(e) => setForm({ ...form, memberId: e.target.value })}>
                {data.members.filter((m) => m.status !== 'archived').map((m) => (
                  <option key={m.id} value={m.id}>{m.memberCode} — {m.alias} ({m.creditBalance} cr)</option>
                ))}
              </Select>
            </Field>
            <Field label="Toy Asset Copy" required>
              <Select value={form.assetId} onChange={(e) => setForm({ ...form, assetId: e.target.value })}>
                {data.assets.filter((a) => !a.archived).map((a) => {
                  const sku = data.skus.find((s) => s.id === a.skuId);
                  return (
                    <option key={a.id} value={a.id}>
                      {a.assetCode} — {sku?.sku} ({a.status.replace('_', ' ')})
                    </option>
                  );
                })}
              </Select>
            </Field>
            <Field label="Plan Credits Used" required>
              <Input type="number" min={0} max={20} value={form.planCreditUsed} onChange={(e) => setForm({ ...form, planCreditUsed: Number(e.target.value) })} />
            </Field>
            <Field label="Start Date" required>
              <Input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
            </Field>
            <Field label="Due Date" required>
              <Input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
            </Field>
          </div>
          <Field label="Checkout Condition Note">
            <Textarea rows={2} value={form.conditionNoteOut} onChange={(e) => setForm({ ...form, conditionNoteOut: e.target.value })} />
          </Field>

          {!liveValidation.ok && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/20 p-3 text-xs text-rose-700 dark:text-rose-300 space-y-1">
              <div className="font-bold">Validation Checks Blocking Reservation:</div>
              <ul className="list-disc pl-4 space-y-0.5">
                {liveValidation.errors.map((err, i) => <li key={i}>{err}</li>)}
              </ul>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setNewModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={!liveValidation.ok}>Create Reservation</Button>
          </div>
        </form>
      </Modal>

      {/* Log Return Intake Modal */}
      <Modal
        open={!!returnTargetId}
        onClose={() => setReturnTargetId(null)}
        title="Log Return Condition Intake"
        subtitle="Record entered condition & missing parts. Manual review happens next in the Return Queue (no toy safety certification)."
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleLogReturn} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Return Date" required>
              <Input type="date" value={returnForm.returnDate} onChange={(e) => setReturnForm({ ...returnForm, returnDate: e.target.value })} />
            </Field>
            <Field label="Entered Condition" required>
              <Select
                value={returnForm.enteredCondition}
                onChange={(e) => setReturnForm({ ...returnForm, enteredCondition: e.target.value as ReturnCondition })}
              >
                <option value="Complete - Good">Complete - Good</option>
                <option value="Minor Wear">Minor Wear</option>
                <option value="Missing Parts">Missing Parts</option>
                <option value="Damaged">Damaged</option>
              </Select>
            </Field>
          </div>
          <Field label="Missing Parts Note">
            <Textarea rows={2} value={returnForm.missingPartsNote} onChange={(e) => setReturnForm({ ...returnForm, missingPartsNote: e.target.value })} placeholder="List any missing tokens, cards, or pieces…" />
          </Field>
          <Field label="Proposed Missing / Damage Fee (₹)">
            <Input type="number" min={0} value={returnForm.damageOrMissingFee} onChange={(e) => setReturnForm({ ...returnForm, damageOrMissingFee: Number(e.target.value) })} />
          </Field>
          <Field label="Intake Notes">
            <Textarea rows={2} value={returnForm.notes} onChange={(e) => setReturnForm({ ...returnForm, notes: e.target.value })} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setReturnTargetId(null)}>Cancel</Button>
            <Button type="submit" variant="butter">Submit to Review Queue</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
