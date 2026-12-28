'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BarChart3,
  CalendarRange,
  Clock,
  DollarSign,
  FileSpreadsheet,
  PieChart as PieChartIcon,
  RefreshCw,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { useCRM } from '@/context/crm-context';
import { useIsClient } from '@/lib/hooks';
import { LEAD_STAGES } from '@/lib/constants';
import {
  computeDailySalesReport,
  computeEmployeePerformance,
  computeMonthlyConversions,
  getLeadsWithoutUpdates,
  toLocalDateISO,
} from '@/lib/followup-analytics';
import { formatCurrency } from '@/lib/utils';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { StatusBadge } from '@/components/shared/status-badge';
import { DocumentMonitoringSections } from '@/components/documents/document-monitoring-sections';

type DateRangeKey = 'ALL' | '6M' | '3M';

const STATUS_COLORS: Record<string, string> = {
  Draft: '#64748b',
  Sent: '#2563eb',
  Accepted: '#10b981',
  Rejected: '#ef4444',
  Expired: '#f59e0b',
  Paid: '#10b981',
  'Partially Paid': '#f59e0b',
  Pending: '#2563eb',
  Overdue: '#ef4444',
};

function ChartPlaceholder() {
  return <div className="h-[260px] w-full animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />;
}

function ReportChartEmpty({
  icon: Icon,
  message,
}: {
  icon: React.ComponentType<{ className?: string }>;
  message: string;
}) {
  return (
    <div className="flex h-[260px] w-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-4 text-center dark:border-slate-800 dark:bg-slate-900/50">
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white border border-slate-200 text-slate-400 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300">
        <Icon className="h-5 w-5" />
      </div>
      <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">
        No data available yet
      </p>
      <p className="mt-1 max-w-xs text-xs text-slate-500 dark:text-slate-400">{message}</p>
    </div>
  );
}

function formatMonthKey(dateStr: string): string {
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return 'Other';
  return new Intl.DateTimeFormat('en-US', { month: 'short', year: '2-digit' }).format(parsed);
}

export function ReportsView() {
  const {
    leads,
    followUps,
    customers,
    // quotations, // Quotations temporarily disabled
    counsellors,
    invoices,
    settings,
    theme,
    permissions,
    session,
    getCounsellorName,
  } = useCRM();
  const isClient = useIsClient();
  const [dateRange, setDateRange] = useState<DateRangeKey>('ALL');
  const [perfFromDate, setPerfFromDate] = useState('');
  const [perfToDate, setPerfToDate] = useState('');
  const [perfEmployeeId, setPerfEmployeeId] = useState<string>('ALL');
  const [perfStage, setPerfStage] = useState<string>('ALL');
  const [dailyReportDate, setDailyReportDate] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [generatedAtLabel, setGeneratedAtLabel] = useState<string | null>(null);
  const currency = settings.general.currency;
  const isDark = theme === 'dark';
  const gridStroke = isDark ? '#1e293b' : '#e2e8f0';
  const tickColor = isDark ? '#94a3b8' : '#64748b';
  const tooltipStyle = {
    borderRadius: '8px',
    border: isDark ? '1px solid #334155' : '1px solid #e2e8f0',
    backgroundColor: isDark ? '#0f172a' : '#ffffff',
    color: isDark ? '#f1f5f9' : '#0f172a',
    fontSize: '12px',
  };

  const cutoffDate = useMemo(() => {
    if (dateRange === 'ALL') return '';
    const now = isClient ? new Date() : new Date('2026-12-01');
    const monthsBack = dateRange === '3M' ? 3 : 6;
    const d = new Date(now.getFullYear(), now.getMonth() - monthsBack, 1);
    return d.toISOString().slice(0, 10);
  }, [dateRange, isClient]);

  const filteredLeads = useMemo(
    () => (cutoffDate ? leads.filter((l) => l.createdDate >= cutoffDate) : leads),
    [leads, cutoffDate]
  );

  const filteredCustomers = useMemo(
    () => (cutoffDate ? customers.filter((c) => c.joinedDate >= cutoffDate) : customers),
    [customers, cutoffDate]
  );

  // Quotations temporarily disabled
  // const filteredQuotations = useMemo(
  //   () => (cutoffDate ? quotations.filter((q) => q.createdDate >= cutoffDate) : quotations),
  //   [quotations, cutoffDate]
  // );

  const filteredInvoices = useMemo(
    () => (cutoffDate ? invoices.filter((inv) => inv.invoiceDate >= cutoffDate) : invoices),
    [invoices, cutoffDate]
  );

  const convertedCount = filteredLeads.filter(
    (l) => l.stage === 'Converted' || l.status === 'Converted'
  ).length;
  const lostCount = filteredLeads.filter(
    (l) => l.stage === 'Lost' || l.status === 'Lost'
  ).length;
  const conversionRate =
    filteredLeads.length > 0
      ? Math.round((convertedCount / filteredLeads.length) * 100)
      : 0;

  const totalRevenueFiltered = filteredInvoices.reduce((sum, inv) => sum + inv.amountPaid, 0);

  const monthlyRevenueData = useMemo(() => {
    const map = new Map<string, { month: string; revenue: number }>();
    const sorted = [...filteredInvoices].sort((a, b) => a.invoiceDate.localeCompare(b.invoiceDate));
    for (const inv of sorted) {
      const month = formatMonthKey(inv.invoiceDate);
      const existing = map.get(month) ?? { month, revenue: 0 };
      existing.revenue += inv.amountPaid;
      map.set(month, existing);
    }
    return Array.from(map.values());
  }, [filteredInvoices]);

  // Quotations charts temporarily disabled
  // const quotationsByStatusData = useMemo(() => { ... }, [filteredQuotations]);
  // const quotesByDestinationData = useMemo(() => { ... }, [filteredQuotations]);

  const invoiceStatusData = useMemo(() => {
    const map = new Map<string, number>();
    for (const inv of filteredInvoices) {
      map.set(inv.status, (map.get(inv.status) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([name, value]) => ({
      name,
      value,
      color: STATUS_COLORS[name] ?? '#64748b',
    }));
  }, [filteredInvoices]);

  const leadsByStageData = useMemo(() => {
    const stageColors: Record<string, string> = {
      New: '#2563eb',
      Contacted: '#0ea5e9',
      Interested: '#8b5cf6',
      'Documents Pending': '#f59e0b',
      'Payment Pending': '#4f46e5',
      Converted: '#10b981',
      Lost: '#ef4444',
    };
    return LEAD_STAGES.map((stage) => ({
      name: stage.title,
      value: filteredLeads.filter((l) => l.stage === stage.id).length,
      color: stageColors[stage.id] ?? '#64748b',
    })).filter((d) => d.value > 0);
  }, [filteredLeads]);

  const lostReasonsData = useMemo(() => {
    const map = new Map<string, number>();
    for (const lead of filteredLeads) {
      if (lead.stage === 'Lost' || lead.status === 'Lost') {
        const reason = lead.lostReason ?? 'Unspecified';
        map.set(reason, (map.get(reason) ?? 0) + 1);
      }
    }
    return Array.from(map.entries())
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count);
  }, [filteredLeads]);

  const nowDate = useMemo(
    () => (isClient ? new Date() : new Date('2026-12-01T10:00:00')),
    [isClient]
  );

  const effectiveDailyDate = dailyReportDate || toLocalDateISO(nowDate);
  const effectiveMonth = selectedMonth || toLocalDateISO(nowDate).slice(0, 7);

  const monthlyConversions = useMemo(
    () => computeMonthlyConversions(leads, effectiveMonth),
    [leads, effectiveMonth]
  );

  const performanceRows = useMemo(() => {
    const scopedCounsellorId =
      permissions.canManageAllLeads ? perfEmployeeId : session.counsellorId || 'ALL';
    return computeEmployeePerformance(leads, followUps, counsellors, nowDate, {
      fromDate: perfFromDate || undefined,
      toDate: perfToDate || undefined,
      counsellorId: scopedCounsellorId,
      stage: perfStage,
    });
  }, [
    leads,
    followUps,
    counsellors,
    nowDate,
    perfFromDate,
    perfToDate,
    perfEmployeeId,
    perfStage,
    permissions.canManageAllLeads,
    session.counsellorId,
  ]);

  const dailySalesReport = useMemo(() => {
    const scopedCounsellors =
      permissions.canManageAllLeads || !session.counsellorId
        ? counsellors
        : counsellors.filter((c) => c.id === session.counsellorId);
    return computeDailySalesReport(leads, followUps, scopedCounsellors, effectiveDailyDate, nowDate);
  }, [
    leads,
    followUps,
    counsellors,
    effectiveDailyDate,
    nowDate,
    permissions.canManageAllLeads,
    session.counsellorId,
  ]);

  const noUpdateLeads = useMemo(() => {
    if (!isClient) return [];
    const scopedLeads = permissions.canManageAllLeads
      ? leads
      : leads.filter((l) => l.assignedCounsellorId === session.counsellorId);
    return getLeadsWithoutUpdates(scopedLeads, followUps, getCounsellorName, nowDate, 3);
  }, [
    isClient,
    leads,
    followUps,
    getCounsellorName,
    nowDate,
    permissions.canManageAllLeads,
    session.counsellorId,
  ]);

  const counsellorStats = useMemo(() => {
    const scopedCounsellors =
      permissions.canManageAllLeads || !session.counsellorId
        ? counsellors
        : counsellors.filter((c) => c.id === session.counsellorId);
    return scopedCounsellors.map((c) => {
      const cLeads = filteredLeads.filter((l) => l.assignedCounsellorId === c.id);
      const cCusts = filteredCustomers.filter((cu) => cu.assignedCounsellorId === c.id);
      const conv = cLeads.filter(
        (l) => l.stage === 'Converted' || l.status === 'Converted'
      ).length;
      const rate =
        cLeads.length > 0 ? Math.round((conv / cLeads.length) * 100) : 0;
      return {
        id: c.id,
        name: c.name,
        shortName: c.name.split(' ')[0],
        specialization: c.specialization,
        status: c.status,
        leads: cLeads.length,
        customers: cCusts.length,
        conversionRate: rate,
      };
    });
  }, [
    counsellors,
    filteredLeads,
    filteredCustomers,
    permissions.canManageAllLeads,
    session.counsellorId,
  ]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports & Analytics"
        description="Monitor lead conversion rates, follow-up throughput, employee performance, and invoice collections."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                Month:
              </span>
              <Input
                type="month"
                aria-label="Filter conversions by month"
                value={effectiveMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="h-9 w-[155px] bg-white text-xs dark:bg-slate-900"
              />
            </div>
            <CalendarRange className="h-4 w-4 text-slate-400" />
            <Select
              value={dateRange}
              onValueChange={(val) => setDateRange(val as DateRangeKey)}
            >
              <SelectTrigger className="w-[185px] bg-white dark:bg-slate-900">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Records</SelectItem>
                <SelectItem value="6M">Last 6 Months</SelectItem>
                <SelectItem value="3M">Last 3 Months</SelectItem>
              </SelectContent>
            </Select>
          </div>
        }
      />

      {/* Top KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          title="Total Leads"
          value={filteredLeads.length}
          subtitle={`${convertedCount} converted · ${lostCount} lost`}
          icon={BarChart3}
          tone="blue"
        />
        <StatCard
          title="Monthly Conversions"
          value={monthlyConversions.convertedCount}
          subtitle={`Converted in ${effectiveMonth} (by conversion date)`}
          icon={TrendingUp}
          tone="emerald"
        />
        <StatCard
          title="Lead Conversion Rate"
          value={`${conversionRate}%`}
          subtitle="Converted / total enquiries"
          icon={TrendingUp}
          tone="emerald"
        />
        <StatCard
          title="Total Clients"
          value={filteredCustomers.length}
          subtitle={`${filteredCustomers.filter((c) => c.status === 'Active').length} active clients`}
          icon={Users}
          tone="blue"
        />
        <StatCard
          title="Collected Revenue"
          value={formatCurrency(totalRevenueFiltered, currency)}
          subtitle="Collected in selected range"
          icon={UserCheck}
          tone="emerald"
        />
      </div>

      {/* Charts Grid */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Quotations by Status & Destination Country (temporarily disabled)
        <Card>
          <CardHeader>
            <CardTitle>Quotations by Status</CardTitle>
            ...
          </CardHeader>
        </Card>
        */}

        {/* Monthly Revenue */}
        <Card>
          <CardHeader>
            <CardTitle>Monthly Revenue</CardTitle>
            <CardDescription>Collected consultancy invoice payments across selected period</CardDescription>
          </CardHeader>
          <CardContent>
            {!isClient ? (
              <ChartPlaceholder />
            ) : monthlyRevenueData.length === 0 ? (
              <ReportChartEmpty
                icon={DollarSign}
                message="Create invoices and log payments to visualize monthly revenue."
              />
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={monthlyRevenueData}
                    margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="month"
                      tick={{ fontSize: 12, fill: tickColor }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 12, fill: tickColor }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `$${Math.round(v / 1000)}k`}
                    />
                    <Tooltip
                      formatter={(val) => formatCurrency(Number(val ?? 0), currency)}
                      contentStyle={tooltipStyle}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="revenue" name="Revenue" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Invoice Status Distribution */}
        <Card>
          <CardHeader>
            <CardTitle>Invoice Status Distribution</CardTitle>
            <CardDescription>Breakdown of invoices across Paid, Partially Paid, Pending, and Overdue</CardDescription>
          </CardHeader>
          <CardContent>
            {!isClient ? (
              <ChartPlaceholder />
            ) : invoiceStatusData.length === 0 ? (
              <ReportChartEmpty
                icon={PieChartIcon}
                message="Create invoices to view billing status distribution."
              />
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={invoiceStatusData}
                      cx="50%"
                      cy="48%"
                      innerRadius={56}
                      outerRadius={88}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {invoiceStatusData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Lead Pipeline & Lost Reason Analysis */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Lead Pipeline Stages</CardTitle>
            <CardDescription>Distribution across all 7 follow-up pipeline stages</CardDescription>
          </CardHeader>
          <CardContent>
            {!isClient ? (
              <ChartPlaceholder />
            ) : leadsByStageData.length === 0 ? (
              <ReportChartEmpty
                icon={PieChartIcon}
                message="Add leads to view pipeline stage distribution."
              />
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={leadsByStageData}
                      cx="50%"
                      cy="48%"
                      innerRadius={56}
                      outerRadius={88}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {leadsByStageData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Lost Leads by Reason</CardTitle>
            <CardDescription>Breakdown of recorded reasons for lost leads</CardDescription>
          </CardHeader>
          <CardContent>
            {!isClient ? (
              <ChartPlaceholder />
            ) : lostReasonsData.length === 0 ? (
              <ReportChartEmpty
                icon={BarChart3}
                message="No lost leads recorded in the selected period."
              />
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={lostReasonsData}
                    margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="reason"
                      tick={{ fontSize: 11, fill: tickColor }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 12, fill: tickColor }}
                      axisLine={false}
                      tickLine={false}
                      allowDecimals={false}
                    />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar
                      dataKey="count"
                      name="Rejected Leads"
                      fill="#ef4444"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Employee Follow-up & Conversion Performance Table */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <CardTitle>
                {permissions.canManageAllLeads
                  ? 'Employee Follow-up & Conversion Performance'
                  : 'My Follow-up & Conversion Performance'}
              </CardTitle>
              <CardDescription>
                Conversion % = Converted Leads / Total Assigned Leads x 100. Filter by date range, employee, and lead stage.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="date"
                aria-label="From date"
                value={perfFromDate}
                onChange={(e) => setPerfFromDate(e.target.value)}
                className="h-8 w-[140px] text-xs"
              />
              <Input
                type="date"
                aria-label="To date"
                value={perfToDate}
                onChange={(e) => setPerfToDate(e.target.value)}
                className="h-8 w-[140px] text-xs"
              />
              {permissions.canManageAllLeads && (
                <Select value={perfEmployeeId} onValueChange={setPerfEmployeeId}>
                  <SelectTrigger className="h-8 w-[160px] text-xs">
                    <SelectValue placeholder="All Employees" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Employees</SelectItem>
                    {counsellors.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Select value={perfStage} onValueChange={setPerfStage}>
                <SelectTrigger className="h-8 w-[155px] text-xs">
                  <SelectValue placeholder="All Stages" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Stages</SelectItem>
                  {LEAD_STAGES.map((stage) => (
                    <SelectItem key={stage.id} value={stage.id}>
                      {stage.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {(perfFromDate || perfToDate || perfEmployeeId !== 'ALL' || perfStage !== 'ALL') && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => {
                    setPerfFromDate('');
                    setPerfToDate('');
                    setPerfEmployeeId('ALL');
                    setPerfStage('ALL');
                  }}
                >
                  Reset
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {!isClient ? (
            <ChartPlaceholder />
          ) : performanceRows.length === 0 ? (
            <ReportChartEmpty
              icon={Users}
              message="No employee performance rows match the selected filters."
            />
          ) : (
            <>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={performanceRows}
                    margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="employeeName"
                      tick={{ fontSize: 12, fill: tickColor }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 12, fill: tickColor }}
                      axisLine={false}
                      tickLine={false}
                      allowDecimals={false}
                    />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar
                      dataKey="completedFollowUps"
                      name="Completed Follow-ups"
                      fill="#10b981"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="missedFollowUps"
                      name="Missed Follow-ups"
                      fill="#ef4444"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="convertedLeads"
                      name="Converted Leads"
                      fill="#2563eb"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead className="text-right">Assigned</TableHead>
                      <TableHead className="text-right">New</TableHead>
                      <TableHead className="text-right">Today</TableHead>
                      <TableHead className="text-right">Completed</TableHead>
                      <TableHead className="text-right">Missed</TableHead>
                      <TableHead className="text-right">Overdue</TableHead>
                      <TableHead className="text-right">Converted</TableHead>
                      <TableHead className="text-right">Lost</TableHead>
                      <TableHead className="text-right">Conversion %</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {performanceRows.map((row) => (
                      <TableRow key={row.counsellorId}>
                        <TableCell className="font-medium text-slate-900 dark:text-slate-100">
                          {row.employeeName}
                        </TableCell>
                        <TableCell className="text-right">{row.totalAssignedLeads}</TableCell>
                        <TableCell className="text-right">{row.newLeads}</TableCell>
                        <TableCell className="text-right text-amber-600 dark:text-amber-400">
                          {row.todaysFollowUps}
                        </TableCell>
                        <TableCell className="text-right text-emerald-600 dark:text-emerald-400">
                          {row.completedFollowUps}
                        </TableCell>
                        <TableCell className="text-right font-medium text-red-600 dark:text-red-400">
                          {row.missedFollowUps}
                        </TableCell>
                        <TableCell className="text-right font-medium text-red-600 dark:text-red-400">
                          {row.overdueLeads}
                        </TableCell>
                        <TableCell className="text-right text-emerald-700 dark:text-emerald-300">
                          {row.convertedLeads}
                        </TableCell>
                        <TableCell className="text-right text-slate-500">{row.lostLeads}</TableCell>
                        <TableCell className="text-right font-semibold text-blue-600 dark:text-blue-400">
                          {row.conversionPercentage}%
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Daily Sales Report Preview */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                {permissions.canManageAllLeads
                  ? 'Daily Sales Report & Admin Summary'
                  : 'My Daily Sales Report'}
              </CardTitle>
              <CardDescription>
                On-demand daily breakdown for {effectiveDailyDate}. Automatic evening scheduling and email/WhatsApp dispatch remain future backend integrations.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="date"
                aria-label="Daily report date"
                value={effectiveDailyDate}
                onChange={(e) => setDailyReportDate(e.target.value)}
                className="h-8 w-[150px] text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setGeneratedAtLabel(
                    new Intl.DateTimeFormat('en-US', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    }).format(new Date())
                  )
                }
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                Generate Preview
              </Button>
            </div>
          </div>
          {generatedAtLabel && (
            <p className="text-xs text-emerald-600 dark:text-emerald-400">
              Preview generated at {generatedAtLabel} for {effectiveDailyDate}.
            </p>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-[11px] font-medium uppercase text-slate-500">New Added</p>
              <p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
                {dailySalesReport.summary.newLeadsAdded}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-[11px] font-medium uppercase text-slate-500">Calls / WhatsApp</p>
              <p className="mt-1 text-xl font-bold text-blue-600 dark:text-blue-400">
                {dailySalesReport.summary.callsMade} / {dailySalesReport.summary.whatsappFollowUps}
              </p>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/30">
              <p className="text-[11px] font-medium uppercase text-emerald-700 dark:text-emerald-400">
                Completed
              </p>
              <p className="mt-1 text-xl font-bold text-emerald-700 dark:text-emerald-300">
                {dailySalesReport.summary.followUpsCompleted}
              </p>
            </div>
            <div className="rounded-lg border border-red-200 bg-red-50/70 p-3 dark:border-red-900/50 dark:bg-red-950/30">
              <p className="text-[11px] font-medium uppercase text-red-700 dark:text-red-400">
                Missed
              </p>
              <p className="mt-1 text-xl font-bold text-red-700 dark:text-red-300">
                {dailySalesReport.summary.missedFollowUps}
              </p>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900/50 dark:bg-amber-950/30">
              <p className="text-[11px] font-medium uppercase text-amber-700 dark:text-amber-400">
                Pending / Conv / Lost
              </p>
              <p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
                {dailySalesReport.summary.pendingFollowUps} / {dailySalesReport.summary.leadsConverted} / {dailySalesReport.summary.leadsLost}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead className="text-right">Assigned</TableHead>
                  <TableHead className="text-right">New Added</TableHead>
                  <TableHead className="text-right">Calls</TableHead>
                  <TableHead className="text-right">WhatsApp</TableHead>
                  <TableHead className="text-right">Completed</TableHead>
                  <TableHead className="text-right">Missed</TableHead>
                  <TableHead className="text-right">Converted</TableHead>
                  <TableHead className="text-right">Lost</TableHead>
                  <TableHead className="text-right">Pending</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dailySalesReport.rows.map((row) => (
                  <TableRow key={row.counsellorId}>
                    <TableCell className="font-medium text-slate-900 dark:text-slate-100">
                      {row.employeeName}
                    </TableCell>
                    <TableCell className="text-right">{row.totalLeadsAssigned}</TableCell>
                    <TableCell className="text-right">{row.newLeadsAdded}</TableCell>
                    <TableCell className="text-right">{row.callsMade}</TableCell>
                    <TableCell className="text-right">{row.whatsappFollowUps}</TableCell>
                    <TableCell className="text-right text-emerald-600 dark:text-emerald-400">
                      {row.followUpsCompleted}
                    </TableCell>
                    <TableCell className="text-right font-medium text-red-600 dark:text-red-400">
                      {row.missedFollowUps}
                    </TableCell>
                    <TableCell className="text-right">{row.leadsConverted}</TableCell>
                    <TableCell className="text-right">{row.leadsLost}</TableCell>
                    <TableCell className="text-right text-amber-600 dark:text-amber-400">
                      {row.pendingFollowUps}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Leads Without Updates (3+ Days) */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                Leads Without Updates (3+ Days)
              </CardTitle>
              <CardDescription>
                Active leads with no completed follow-up or update for 3 or more days, sorted longest inactive first.
              </CardDescription>
            </div>
            <Link href="/leads?focus=no-update">
              <Button size="sm" variant="outline">
                <Clock className="mr-1.5 h-3.5 w-3.5" />
                Open in Leads
              </Button>
            </Link>
          </div>
        </CardHeader>
        <CardContent>
          {noUpdateLeads.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
              All active leads have been updated within the last 3 days.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Lead Name</TableHead>
                    <TableHead>Phone Number</TableHead>
                    <TableHead>Assigned Employee</TableHead>
                    <TableHead>Last Updated</TableHead>
                    <TableHead>Days Inactive</TableHead>
                    <TableHead>Current Stage</TableHead>
                    <TableHead>Next Follow-up</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {noUpdateLeads.map((item) => (
                    <TableRow key={item.lead.id}>
                      <TableCell className="font-medium text-slate-900 dark:text-slate-100">
                        {item.lead.fullName}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600 dark:text-slate-300">
                        {item.lead.phone}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600 dark:text-slate-300">
                        {item.employeeName}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600 dark:text-slate-300">
                        {item.lastUpdatedDate}
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700 dark:bg-red-950/60 dark:text-red-300">
                          {item.daysSinceLastUpdate} days
                        </span>
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={item.lead.stage} />
                      </TableCell>
                      <TableCell className="text-xs text-slate-600 dark:text-slate-300">
                        {item.lead.nextFollowUpAt
                          ? `${item.lead.nextFollowUpAt}${item.lead.nextFollowUpTime ? ` ${item.lead.nextFollowUpTime}` : ''}`
                          : 'Unscheduled'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Client & Specialization Summary */}
      <Card>
        <CardHeader>
          <CardTitle>Client Throughput & Conversion Summary</CardTitle>
          <CardDescription>
            Assigned leads, registered clients, and conversion rate across the selected period
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {!isClient ? (
            <ChartPlaceholder />
          ) : counsellorStats.length === 0 ? (
            <ReportChartEmpty
              icon={Users}
              message="No employees added yet. Add employees to view employee performance metrics."
            />
          ) : (
            <>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={counsellorStats}
                    margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="shortName"
                      tick={{ fontSize: 12, fill: tickColor }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 12, fill: tickColor }}
                      axisLine={false}
                      tickLine={false}
                      allowDecimals={false}
                    />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="leads" name="Leads" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="customers" name="Clients" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Employee</TableHead>
                    <TableHead>Specialization</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Leads</TableHead>
                    <TableHead>Clients</TableHead>
                    <TableHead className="text-right">Conversion Rate</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {counsellorStats.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-medium text-slate-900 dark:text-slate-100">
                        {row.name}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600 dark:text-slate-400">
                        {row.specialization}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={row.status} />
                      </TableCell>
                      <TableCell>{row.leads}</TableCell>
                      <TableCell>{row.customers}</TableCell>
                      <TableCell className="text-right font-semibold text-blue-600 dark:text-blue-400">
                        {row.conversionRate}%
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </>
          )}
        </CardContent>
      </Card>

      {/* Pending Documents, Expiry Reminders & Download History */}
      <DocumentMonitoringSections />
    </div>
  );
}
