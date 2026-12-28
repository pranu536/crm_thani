'use client';

import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  // Cell, // Quotations chart temporarily disabled
  Legend,
  // Pie,
  // PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Briefcase, DollarSign, /* PieChart as PieChartIcon, */ Users } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useCRM } from '@/context/crm-context';
import { formatCurrency } from '@/lib/utils';
import { useIsClient } from '@/lib/hooks';

// Quotations chart temporarily disabled
// const QUOTATION_STATUS_COLORS: Record<string, string> = {
//   Draft: '#64748b',
//   Sent: '#0258B6',
//   Accepted: '#2E8540',
//   Rejected: '#dc2626',
//   Expired: '#D8A84E',
// };

function ChartSkeleton() {
  return <div className="h-[260px] w-full animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />;
}

function ChartEmptyState({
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
      <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">No chart data yet</p>
      <p className="mt-1 max-w-xs text-xs text-slate-500 dark:text-slate-400">{message}</p>
    </div>
  );
}

function formatMonthKey(dateStr: string): string {
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return 'Other';
  return new Intl.DateTimeFormat('en-US', { month: 'short', year: '2-digit' }).format(parsed);
}

export function OverviewCharts() {
  const { /* quotations, */ counsellors, leads, customers, invoices, settings, theme, permissions } =
    useCRM();
  const mounted = useIsClient();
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

  const leadsOverTimeData = useMemo(() => {
    const map = new Map<string, { month: string; leads: number; converted: number }>();
    const sorted = [...leads].sort((a, b) => a.createdDate.localeCompare(b.createdDate));
    for (const lead of sorted) {
      const month = formatMonthKey(lead.createdDate);
      const existing = map.get(month) ?? { month, leads: 0, converted: 0 };
      existing.leads += 1;
      if (lead.stage === 'Converted' || lead.status === 'Converted') existing.converted += 1;
      map.set(month, existing);
    }
    return Array.from(map.values());
  }, [leads]);

  // Quotations chart temporarily disabled
  // const quotationStatusData = useMemo(() => {
  //   const counts = new Map<string, number>();
  //   for (const qt of quotations) {
  //     counts.set(qt.status, (counts.get(qt.status) ?? 0) + 1);
  //   }
  //   return Array.from(counts.entries()).map(([status, count]) => ({
  //     name: status,
  //     value: count,
  //     color: QUOTATION_STATUS_COLORS[status] ?? '#64748b',
  //   }));
  // }, [quotations]);

  const monthlyRevenueData = useMemo(() => {
    const map = new Map<string, { month: string; revenue: number }>();
    const sorted = [...invoices].sort((a, b) => a.invoiceDate.localeCompare(b.invoiceDate));
    for (const inv of sorted) {
      const month = formatMonthKey(inv.invoiceDate);
      const existing = map.get(month) ?? { month, revenue: 0 };
      existing.revenue += inv.amountPaid;
      map.set(month, existing);
    }
    return Array.from(map.values());
  }, [invoices]);

  const counsellorPerformanceData = useMemo(() => {
    return counsellors.map((c) => {
      const assignedLeads = leads.filter((l) => l.assignedCounsellorId === c.id);
      const assignedCustomers = customers.filter((cust) => cust.assignedCounsellorId === c.id);
      return {
        name: c.name.split(' ')[0],
        Leads: assignedLeads.length,
        Clients: assignedCustomers.length,
      };
    });
  }, [counsellors, leads, customers]);

  const serviceCategorySummaryData = useMemo(() => {
    const map = new Map<string, { service: string; Leads: number; Clients: number }>();
    for (const lead of leads) {
      const key =
        lead.serviceCategory === 'Language Coaching'
          ? 'Coaching and Training'
          : lead.serviceCategory || 'Unspecified';
      const entry = map.get(key) ?? { service: key, Leads: 0, Clients: 0 };
      entry.Leads += 1;
      map.set(key, entry);
    }
    for (const cust of customers) {
      const key =
        cust.serviceCategory === 'Language Coaching'
          ? 'Coaching and Training'
          : cust.serviceCategory || 'Unspecified';
      const entry = map.get(key) ?? { service: key, Leads: 0, Clients: 0 };
      entry.Clients += 1;
      map.set(key, entry);
    }
    return Array.from(map.values()).sort((a, b) => b.Leads + b.Clients - (a.Leads + a.Clients));
  }, [leads, customers]);

  return (
    <section aria-label="Analytics Charts" className="grid gap-5 lg:grid-cols-2">
      {/* 1. Leads Generated Over Time */}
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Leads Generated Over Time</CardTitle>
          <CardDescription>Monthly enquiries vs. qualified conversions</CardDescription>
        </CardHeader>
        <CardContent>
          {!mounted ? (
            <ChartSkeleton />
          ) : leadsOverTimeData.length === 0 ? (
            <ChartEmptyState
              icon={BarChart3}
              message="Add leads manually to visualize lead generation and conversions over time."
            />
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={leadsOverTimeData}
                  margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="leadsFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563eb" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="convertedFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: tickColor }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: tickColor }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Area
                    type="monotone"
                    dataKey="leads"
                    name="New Leads"
                    stroke="#2563eb"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#leadsFill)"
                  />
                  <Area
                    type="monotone"
                    dataKey="converted"
                    name="Converted"
                    stroke="#10b981"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#convertedFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2. Quotation Status Distribution (temporarily disabled)
      <Card>
        <CardHeader>
          <CardTitle>Quotation Status Distribution</CardTitle>
          <CardDescription>Proposal pipeline across Draft, Sent, and Accepted stages</CardDescription>
        </CardHeader>
        <CardContent>
          {!mounted ? (
            <ChartSkeleton />
          ) : quotationStatusData.length === 0 ? (
            <ChartEmptyState
              icon={PieChartIcon}
              message="No quotations created yet. Issue a quotation to view proposal status distribution."
            />
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={quotationStatusData}
                    cx="50%"
                    cy="48%"
                    innerRadius={58}
                    outerRadius={88}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {quotationStatusData.map((entry) => (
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
      */}

      {/* 3. Monthly Revenue */}
      <Card>
        <CardHeader>
          <CardTitle>Monthly Revenue</CardTitle>
          <CardDescription>Collected consultancy invoice payments by month</CardDescription>
        </CardHeader>
        <CardContent>
          {!mounted ? (
            <ChartSkeleton />
          ) : monthlyRevenueData.length === 0 ? (
            <ChartEmptyState
              icon={DollarSign}
              message="No invoices or payments recorded yet. Create an invoice to track revenue."
            />
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={monthlyRevenueData}
                  margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: tickColor }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fontSize: 12, fill: tickColor }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) =>
                      currency === 'INR'
                        ? `₹${Math.round(Number(v) / 1000)}k`
                        : `${Math.round(Number(v) / 1000)}k`
                    }
                  />
                  <Tooltip
                    formatter={(value) => formatCurrency(Number(value ?? 0), currency)}
                    contentStyle={tooltipStyle}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="revenue" name="Revenue" fill="#0258B6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 4. Employee Performance */}
      <Card>
        <CardHeader>
          <CardTitle>
            {permissions.isCounsellor ? 'My Caseload Summary' : 'Employee Performance'}
          </CardTitle>
          <CardDescription>
            {permissions.isCounsellor
              ? 'Leads and active client portfolios assigned to your account'
              : 'Assigned leads and active client portfolios per employee'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!mounted ? (
            <ChartSkeleton />
          ) : counsellorPerformanceData.length === 0 ? (
            <ChartEmptyState
              icon={Users}
              message="No employees added yet. Add employees to monitor caseload performance."
            />
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={counsellorPerformanceData}
                  margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: tickColor }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: tickColor }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="Leads" fill="#0258B6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Clients" fill="#2E8540" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 5. Service Category Summary */}
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Service Category Summary</CardTitle>
          <CardDescription>
            Live distribution of active leads and registered clients across Thani Immigrations service pathways
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!mounted ? (
            <ChartSkeleton />
          ) : serviceCategorySummaryData.length === 0 ? (
            <ChartEmptyState
              icon={Briefcase}
              message="No service category records yet. Add a lead or client to view pathway volume."
            />
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={serviceCategorySummaryData}
                  margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="service" tick={{ fontSize: 11, fill: tickColor }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: tickColor }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="Leads" fill="#0284C7" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Clients" fill="#D8A84E" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
