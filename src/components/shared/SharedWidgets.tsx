import React from 'react';
import { Badge } from '../ui/primitives';
import { cn } from '../../lib/utils';
import type { TimelineEvent } from '../../types/domain';
import { formatDateTime } from '../../lib/utils';

export function StatusBadge({ status }: { status: string }) {
  const s = status.toLowerCase();
  let tone: 'sky' | 'coral' | 'butter' | 'green' | 'amber' | 'slate' | 'red' | 'indigo' = 'slate';
  if (['available', 'active', 'paid', 'approved_release', 'released', 'closed', 'complete - good', 'simulated_sent', 'posted'].includes(s)) {
    tone = s === 'available' || s === 'active' ? 'sky' : 'green';
  } else if (['reserved', 'expiring_soon', 'pending', 'partially_paid', 'minor wear', 'draft'].includes(s)) {
    tone = 'butter';
  } else if (['rented_out', 'checked_out', 'in_review', 'returned_pending_review', 'hold_review', 'missing parts'].includes(s)) {
    tone = 'amber';
  } else if (['overdue', 'held', 'expired', 'damaged', 'charge_applied', 'voided', 'cancelled'].includes(s)) {
    tone = 'coral';
  } else if (['maintenance', 'archived', 'paused', 'reversed'].includes(s)) {
    tone = 'slate';
  }
  const label = status.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
  return <Badge tone={tone}>{label}</Badge>;
}

export function KpiCard({
  label,
  value,
  sublabel,
  icon,
  accent = 'sky',
  onClick,
}: {
  label: string;
  value: string | number;
  sublabel: string;
  icon: React.ReactNode;
  accent?: 'sky' | 'coral' | 'butter' | 'green' | 'indigo';
  onClick?: () => void;
}) {
  const accents = {
    sky: 'border-t-sky-500 bg-sky-50/70 dark:bg-sky-900/30 text-sky-600 dark:text-sky-300',
    coral: 'border-t-rose-500 bg-rose-50/70 dark:bg-rose-900/30 text-rose-600 dark:text-rose-300',
    butter: 'border-t-amber-400 bg-amber-50/80 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300',
    green: 'border-t-emerald-500 bg-emerald-50/70 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-300',
    indigo: 'border-t-indigo-500 bg-indigo-50/70 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-300',
  };
  const borderTop = accents[accent].split(' ')[0];
  const iconBox = accents[accent].split(' ').slice(1).join(' ');

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'text-left w-full rounded-2xl border border-slate-200 dark:border-slate-800 border-t-4 bg-white dark:bg-slate-900 p-4 shadow-xs transition-all hover:shadow-md hover:-translate-y-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500',
        borderTop
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 truncate">
            {label}
          </p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 tabular-nums">
            {value}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">{sublabel}</p>
        </div>
        <div className={cn('rounded-xl p-2.5 shrink-0', iconBox)}>{icon}</div>
      </div>
    </button>
  );
}

export function RecordTimeline({ events }: { events: TimelineEvent[] }) {
  if (!events.length) {
    return <p className="text-xs text-slate-500">No recorded events yet.</p>;
  }
  return (
    <ol className="relative space-y-3 border-l-2 border-sky-200 dark:border-slate-700 pl-4 ml-1.5">
      {events.map((ev) => (
        <li key={ev.id} className="relative">
          <span className="absolute -left-[22px] top-1 h-2.5 w-2.5 rounded-full bg-sky-500 ring-2 ring-white dark:ring-slate-900" />
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">{ev.action}</span>
            <span className="text-[11px] text-slate-500 tabular-nums">{formatDateTime(ev.timestamp)}</span>
          </div>
          {ev.note && <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{ev.note}</p>}
          <p className="text-[11px] text-slate-400 mt-0.5">
            {ev.actor} • {ev.role.replace(/_/g, ' ')}
          </p>
        </li>
      ))}
    </ol>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          {title}
        </h1>
        {subtitle && <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
