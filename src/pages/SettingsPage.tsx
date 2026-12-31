import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Upload, RotateCcw, Plus, ShieldCheck, Building2, History, Save } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { exportBackupJson, validateBackupPayload } from '../lib/exporters';
import { ROLE_METAS, PERMISSIONS_MATRIX } from '../lib/permissions';
import { formatDateTime } from '../lib/utils';
import type { ModuleKey } from '../types/domain';
import { PageHeader } from '../components/shared/SharedWidgets';
import { Badge, Button, Card, ConfirmDialog, Field, Input, Modal, Select, Textarea } from '../components/ui/primitives';

export function SettingsPage() {
  const [params] = useSearchParams();
  const { data, updateSettings, addBranch, restoreBackup, resetDemoData, pushToast } = useAppStore();
  const [tab, setTab] = useState<'brand' | 'branches' | 'roles' | 'backup' | 'audit'>(
    (params.get('tab') as 'brand' | 'branches' | 'roles' | 'backup' | 'audit') || 'brand'
  );

  const [form, setForm] = useState(data.settings);
  const [branchModal, setBranchModal] = useState(false);
  const [newBranch, setNewBranch] = useState({ code: '', name: '', city: '', address: '', phone: '', hours: 'Tue–Sun 10:00–19:30' });
  const [confirmReset, setConfirmReset] = useState(false);
  const [restoreErrors, setRestoreErrors] = useState<string[]>([]);

  const saveBrand = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings(form);
  };

  const handleAddBranch = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addBranch({ ...newBranch, isDefault: false, active: true });
    if (!res.ok) {
      pushToast({ type: 'error', title: 'Branch creation failed', message: res.error });
      return;
    }
    pushToast({ type: 'success', title: `Added branch ${newBranch.name}` });
    setBranchModal(false);
    setNewBranch({ code: '', name: '', city: '', address: '', phone: '', hours: 'Tue–Sun 10:00–19:30' });
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const check = validateBackupPayload(text);
    if (!check.ok || !check.data) {
      setRestoreErrors(check.errors);
      pushToast({ type: 'error', title: 'Backup validation failed', message: 'Existing data was not overwritten.' });
      return;
    }
    setRestoreErrors([]);
    restoreBackup(check.data);
  };

  const modules: ModuleKey[] = ['catalogue', 'members', 'rentals', 'returns', 'retail', 'billing', 'reports', 'settings'];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings, Roles & Backup"
        subtitle="Configure brand details, tax placeholders, branches, demo permissions matrix, local JSON backup/restore, and audit log."
      />

      <Card className="p-3">
        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-sky-50 dark:bg-slate-800 p-1">
          {[
            { id: 'brand', label: 'Brand & Policy' },
            { id: 'branches', label: 'Branches' },
            { id: 'roles', label: 'Demo Roles Matrix' },
            { id: 'backup', label: 'Backup & Reset' },
            { id: 'audit', label: `Audit Log (${data.auditLogs.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                tab === t.id ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-xs' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </Card>

      {tab === 'brand' && (
        <Card className="p-5">
          <form onSubmit={saveBrand} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Company Name"><Input value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} /></Field>
              <Field label="Product Name"><Input value={form.productName} onChange={(e) => setForm({ ...form, productName: e.target.value })} /></Field>
              <Field label="GSTIN Demo Placeholder"><Input value={form.gstinDemoPlaceholder} onChange={(e) => setForm({ ...form, gstinDemoPlaceholder: e.target.value })} /></Field>
              <Field label="Default Tax Rate (%)"><Input type="number" min={0} max={28} value={form.defaultTaxRate} onChange={(e) => setForm({ ...form, defaultTaxRate: Number(e.target.value) })} /></Field>
              <Field label="Tax Label"><Input value={form.taxLabel} onChange={(e) => setForm({ ...form, taxLabel: e.target.value })} /></Field>
              <Field label="Appearance Theme">
                <Select value={form.theme} onChange={(e) => setForm({ ...form, theme: e.target.value as typeof form.theme })}>
                  <option value="light">Light (Sky &amp; Butter)</option>
                  <option value="dark">Dark</option>
                  <option value="system">System</option>
                </Select>
              </Field>
              <Field label="Max Reservation Days"><Input type="number" min={1} max={90} value={form.borrowingPolicy.maxReservationDays} onChange={(e) => setForm({ ...form, borrowingPolicy: { ...form.borrowingPolicy, maxReservationDays: Number(e.target.value) } })} /></Field>
              <Field label="Default Late Fee / Day (₹)"><Input type="number" min={0} value={form.borrowingPolicy.defaultLateFeePerDay} onChange={(e) => setForm({ ...form, borrowingPolicy: { ...form.borrowingPolicy, defaultLateFeePerDay: Number(e.target.value) } })} /></Field>
            </div>
            <Field label="Business Address (Printable Receipts)"><Input value={form.businessAddress} onChange={(e) => setForm({ ...form, businessAddress: e.target.value })} /></Field>
            <Field label="Invoice Footer Disclaimer"><Textarea rows={2} value={form.invoiceFooterNote} onChange={(e) => setForm({ ...form, invoiceFooterNote: e.target.value })} /></Field>
            <Button type="submit" variant="primary"><Save className="w-4 h-4" /> Save Settings Locally</Button>
          </form>
        </Card>
      )}

      {tab === 'branches' && (
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-2"><Building2 className="w-4 h-4 text-sky-600" /> Store &amp; Library Branches</h2>
            <Button size="sm" variant="primary" onClick={() => setBranchModal(true)}><Plus className="w-4 h-4" /> Add Branch</Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {data.branches.map((b) => (
              <div key={b.id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-sm">{b.name}</span>
                  <Badge tone="sky">{b.code}</Badge>
                </div>
                <p className="text-xs text-slate-500">{b.address}</p>
                <p className="text-[11px] text-slate-400">{b.phone} • {b.hours}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'roles' && (
        <Card className="p-5 space-y-3 overflow-hidden">
          <div className="flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-900/25 border border-amber-200 dark:border-amber-800 rounded-xl px-3 py-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Demo roles — not secure authentication. Switch roles anytime from the header dropdown.</span>
          </div>
          <div className="table-wrapper">
            <table className="leo-table text-[11px]">
              <thead>
                <tr className="bg-sky-50 dark:bg-slate-800 text-left">
                  <th className="px-3 py-2.5 font-bold">Role</th>
                  {modules.map((m) => <th key={m} className="px-2 py-2.5 font-bold capitalize">{m}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {ROLE_METAS.map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2.5 font-bold whitespace-nowrap">{r.shortLabel}</td>
                    {modules.map((m) => (
                      <td key={m} className="px-2 py-2.5 text-slate-600 dark:text-slate-300">
                        {PERMISSIONS_MATRIX[r.id]?.[m]?.join(', ') || '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'backup' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-bold">JSON Backup &amp; Restore</h2>
            <p className="text-xs text-slate-500">
              All records live inside your browser&apos;s localStorage. Export a validated JSON snapshot or restore safely with relationship integrity checks.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size="sm" onClick={() => { exportBackupJson(data); pushToast({ type: 'success', title: 'Backup JSON downloaded' }); }}>
                <Download className="w-4 h-4" /> Export Backup JSON
              </Button>
              <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium cursor-pointer hover:bg-slate-50">
                <Upload className="w-4 h-4" /> Restore from JSON
                <input type="file" accept=".json" onChange={handleRestoreFile} className="hidden" />
              </label>
            </div>
            {restoreErrors.length > 0 && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 p-3 text-xs text-rose-700 dark:text-rose-300">
                <div className="font-bold mb-1">Restore aborted (existing data preserved):</div>
                <ul className="list-disc pl-4 space-y-0.5">{restoreErrors.map((e, i) => <li key={i}>{e}</li>)}</ul>
              </div>
            )}
          </Card>

          <Card className="p-5 space-y-3 border-rose-200 dark:border-rose-900/60">
            <h2 className="text-sm font-bold text-rose-700 dark:text-rose-300">Reset Demo Data</h2>
            <p className="text-xs text-slate-500">
              Replaces all locally saved edits with the original synthetic LEO ToyTrack demo dataset (3 branches, 10 SKUs, 14 asset copies, 8 adult members, 10 rentals, 4 returns).
            </p>
            <Button variant="danger" size="sm" onClick={() => setConfirmReset(true)}>
              <RotateCcw className="w-4 h-4" /> Reset Demo Data
            </Button>
          </Card>
        </div>
      )}

      {tab === 'audit' && (
        <Card className="overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2 text-sm font-bold">
            <History className="w-4 h-4 text-sky-600" /> Local Activity &amp; Audit History
          </div>
          <div className="table-wrapper">
            <table className="leo-table text-xs">
              <thead>
                <tr className="bg-sky-50 dark:bg-slate-800 text-left">
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-3 py-2.5">Actor / Role</th>
                  <th className="px-3 py-2.5">Module</th>
                  <th className="px-3 py-2.5">Ref</th>
                  <th className="px-4 py-2.5">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.auditLogs.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-2.5 tabular-nums whitespace-nowrap text-slate-500">{formatDateTime(a.timestamp)}</td>
                    <td className="px-3 py-2.5">{a.actor} <span className="text-[10px] text-slate-400">({a.role})</span></td>
                    <td className="px-3 py-2.5 capitalize">{a.module}</td>
                    <td className="px-3 py-2.5 font-bold text-sky-700 dark:text-sky-300">{a.reference}</td>
                    <td className="px-4 py-2.5">{a.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={branchModal} onClose={() => setBranchModal(false)} title="Add Store / Library Branch" maxWidth="max-w-md">
        <form onSubmit={handleAddBranch} className="space-y-3">
          <Field label="Code (3 letters)" required><Input value={newBranch.code} onChange={(e) => setNewBranch({ ...newBranch, code: e.target.value.toUpperCase() })} placeholder="VEL" maxLength={5} /></Field>
          <Field label="Branch Name" required><Input value={newBranch.name} onChange={(e) => setNewBranch({ ...newBranch, name: e.target.value })} /></Field>
          <Field label="City" required><Input value={newBranch.city} onChange={(e) => setNewBranch({ ...newBranch, city: e.target.value })} /></Field>
          <Field label="Address"><Input value={newBranch.address} onChange={(e) => setNewBranch({ ...newBranch, address: e.target.value })} /></Field>
          <Field label="Phone Placeholder"><Input value={newBranch.phone} onChange={(e) => setNewBranch({ ...newBranch, phone: e.target.value })} /></Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setBranchModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Add Branch</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmReset}
        title="Reset all demo data?"
        message="This will clear every local edit you made and restore the initial synthetic LEO ToyTrack fixtures."
        confirmLabel="Yes, Reset Data"
        danger
        onConfirm={resetDemoData}
        onClose={() => setConfirmReset(false)}
      />
    </div>
  );
}
