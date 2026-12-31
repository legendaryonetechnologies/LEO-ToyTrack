import React, { useMemo, useState, useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Blocks,
  Users,
  CalendarRange,
  ClipboardCheck,
  ShoppingBag,
  ReceiptIndianRupee,
  BarChart3,
  MessageSquareText,
  Bot,
  Settings,
  Menu,
  X,
  Search,
  Bell,
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  Building2,
  ShieldCheck,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { selectNotifications } from '../../store/selectors';
import { hasPermission, ROLE_METAS, getRoleMeta } from '../../lib/permissions';
import type { ModuleKey, RoleId } from '../../types/domain';
import { LegendaryLogo } from './Logo';
import { Modal, ToastIcon } from '../ui/primitives';
import { cn } from '../../lib/utils';

interface NavGroup {
  label: string;
  items: Array<{ to: string; label: string; key: ModuleKey; icon: React.ComponentType<{ className?: string }> }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [{ to: '/', label: 'Dashboard', key: 'dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Toy Library & Store',
    items: [
      { to: '/catalogue', label: 'Catalogue & Assets', key: 'catalogue', icon: Blocks },
      { to: '/members', label: 'Members & Plans', key: 'members', icon: Users },
      { to: '/rentals', label: 'Reservations & Checkout', key: 'rentals', icon: CalendarRange },
      { to: '/returns', label: 'Returns & Review', key: 'returns', icon: ClipboardCheck },
      { to: '/retail', label: 'Retail & Purchases', key: 'retail', icon: ShoppingBag },
      { to: '/billing', label: 'Billing & Ledger', key: 'billing', icon: ReceiptIndianRupee },
    ],
  },
  {
    label: 'Insights & Tools',
    items: [
      { to: '/reports', label: 'Report Centre', key: 'reports', icon: BarChart3 },
      { to: '/communications', label: 'Communications Demo', key: 'communications', icon: MessageSquareText },
      { to: '/assistant', label: 'Local AI Assistant', key: 'assistant', icon: Bot },
      { to: '/settings', label: 'Settings & Backup', key: 'settings', icon: Settings },
    ],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    data,
    activeRole,
    setRole,
    activeBranchId,
    setActiveBranch,
    updateSettings,
    toasts,
    dismissToast,
  } = useAppStore();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const theme = data.settings.theme;
  const isDark =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const notifications = useMemo(
    () => selectNotifications(data, activeBranchId),
    [data, activeBranchId]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ label: string; meta: string; to: string; kind: string }> = [];
    for (const s of data.skus) {
      if (s.name.toLowerCase().includes(q) || s.sku.toLowerCase().includes(q) || s.category.toLowerCase().includes(q)) {
        results.push({ kind: 'SKU', label: `${s.sku} — ${s.name}`, meta: s.manufacturerAgeLabel, to: `/catalogue?search=${encodeURIComponent(s.sku)}` });
      }
    }
    for (const a of data.assets) {
      if (a.assetCode.toLowerCase().includes(q)) {
        results.push({ kind: 'Asset', label: a.assetCode, meta: a.status.replace('_', ' '), to: `/catalogue?tab=assets&search=${encodeURIComponent(a.assetCode)}` });
      }
    }
    for (const m of data.members) {
      if (m.alias.toLowerCase().includes(q) || m.memberCode.toLowerCase().includes(q)) {
        results.push({ kind: 'Member', label: `${m.memberCode} — ${m.alias}`, meta: m.status.replace('_', ' '), to: `/members?search=${encodeURIComponent(m.memberCode)}` });
      }
    }
    for (const r of data.rentals) {
      if (r.reservationCode.toLowerCase().includes(q)) {
        results.push({ kind: 'Rental', label: r.reservationCode, meta: `${r.startDate} → ${r.dueDate}`, to: `/rentals?search=${encodeURIComponent(r.reservationCode)}` });
      }
    }
    for (const inv of data.sales) {
      if (inv.invoiceCode.toLowerCase().includes(q) || inv.customerAlias.toLowerCase().includes(q)) {
        results.push({ kind: 'Invoice', label: `${inv.invoiceCode} — ${inv.customerAlias}`, meta: inv.status, to: `/retail?tab=sales` });
      }
    }
    return results.slice(0, 12);
  }, [data, searchQuery]);

  const roleMeta = getRoleMeta(activeRole);
  const currentBreadcrumb = useMemo(() => {
    const flat = NAV_GROUPS.flatMap((g) => g.items);
    const match = flat.find((i) => i.to === location.pathname);
    return match?.label ?? 'Workspace';
  }, [location.pathname]);

  const toggleTheme = () => {
    updateSettings({ theme: isDark ? 'light' : 'dark' });
  };

  const renderNav = (isMobile = false) => (
    <div className="flex h-full flex-col">
      <div className={cn('flex items-center justify-between px-4 py-4 border-b border-sky-100 dark:border-slate-800', collapsed && !isMobile && 'px-2 justify-center')}>
        <NavLink to="/" className="min-w-0">
          <LegendaryLogo compact={collapsed && !isMobile} />
        </NavLink>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5" aria-label="Main navigation">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => hasPermission(activeRole, item.key, 'view'));
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.label}>
              {(!collapsed || isMobile) && (
                <div className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {group.label}
                </div>
              )}
              <ul className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={item.to === '/'}
                        title={collapsed && !isMobile ? item.label : undefined}
                        className={({ isActive }) =>
                          cn(
                            'flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium transition-colors',
                            collapsed && !isMobile && 'justify-center px-2',
                            isActive
                              ? 'bg-sky-600 text-white shadow-xs'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-sky-100/70 dark:hover:bg-slate-800'
                          )
                        }
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className={cn('border-t border-sky-100 dark:border-slate-800 px-3 py-3 text-[11px] text-slate-500 dark:text-slate-400', collapsed && !isMobile && 'px-2 text-center')}>
        {!collapsed || isMobile ? (
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-900/40 px-2 py-0.5 text-[10px] font-semibold text-amber-900 dark:text-amber-200">
              <ShieldCheck className="w-3 h-3" /> Demo Roles • Local Only
            </div>
            <p className="text-[10px]">
              Powered by{' '}
              <a
                href="https://www.legendaryone.in"
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-sky-700 dark:text-sky-300 hover:underline"
              >
                Legendary One
              </a>
            </p>
          </div>
        ) : (
          <span className="text-[10px] font-bold text-sky-600">LO</span>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--surface-bg)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'no-print hidden lg:flex flex-col shrink-0 border-r border-sky-100 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 h-screen transition-all duration-200 relative',
          collapsed ? 'w-[70px]' : 'w-64'
        )}
      >
        {renderNav(false)}
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="absolute -right-3 top-20 z-20 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-1 text-slate-500 hover:text-sky-600 shadow-sm cursor-pointer"
        >
          {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
        </button>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full shadow-2xl">
            {renderNav(true)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header */}
        <header className="no-print sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm">
          <div className="flex items-center justify-between gap-2 px-4 sm:px-6 h-16">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open menu"
                className="lg:hidden rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  LEO ToyTrack <span className="mx-1">/</span>
                  <span className="text-sky-700 dark:text-sky-300 font-semibold">{currentBreadcrumb}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* Global Search trigger */}
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3 py-1.5 text-xs text-slate-500 dark:text-slate-300 hover:border-sky-400 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Search SKUs, members, rentals…</span>
                <kbd className="hidden xl:inline rounded bg-white dark:bg-slate-900 px-1.5 py-0.5 text-[10px] font-mono border border-slate-200 dark:border-slate-700">
                  Ctrl K
                </kbd>
              </button>

              {/* Branch Switcher */}
              <div className="hidden sm:flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1">
                <Building2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                <select
                  aria-label="Active branch"
                  value={activeBranchId}
                  onChange={(e) => setActiveBranch(e.target.value)}
                  className="bg-transparent text-xs font-medium text-slate-700 dark:text-slate-100 focus:outline-none cursor-pointer"
                >
                  <option value="all" className="dark:bg-slate-900">All Branches</option>
                  {data.branches.filter((b) => b.active).map((b) => (
                    <option key={b.id} value={b.id} className="dark:bg-slate-900">
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>
              </div>

              {/* Role Switcher */}
              <div className="hidden md:flex items-center gap-1 rounded-xl border border-amber-300/80 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/30 px-2 py-1">
                <select
                  aria-label="Switch demo role"
                  value={activeRole}
                  onChange={(e) => setRole(e.target.value as RoleId)}
                  className="bg-transparent text-xs font-semibold text-amber-950 dark:text-amber-200 focus:outline-none cursor-pointer"
                  title="Demo roles — not secure authentication"
                >
                  {ROLE_METAS.map((r) => (
                    <option key={r.id} value={r.id} className="dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                      {r.shortLabel}
                    </option>
                  ))}
                </select>
              </div>

              {/* Theme Toggle */}
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle color theme"
                className="rounded-xl p-2 text-slate-600 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-sky-700" />}
              </button>

              {/* Notifications */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  aria-label="View notifications"
                  className="relative rounded-xl p-2 text-slate-600 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  {notifications.length > 0 && (
                    <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                      {notifications.length}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl z-40 overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200 dark:border-slate-800">
                      <span className="text-xs font-bold">Local Alerts ({notifications.length})</span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-xs text-sky-600 hover:underline cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      {notifications.length === 0 ? (
                        <p className="p-4 text-xs text-slate-500">No active alerts in current branch scope.</p>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              navigate(n.route);
                            }}
                            className="w-full text-left px-4 py-2.5 hover:bg-sky-50/70 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className={cn(
                                  'h-2 w-2 rounded-full shrink-0',
                                  n.severity === 'danger' ? 'bg-rose-500' : n.severity === 'warning' ? 'bg-amber-400' : 'bg-sky-500'
                                )}
                              />
                              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                                {n.title}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 pl-4">{n.detail}</p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
          {/* Compact mobile branch & role strip */}
          <div className="flex sm:hidden items-center justify-between gap-2 px-4 pb-2.5 border-t border-slate-100 dark:border-slate-800 pt-2">
            <select
              aria-label="Mobile active branch"
              value={activeBranchId}
              onChange={(e) => setActiveBranch(e.target.value)}
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs"
            >
              <option value="all">All Branches</option>
              {data.branches.filter((b) => b.active).map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            <select
              aria-label="Mobile demo role"
              value={activeRole}
              onChange={(e) => setRole(e.target.value as RoleId)}
              className="flex-1 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/30 px-2 py-1 text-xs font-semibold text-amber-950 dark:text-amber-200"
            >
              {ROLE_METAS.map((r) => (
                <option key={r.id} value={r.id}>{r.shortLabel}</option>
              ))}
            </select>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>

        <footer className="no-print border-t border-slate-200/70 dark:border-slate-800 px-6 py-3 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <span>
            {data.settings.productName} • Active Role: <strong>{roleMeta.shortLabel}</strong> (Demo only — not secure auth)
          </span>
          <span>
            Synthetic local data in browser storage • Powered by{' '}
            <a href="https://www.legendaryone.in" target="_blank" rel="noreferrer" className="text-sky-600 dark:text-sky-400 font-semibold hover:underline">
              Legendary One
            </a>
          </span>
        </footer>
      </div>

      {/* Global Search Modal */}
      <Modal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Global Record Search"
        subtitle="Search across SKUs, asset IDs, adult member aliases, rentals, and invoices"
        maxWidth="max-w-lg"
      >
        <input
          autoFocus
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Type SKU, AST-1001, MEM-1001, RNT-1001, INV-1001…"
          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
        />
        <div className="mt-3 max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {searchQuery.trim() === '' ? (
            <p className="py-6 text-center text-xs text-slate-500">Start typing to jump to any linked record.</p>
          ) : searchResults.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">No matching local records found.</p>
          ) : (
            searchResults.map((res, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  setSearchQuery('');
                  navigate(res.to);
                }}
                className="w-full text-left flex items-center justify-between gap-2 px-2 py-2.5 hover:bg-sky-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">{res.label}</div>
                  <div className="text-[11px] text-slate-500">{res.meta}</div>
                </div>
                <span className="rounded-full bg-sky-100 dark:bg-sky-900/50 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300 shrink-0">
                  {res.kind}
                </span>
              </button>
            ))
          )}
        </div>
      </Modal>

      {/* Toasts */}
      <div className="no-print fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-80 max-w-[90vw]" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-lg"
          >
            <ToastIcon type={t.type} />
            <div className="flex-1 min-w-0">
              <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{t.title}</div>
              {t.message && <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{t.message}</div>}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="text-slate-400 hover:text-slate-600 cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
