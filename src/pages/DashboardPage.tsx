import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Blocks,
  CalendarRange,
  AlertTriangle,
  Ticket,
  ClipboardCheck,
  ShoppingBag,
  ArrowRight,
  Plus,
  Bot,
  Sparkles,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from 'recharts';
import { useAppStore } from '../store/useAppStore';
import {
  selectAssetDistribution,
  selectCategoryStockChart,
  selectDashboardKpis,
} from '../store/selectors';
import { KpiCard, PageHeader, StatusBadge } from '../components/shared/SharedWidgets';
import { Button, Card, Badge } from '../components/ui/primitives';
import { formatCurrencyCompact, formatDate, formatDateTime, todayIso } from '../lib/utils';
import { isRentalOverdue } from '../lib/calculations';

export function DashboardPage() {
  const navigate = useNavigate();
  const { data, activeBranchId } = useAppStore();

  const kpis = useMemo(() => selectDashboardKpis(data, activeBranchId), [data, activeBranchId]);
  const assetDist = useMemo(() => selectAssetDistribution(data, activeBranchId), [data, activeBranchId]);
  const categoryData = useMemo(() => selectCategoryStockChart(data, activeBranchId), [data, activeBranchId]);

  const branchName =
    activeBranchId === 'all'
      ? 'All Branches'
      : data.branches.find((b) => b.id === activeBranchId)?.name ?? activeBranchId;

  const inBranch = (bId: string) => activeBranchId === 'all' || bId === activeBranchId;
  const today = todayIso();

  const pendingReturns = useMemo(
    () =>
      data.returns
        .filter((r) => inBranch(r.branchId) && (r.reviewDecision === 'pending' || r.holdStatus === 'held'))
        .slice(0, 5),
    [data.returns, activeBranchId]
  );

  const overdueList = useMemo(
    () =>
      data.rentals
        .filter((r) => inBranch(r.branchId) && isRentalOverdue(r, today))
        .slice(0, 5),
    [data.rentals, activeBranchId, today]
  );

  const recentAudit = useMemo(
    () =>
      data.auditLogs
        .filter((a) => a.branchId === 'all' || inBranch(a.branchId))
        .slice(0, 6),
    [data.auditLogs, activeBranchId]
  );

  const journeySteps = [
    { step: 1, title: 'Register Toy SKU', sub: `${data.skus.length} SKUs`, to: '/catalogue' },
    { step: 2, title: 'Member / Plan', sub: `${kpis.activeMembers} active`, to: '/members' },
    { step: 3, title: 'Reserve Asset', sub: `${kpis.availableAssets} ready`, to: '/rentals' },
    { step: 4, title: 'Check Out', sub: `${kpis.checkedOutCount} out`, to: '/rentals' },
    { step: 5, title: 'Return Review', sub: `${kpis.pendingInspections} open`, to: '/returns' },
    { step: 6, title: 'Availability & Bill', sub: formatCurrencyCompact(kpis.totalBillingDue) + ' due', to: '/billing' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operations Dashboard"
        subtitle={`Live local snapshot for ${branchName} • All metrics derived directly from stored records.`}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => navigate('/assistant')}>
              <Bot className="w-4 h-4 text-sky-600" /> Local AI Assistant
            </Button>
            <Button variant="butter" size="sm" onClick={() => navigate('/returns')}>
              <ClipboardCheck className="w-4 h-4" /> Return Queue ({kpis.pendingInspections})
            </Button>
            <Button variant="primary" size="sm" onClick={() => navigate('/rentals?action=new')}>
              <Plus className="w-4 h-4" /> New Reservation
            </Button>
          </>
        }
      />

      {/* KPI Grid (6 Required Metrics) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <KpiCard
          label="Toy Stock (Rental + Retail)"
          value={`${kpis.totalAssets} / ${kpis.retailUnits}`}
          sublabel={`${kpis.availableAssets} rental copies available • ${kpis.lowStockCount} low retail SKUs`}
          icon={<Blocks className="w-5 h-5" />}
          accent="sky"
          onClick={() => navigate('/catalogue')}
        />
        <KpiCard
          label="Rentals Active"
          value={kpis.activeRentals}
          sublabel={`${kpis.checkedOutCount} checked out • ${kpis.reservedCount} reserved`}
          icon={<CalendarRange className="w-5 h-5" />}
          accent="indigo"
          onClick={() => navigate('/rentals')}
        />
        <KpiCard
          label="Overdue Returns"
          value={kpis.overdueReturns}
          sublabel={kpis.overdueReturns > 0 ? 'Action needed: contact & intake' : 'No overdue items right now'}
          icon={<AlertTriangle className="w-5 h-5" />}
          accent="coral"
          onClick={() => navigate('/rentals?status=overdue')}
        />
        <KpiCard
          label="Membership Redemptions"
          value={kpis.membershipRedemptions}
          sublabel={`Credits redeemed across non-cancelled rentals`}
          icon={<Ticket className="w-5 h-5" />}
          accent="butter"
          onClick={() => navigate('/members')}
        />
        <KpiCard
          label="Inspections & Holds"
          value={kpis.pendingInspections}
          sublabel="Return condition reviews or held assets"
          icon={<ClipboardCheck className="w-5 h-5" />}
          accent="butter"
          onClick={() => navigate('/returns')}
        />
        <KpiCard
          label="Retail Sales (Posted)"
          value={formatCurrencyCompact(kpis.totalSales, data.settings.currencySymbol)}
          sublabel={`${kpis.salesCount} posted invoice(s) • ${formatCurrencyCompact(kpis.totalBillingDue)} billing due`}
          icon={<ShoppingBag className="w-5 h-5" />}
          accent="green"
          onClick={() => navigate('/retail?tab=sales')}
        />
      </div>

      {/* End-to-End Workflow Journey */}
      <Card className="p-4 bg-gradient-to-r from-sky-50 via-white to-amber-50/70 dark:from-slate-900 dark:via-slate-900 dark:to-slate-800/80 border-sky-200/80 dark:border-slate-700">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Primary ToyTrack Workflow
            </h2>
          </div>
          <Badge tone="sky">Interactive Demo Flow</Badge>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {journeySteps.map((js) => (
            <button
              key={js.step}
              type="button"
              onClick={() => navigate(js.to)}
              className="group rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900/90 p-2.5 text-left hover:border-sky-400 hover:shadow-xs transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-sky-100 dark:bg-sky-900/60 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                  {js.step}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-600 transition-transform group-hover:translate-x-0.5" />
              </div>
              <div className="mt-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{js.title}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{js.sub}</div>
            </button>
          ))}
        </div>
      </Card>

      {/* Operational Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Return &amp; Review Queue</h2>
              <p className="text-[11px] text-slate-500">Entered conditions awaiting manual review or held parts</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/returns')}>
              Open Queue <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>
          {pendingReturns.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">All return records have been reviewed and released.</p>
          ) : (
            <div className="space-y-2">
              {pendingReturns.map((rt) => {
                const asset = data.assets.find((a) => a.id === rt.assetId);
                const member = data.members.find((m) => m.id === rt.memberId);
                return (
                  <button
                    key={rt.id}
                    type="button"
                    onClick={() => navigate(`/returns?selected=${rt.id}`)}
                    className="w-full text-left flex items-center justify-between gap-3 rounded-xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-900/15 px-3 py-2.5 hover:bg-amber-50 dark:hover:bg-amber-900/25 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">{rt.returnCode}</span>
                        <span className="text-xs text-slate-600 dark:text-slate-300 truncate">
                          {asset?.assetCode} • {member?.alias}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {rt.enteredCondition}
                        {rt.missingPartsNote ? ` — ${rt.missingPartsNote}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <StatusBadge status={rt.reviewDecision} />
                      <span className="text-[10px] text-slate-500 tabular-nums">{formatDate(rt.returnDate)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="p-4 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Overdue Rentals &amp; Alerts</h2>
              <p className="text-[11px] text-slate-500">Rentals past due date as of {today}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/rentals?status=overdue')}>
              View All <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>
          {overdueList.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">No overdue rentals in this branch scope.</p>
          ) : (
            <div className="space-y-2">
              {overdueList.map((r) => {
                const asset = data.assets.find((a) => a.id === r.assetId);
                const member = data.members.find((m) => m.id === r.memberId);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => navigate(`/rentals?status=overdue`)}
                    className="w-full text-left flex items-center justify-between gap-3 rounded-xl border border-rose-200/80 dark:border-rose-800/60 bg-rose-50/50 dark:bg-rose-900/15 px-3 py-2.5 hover:bg-rose-50 dark:hover:bg-rose-900/25 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {r.reservationCode} — {member?.alias}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                        Asset {asset?.assetCode} • Due {formatDate(r.dueDate)}
                      </div>
                    </div>
                    <StatusBadge status="overdue" />
                  </button>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Rental Asset Circulation Status</h2>
          <p className="text-[11px] text-slate-500 mb-3">Click-through counts across {kpis.totalAssets} active asset copies</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={assetDist}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={54}
                  outerRadius={88}
                  paddingAngle={3}
                >
                  {assetDist.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Retail Stock vs Rental Copies by Category</h2>
          <p className="text-[11px] text-slate-500 mb-3">Separate pools: retail units for sale vs library rental copies</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.5} />
                <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="retailUnits" name="Retail Units" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                <Bar dataKey="rentalAssets" name="Rental Copies" fill="#facc15" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Recent Activity */}
      <Card className="p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Recent Local Activity Log</h2>
          <Button variant="ghost" size="sm" onClick={() => navigate('/settings?tab=audit')}>
            Full Audit Log <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {recentAudit.map((log) => (
            <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
              <div className="min-w-0">
                <span className="font-semibold text-sky-700 dark:text-sky-300 mr-2">{log.reference}</span>
                <span className="text-slate-800 dark:text-slate-200">{log.summary}</span>
              </div>
              <div className="text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                {log.actor} • {formatDateTime(log.timestamp)}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
