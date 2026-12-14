'use client';

import React, { useMemo, useState } from 'react';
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
  BarChart3,
  CalendarRange,
  DollarSign,
  PieChart as PieChartIcon,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { useCRM } from '@/context/crm-context';
import { useIsClient } from '@/lib/hooks';
import { formatCurrency } from '@/lib/utils';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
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
  const { leads, customers, quotations, counsellors, invoices, settings, theme } = useCRM();
  const isClient = useIsClient();
  const [dateRange, setDateRange] = useState<DateRangeKey>('ALL');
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

  const filteredQuotations = useMemo(
    () => (cutoffDate ? quotations.filter((q) => q.createdDate >= cutoffDate) : quotations),
    [quotations, cutoffDate]
  );

  const filteredInvoices = useMemo(
    () => (cutoffDate ? invoices.filter((inv) => inv.invoiceDate >= cutoffDate) : invoices),
    [invoices, cutoffDate]
  );

  const convertedCount = filteredLeads.filter(
    (l) => l.stage === 'Won' || l.status === 'Converted'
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

  const quotationsByStatusData = useMemo(() => {
    const map = new Map<string, number>();
    for (const qt of filteredQuotations) {
      map.set(qt.status, (map.get(qt.status) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([name, value]) => ({
      name,
      value,
      color: STATUS_COLORS[name] ?? '#64748b',
    }));
  }, [filteredQuotations]);

  const quotesByDestinationData = useMemo(() => {
    const map = new Map<string, number>();
    for (const qt of filteredQuotations) {
      map.set(qt.destinationCountry, (map.get(qt.destinationCountry) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([country, count]) => ({ country, count }))
      .sort((a, b) => b.count - a.count);
  }, [filteredQuotations]);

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
    const stageOrder = ['New', 'Follow-up', 'Negotiation', 'Won', 'Lost'] as const;
    const stageColors: Record<string, string> = {
      New: '#2563eb',
      'Follow-up': '#f59e0b',
      Negotiation: '#4f46e5',
      Won: '#10b981',
      Lost: '#ef4444',
    };
    return stageOrder
      .map((stage) => ({
        name: stage === 'Won' ? 'Confirm' : stage === 'Lost' ? 'Reject' : stage === 'New' ? 'New Leads' : stage === 'Follow-up' ? 'Follow-ups' : stage,
        value: filteredLeads.filter((l) => l.stage === stage).length,
        color: stageColors[stage] ?? '#64748b',
      }))
      .filter((d) => d.value > 0);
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

  const counsellorStats = useMemo(() => {
    return counsellors.map((c) => {
      const cLeads = filteredLeads.filter((l) => l.assignedCounsellorId === c.id);
      const cCusts = filteredCustomers.filter((cu) => cu.assignedCounsellorId === c.id);
      const conv = cLeads.filter(
        (l) => l.stage === 'Won' || l.status === 'Converted'
      ).length;
      const rate =
        cLeads.length + cCusts.length > 0
          ? Math.round(((conv + cCusts.length) / (cLeads.length + cCusts.length)) * 100)
          : 0;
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
  }, [counsellors, filteredLeads, filteredCustomers]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports & Analytics"
        description="Monitor lead conversion rates, quotation volume, employee throughput, and invoice collections."
        actions={
          <div className="flex items-center gap-2">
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
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Leads"
          value={filteredLeads.length}
          subtitle={`${convertedCount} confirmed · ${lostCount} rejected`}
          icon={BarChart3}
          tone="blue"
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
          subtitle={`${filteredQuotations.length} issued quotations`}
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
        {/* Quotations by Status */}
        <Card>
          <CardHeader>
            <CardTitle>Quotations by Status</CardTitle>
            <CardDescription>Distribution of consultancy quotations across lifecycle states</CardDescription>
          </CardHeader>
          <CardContent>
            {!isClient ? (
              <ChartPlaceholder />
            ) : quotationsByStatusData.length === 0 ? (
              <ReportChartEmpty
                icon={PieChartIcon}
                message="Create quotations to view status breakdown."
              />
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={quotationsByStatusData}
                      cx="50%"
                      cy="48%"
                      innerRadius={56}
                      outerRadius={88}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {quotationsByStatusData.map((entry) => (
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

        {/* Quotations by Destination Country */}
        <Card>
          <CardHeader>
            <CardTitle>Quotations by Destination Country</CardTitle>
            <CardDescription>Proposal volume across preferred immigration destinations</CardDescription>
          </CardHeader>
          <CardContent>
            {!isClient ? (
              <ChartPlaceholder />
            ) : quotesByDestinationData.length === 0 ? (
              <ReportChartEmpty
                icon={BarChart3}
                message="Create quotations to see destination country demand."
              />
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={quotesByDestinationData}
                    margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="country"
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
                      name="Quotations"
                      fill="#2563eb"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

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
            <CardDescription>Distribution across New Leads, Follow-ups, Negotiation, Confirm, and Reject</CardDescription>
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
            <CardTitle>Rejected Leads by Reason</CardTitle>
            <CardDescription>Breakdown of recorded reasons for rejected leads</CardDescription>
          </CardHeader>
          <CardContent>
            {!isClient ? (
              <ChartPlaceholder />
            ) : lostReasonsData.length === 0 ? (
              <ReportChartEmpty
                icon={BarChart3}
                message="No rejected leads recorded in the selected period."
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

      {/* Employee Performance Chart + Summary Table */}
      <Card>
        <CardHeader>
          <CardTitle>Employee Performance Breakdown</CardTitle>
          <CardDescription>
            Assigned leads, registered clients, and engagement rate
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
                    <TableHead className="text-right">Engagement Rate</TableHead>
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
    </div>
  );
}
