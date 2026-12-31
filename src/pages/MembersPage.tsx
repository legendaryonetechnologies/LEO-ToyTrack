import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { addDays, format } from 'date-fns';
import { Plus, Search, Users, RefreshCw, Download, Archive, SlidersHorizontal } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { hasPermission } from '../lib/permissions';
import { countActiveMemberRentals } from '../lib/calculations';
import { exportRowsToCsv } from '../lib/exporters';
import { memberSchema } from '../lib/validation';
import { formatCurrencyCompact, formatDate, todayIso } from '../lib/utils';
import type { Member, MemberStatus, SubscriptionPlan } from '../types/domain';
import { PageHeader, RecordTimeline, StatusBadge } from '../components/shared/SharedWidgets';
import { Badge, Button, Card, EmptyState, Field, Input, Modal, Select, SlideOver, Textarea } from '../components/ui/primitives';

export function MembersPage() {
  const [params] = useSearchParams();
  const { data, activeRole, activeBranchId, upsertMember, renewMember, adjustMemberCredit, archiveMember, upsertPlan, pushToast } = useAppStore();

  const canCreate = hasPermission(activeRole, 'members', 'create');
  const canEdit = hasPermission(activeRole, 'members', 'edit');
  const canArchive = hasPermission(activeRole, 'members', 'archive');
  const canExport = hasPermission(activeRole, 'members', 'export');

  const [tab, setTab] = useState<'members' | 'plans'>('members');
  const [search, setSearch] = useState(params.get('search') ?? '');
  const [statusFilter, setStatusFilter] = useState('all');

  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [form, setForm] = useState({
    alias: '',
    contactLabel: '',
    branchId: activeBranchId === 'all' ? data.branches[0]?.id ?? 'BR-ADY' : activeBranchId,
    planId: data.plans[0]?.id ?? 'PLN-STR',
    validFrom: todayIso(),
    validUntil: format(addDays(new Date(), 30), 'yyyy-MM-dd'),
    renewalDate: format(addDays(new Date(), 30), 'yyyy-MM-dd'),
    creditBalance: 4,
    depositHeld: 1000,
    includedItemsLimit: 2,
    status: 'active' as MemberStatus,
    communicationConsent: true,
    optedOut: false,
    notes: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [creditDelta, setCreditDelta] = useState(1);
  const [creditNote, setCreditNote] = useState('');

  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [planForm, setPlanForm] = useState<Omit<SubscriptionPlan, 'id'>>({
    code: '',
    name: '',
    monthlyFee: 899,
    includedCredits: 6,
    maxConcurrentItems: 3,
    defaultDeposit: 1200,
    validityDays: 30,
    lateFeePerDay: 40,
    description: '',
    active: true,
  });

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.members.filter((m) => {
      if (activeBranchId !== 'all' && m.branchId !== activeBranchId) return false;
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (q && !`${m.memberCode} ${m.alias} ${m.contactLabel}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data.members, activeBranchId, statusFilter, search]);

  const openNew = () => {
    const defaultPlan = data.plans[0];
    setEditingMember(null);
    setErrors({});
    setForm({
      alias: '',
      contactLabel: '',
      branchId: activeBranchId === 'all' ? data.branches[0]?.id ?? 'BR-ADY' : activeBranchId,
      planId: defaultPlan?.id ?? 'PLN-STR',
      validFrom: todayIso(),
      validUntil: format(addDays(new Date(), defaultPlan?.validityDays ?? 30), 'yyyy-MM-dd'),
      renewalDate: format(addDays(new Date(), defaultPlan?.validityDays ?? 30), 'yyyy-MM-dd'),
      creditBalance: defaultPlan?.includedCredits ?? 4,
      depositHeld: defaultPlan?.defaultDeposit ?? 1000,
      includedItemsLimit: defaultPlan?.maxConcurrentItems ?? 2,
      status: 'active',
      communicationConsent: true,
      optedOut: false,
      notes: '',
    });
    setMemberModalOpen(true);
  };

  const openEdit = (m: Member) => {
    setEditingMember(m);
    setErrors({});
    setForm({
      alias: m.alias,
      contactLabel: m.contactLabel,
      branchId: m.branchId,
      planId: m.planId,
      validFrom: m.validFrom,
      validUntil: m.validUntil,
      renewalDate: m.renewalDate,
      creditBalance: m.creditBalance,
      depositHeld: m.depositHeld,
      includedItemsLimit: m.includedItemsLimit,
      status: m.status,
      communicationConsent: m.communicationConsent,
      optedOut: m.optedOut,
      notes: m.notes,
    });
    setMemberModalOpen(true);
  };

  const handlePlanChange = (planId: string) => {
    const p = data.plans.find((x) => x.id === planId);
    if (!p) return;
    setForm((f) => ({
      ...f,
      planId,
      creditBalance: editingMember ? f.creditBalance : p.includedCredits,
      depositHeld: editingMember ? f.depositHeld : p.defaultDeposit,
      includedItemsLimit: p.maxConcurrentItems,
      validUntil: editingMember ? f.validUntil : format(addDays(new Date(), p.validityDays), 'yyyy-MM-dd'),
      renewalDate: editingMember ? f.renewalDate : format(addDays(new Date(), p.validityDays), 'yyyy-MM-dd'),
    }));
  };

  const saveMember = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = memberSchema.safeParse({
      ...form,
      depositHeld: Number(form.depositHeld),
      creditBalance: Number(form.creditBalance),
    });
    if (!parsed.success) {
      const nextErr: Record<string, string> = {};
      parsed.error.issues.forEach((i) => { nextErr[String(i.path[0])] = i.message; });
      setErrors(nextErr);
      return;
    }
    const res = upsertMember({
      id: editingMember?.id,
      ...parsed.data,
      includedItemsLimit: Number(form.includedItemsLimit),
      status: form.status,
      notes: form.notes,
    });
    if (!res.ok) {
      setErrors({ validUntil: res.error ?? 'Save failed' });
      return;
    }
    pushToast({ type: 'success', title: editingMember ? 'Member updated' : 'Adult member enrolled' });
    setMemberModalOpen(false);
  };

  const savePlan = (e: React.FormEvent) => {
    e.preventDefault();
    const res = upsertPlan(planForm);
    if (!res.ok) {
      pushToast({ type: 'error', title: 'Could not save plan', message: res.error });
      return;
    }
    pushToast({ type: 'success', title: 'Subscription plan added' });
    setPlanModalOpen(false);
  };

  const handleExport = () => {
    exportRowsToCsv(
      'leo-toytrack-members.csv',
      ['Member Code', 'Adult Alias', 'Plan', 'Branch', 'Valid Until', 'Credits', 'Deposit Held', 'Consent', 'Status'],
      filteredMembers.map((m) => [
        m.memberCode,
        m.alias,
        data.plans.find((p) => p.id === m.planId)?.name ?? m.planId,
        data.branches.find((b) => b.id === m.branchId)?.code ?? m.branchId,
        m.validUntil,
        m.creditBalance,
        m.depositHeld,
        m.optedOut ? 'Opted Out' : m.communicationConsent ? 'Consented' : 'No Consent',
        m.status,
      ])
    );
    pushToast({ type: 'success', title: 'Members exported (CSV)' });
  };

  const activeMemberRef = selectedMember
    ? data.members.find((m) => m.id === selectedMember.id) ?? selectedMember
    : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Members & Subscription Plans"
        subtitle="Fictional adult member profiles only (no child data). Track credit ledgers, refundable deposits, and consent flags."
        actions={
          <>
            {canExport && (
              <Button variant="secondary" size="sm" onClick={handleExport}>
                <Download className="w-4 h-4" /> CSV
              </Button>
            )}
            {canEdit && tab === 'plans' && (
              <Button variant="butter" size="sm" onClick={() => setPlanModalOpen(true)}>
                <Plus className="w-4 h-4" /> New Plan
              </Button>
            )}
            {canCreate && (
              <Button variant="primary" size="sm" onClick={openNew}>
                <Plus className="w-4 h-4" /> Enroll Adult Member
              </Button>
            )}
          </>
        }
      />

      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl bg-sky-50 dark:bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => setTab('members')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                tab === 'members' ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-xs' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Members ({filteredMembers.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('plans')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                tab === 'plans' ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-xs' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Subscription Plans ({data.plans.length})
            </button>
          </div>
          {tab === 'members' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search alias or MEM ID…" className="pl-9 w-56" />
              </div>
              <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-40">
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="expiring_soon">Expiring Soon</option>
                <option value="expired">Expired</option>
                <option value="paused">Paused</option>
                <option value="archived">Archived</option>
              </Select>
            </div>
          )}
        </div>
      </Card>

      {tab === 'members' ? (
        filteredMembers.length === 0 ? (
          <EmptyState icon={<Users className="w-6 h-6" />} title="No members match filters" description="Try clearing the search or status filter." />
        ) : (
          <Card className="overflow-hidden">
            <div className="table-wrapper" tabIndex={0} role="region" aria-label="Members directory">
              <table className="leo-table text-xs">
                <thead>
                  <tr className="bg-sky-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-left">
                    <th className="px-4 py-3 font-semibold">Member / Alias</th>
                    <th className="px-3 py-3 font-semibold">Plan</th>
                    <th className="px-3 py-3 font-semibold">Validity</th>
                    <th className="px-3 py-3 font-semibold text-center">Credits / Active</th>
                    <th className="px-3 py-3 font-semibold text-right">Deposit Held</th>
                    <th className="px-3 py-3 font-semibold">Consent</th>
                    <th className="px-3 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredMembers.map((m) => {
                    const plan = data.plans.find((p) => p.id === m.planId);
                    const activeCount = countActiveMemberRentals(data.rentals, m.id);
                    return (
                      <tr key={m.id} className="hover:bg-sky-50/40 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900 dark:text-slate-100">{m.alias}</div>
                          <div className="text-[11px] text-slate-500">{m.memberCode} • {data.branches.find((b) => b.id === m.branchId)?.code}</div>
                        </td>
                        <td className="px-3 py-3 font-medium">{plan?.name ?? m.planId}</td>
                        <td className="px-3 py-3 tabular-nums">
                          <div>{formatDate(m.validUntil)}</div>
                          <div className="text-[10px] text-slate-400">Renew {formatDate(m.renewalDate)}</div>
                        </td>
                        <td className="px-3 py-3 text-center tabular-nums">
                          <span className="font-bold text-sky-700 dark:text-sky-300">{m.creditBalance} cr</span>
                          <span className="text-slate-400"> • {activeCount}/{m.includedItemsLimit}</span>
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums font-semibold">{formatCurrencyCompact(m.depositHeld)}</td>
                        <td className="px-3 py-3">
                          {m.optedOut ? (
                            <Badge tone="coral">Opted Out</Badge>
                          ) : m.communicationConsent ? (
                            <Badge tone="green">Consented</Badge>
                          ) : (
                            <Badge tone="slate">No Consent</Badge>
                          )}
                        </td>
                        <td className="px-3 py-3"><StatusBadge status={m.status} /></td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <Button variant="ghost" size="sm" onClick={() => setSelectedMember(m)}>Ledger</Button>
                          {canEdit && (
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Renew Plan"
                              onClick={() => {
                                const res = renewMember(m.id);
                                if (res.ok) pushToast({ type: 'success', title: `Renewed ${m.memberCode}` });
                              }}
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </Button>
                          )}
                          {canEdit && <Button variant="ghost" size="sm" onClick={() => openEdit(m)}>Edit</Button>}
                          {canArchive && (
                            <Button variant="ghost" size="sm" onClick={() => archiveMember(m.id)} aria-label="Archive member">
                              <Archive className="w-3.5 h-3.5" />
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
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {data.plans.map((p) => (
            <Card key={p.id} className="p-4 flex flex-col gap-3 border-t-4 border-t-sky-500">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase text-sky-700 dark:text-sky-300">{p.code}</span>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{p.name}</h3>
                </div>
                <Badge tone="butter">{p.validityDays}d</Badge>
              </div>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-slate-50 tabular-nums">
                {formatCurrencyCompact(p.monthlyFee)}
                <span className="text-xs font-normal text-slate-500"> / period</span>
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">{p.description}</p>
              <div className="mt-auto pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1 text-xs">
                <div className="flex justify-between"><span className="text-slate-500">Included Credits</span><span className="font-bold">{p.includedCredits}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Max Concurrent Items</span><span className="font-bold">{p.maxConcurrentItems}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Default Deposit</span><span className="font-bold">{formatCurrencyCompact(p.defaultDeposit)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Late Fee / Day</span><span className="font-bold">{formatCurrencyCompact(p.lateFeePerDay)}</span></div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Member Modal */}
      <Modal
        open={memberModalOpen}
        onClose={() => setMemberModalOpen(false)}
        title={editingMember ? `Edit ${editingMember.memberCode}` : 'Enroll Adult Member'}
        subtitle="Use fictional adult aliases only — never collect child records or real sensitive IDs."
      >
        <form onSubmit={saveMember} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Adult Member Alias" required error={errors.alias}>
              <Input value={form.alias} onChange={(e) => setForm({ ...form, alias: e.target.value })} placeholder="e.g. Meera Sundar (Adult)" />
            </Field>
            <Field label="Placeholder Contact Label" required error={errors.contactLabel}>
              <Input value={form.contactLabel} onChange={(e) => setForm({ ...form, contactLabel: e.target.value })} placeholder="name.demo@example.in" />
            </Field>
            <Field label="Branch" required>
              <Select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                {data.branches.filter((b) => b.active).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </Field>
            <Field label="Subscription Plan" required>
              <Select value={form.planId} onChange={(e) => handlePlanChange(e.target.value)}>
                {data.plans.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.includedCredits} cr)</option>)}
              </Select>
            </Field>
            <Field label="Valid From" required>
              <Input type="date" value={form.validFrom} onChange={(e) => setForm({ ...form, validFrom: e.target.value })} />
            </Field>
            <Field label="Valid Until" required error={errors.validUntil}>
              <Input type="date" value={form.validUntil} onChange={(e) => setForm({ ...form, validUntil: e.target.value, renewalDate: e.target.value })} />
            </Field>
            <Field label="Credits Balance" required>
              <Input type="number" min={0} value={form.creditBalance} onChange={(e) => setForm({ ...form, creditBalance: Number(e.target.value) })} />
            </Field>
            <Field label="Refundable Deposit (₹)" required>
              <Input type="number" min={0} value={form.depositHeld} onChange={(e) => setForm({ ...form, depositHeld: Number(e.target.value) })} />
            </Field>
            <Field label="Max Concurrent Items">
              <Input type="number" min={1} max={10} value={form.includedItemsLimit} onChange={(e) => setForm({ ...form, includedItemsLimit: Number(e.target.value) })} />
            </Field>
            <Field label="Status">
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as MemberStatus })}>
                <option value="active">Active</option>
                <option value="expiring_soon">Expiring Soon</option>
                <option value="paused">Paused</option>
                <option value="expired">Expired</option>
              </Select>
            </Field>
          </div>
          <div className="flex flex-wrap gap-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.communicationConsent}
                onChange={(e) => setForm({ ...form, communicationConsent: e.target.checked, optedOut: e.target.checked ? false : form.optedOut })}
              />
              <span>Reminder communication consent</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.optedOut}
                onChange={(e) => setForm({ ...form, optedOut: e.target.checked, communicationConsent: e.target.checked ? false : form.communicationConsent })}
              />
              <span className="text-rose-600 dark:text-rose-400 font-medium">Opted out of demo reminders</span>
            </label>
          </div>
          <Field label="Notes">
            <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setMemberModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">{editingMember ? 'Save Member' : 'Enroll Member'}</Button>
          </div>
        </form>
      </Modal>

      {/* Plan Modal */}
      <Modal open={planModalOpen} onClose={() => setPlanModalOpen(false)} title="Create Subscription Plan" maxWidth="max-w-lg">
        <form onSubmit={savePlan} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Plan Code" required><Input value={planForm.code} onChange={(e) => setPlanForm({ ...planForm, code: e.target.value.toUpperCase() })} placeholder="MEGA" /></Field>
            <Field label="Plan Name" required><Input value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} /></Field>
            <Field label="Fee (₹)"><Input type="number" min={0} value={planForm.monthlyFee} onChange={(e) => setPlanForm({ ...planForm, monthlyFee: Number(e.target.value) })} /></Field>
            <Field label="Included Credits"><Input type="number" min={1} value={planForm.includedCredits} onChange={(e) => setPlanForm({ ...planForm, includedCredits: Number(e.target.value) })} /></Field>
            <Field label="Max Items"><Input type="number" min={1} value={planForm.maxConcurrentItems} onChange={(e) => setPlanForm({ ...planForm, maxConcurrentItems: Number(e.target.value) })} /></Field>
            <Field label="Default Deposit (₹)"><Input type="number" min={0} value={planForm.defaultDeposit} onChange={(e) => setPlanForm({ ...planForm, defaultDeposit: Number(e.target.value) })} /></Field>
            <Field label="Validity (Days)"><Input type="number" min={1} value={planForm.validityDays} onChange={(e) => setPlanForm({ ...planForm, validityDays: Number(e.target.value) })} /></Field>
            <Field label="Late Fee/Day (₹)"><Input type="number" min={0} value={planForm.lateFeePerDay} onChange={(e) => setPlanForm({ ...planForm, lateFeePerDay: Number(e.target.value) })} /></Field>
          </div>
          <Field label="Description"><Textarea rows={2} value={planForm.description} onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })} /></Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setPlanModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Plan</Button>
          </div>
        </form>
      </Modal>

      {/* Member Credit Ledger SlideOver */}
      <SlideOver
        open={!!activeMemberRef}
        onClose={() => setSelectedMember(null)}
        title={activeMemberRef?.alias ?? ''}
        subtitle={activeMemberRef ? `${activeMemberRef.memberCode} • Credit Ledger & Activity` : ''}
      >
        {activeMemberRef && (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-sky-50 dark:bg-slate-800 p-3">
                <span className="text-[11px] text-slate-500 block">Credits</span>
                <span className="text-xl font-bold text-sky-700 dark:text-sky-300 tabular-nums">{activeMemberRef.creditBalance}</span>
              </div>
              <div className="rounded-xl bg-amber-50 dark:bg-slate-800 p-3">
                <span className="text-[11px] text-slate-500 block">Deposit</span>
                <span className="text-lg font-bold tabular-nums">{formatCurrencyCompact(activeMemberRef.depositHeld)}</span>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3">
                <span className="text-[11px] text-slate-500 block">Limit</span>
                <span className="text-xl font-bold tabular-nums">{activeMemberRef.includedItemsLimit}</span>
              </div>
            </div>

            {canEdit && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2">
                <div className="text-xs font-bold flex items-center gap-1.5"><SlidersHorizontal className="w-3.5 h-3.5" /> Adjust Plan Credits</div>
                <div className="flex gap-2">
                  <Input type="number" className="w-24" value={creditDelta} onChange={(e) => setCreditDelta(Number(e.target.value))} />
                  <Input placeholder="Reason / note" value={creditNote} onChange={(e) => setCreditNote(e.target.value)} />
                  <Button
                    size="sm"
                    variant="butter"
                    onClick={() => {
                      const res = adjustMemberCredit(activeMemberRef.id, creditDelta, creditNote || 'Counter adjustment');
                      if (res.ok) {
                        pushToast({ type: 'success', title: 'Credit ledger updated' });
                        setCreditNote('');
                      } else {
                        pushToast({ type: 'error', title: 'Adjustment blocked', message: res.error });
                      }
                    }}
                  >
                    Apply
                  </Button>
                </div>
              </div>
            )}

            <div>
              <h3 className="text-xs font-bold uppercase text-slate-500 mb-2">Credit Ledger</h3>
              <div className="space-y-1.5">
                {activeMemberRef.creditLedger.map((entry) => (
                  <div key={entry.id} className="flex items-center justify-between rounded-lg border border-slate-100 dark:border-slate-800 px-3 py-2 text-xs">
                    <div>
                      <div className="font-semibold">{entry.note}</div>
                      <div className="text-[10px] text-slate-500">{entry.date} • {entry.reference}</div>
                    </div>
                    <div className="text-right tabular-nums">
                      <div className={`font-bold ${entry.delta >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {entry.delta >= 0 ? `+${entry.delta}` : entry.delta}
                      </div>
                      <div className="text-[10px] text-slate-400">Bal: {entry.balanceAfter}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase text-slate-500 mb-3">Profile Timeline</h3>
              <RecordTimeline events={activeMemberRef.timeline} />
            </div>
          </div>
        )}
      </SlideOver>
    </div>
  );
}
