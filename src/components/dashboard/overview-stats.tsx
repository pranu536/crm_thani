'use client';

import React from 'react';
import {
  CalendarClock,
  DollarSign,
  FileSpreadsheet,
  Receipt,
  UserPlus,
  Users,
} from 'lucide-react';
import { useCRM } from '@/context/crm-context';
import { StatCard } from '@/components/shared/stat-card';
import { formatCurrency } from '@/lib/utils';

export function OverviewStats() {
  const { leads, customers, quotations, invoices, appointments, settings } = useCRM();

  const followUpCount = leads.filter(
    (l) => l.stage === 'Follow-up' || l.status === 'Contacted'
  ).length;
  const negotiationCount = leads.filter(
    (l) => l.stage === 'Negotiation' || l.status === 'Qualified'
  ).length;
  const wonCount = leads.filter(
    (l) => l.stage === 'Won' || l.status === 'Converted'
  ).length;
  const activeCustomers = customers.filter((c) => c.status === 'Active').length;
  const openQuotations = quotations.filter(
    (q) => q.status === 'Draft' || q.status === 'Sent'
  ).length;
  const acceptedQuotations = quotations.filter((q) => q.status === 'Accepted').length;
  const pendingInvoices = invoices.filter(
    (inv) => inv.status === 'Pending' || inv.status === 'Partially Paid' || inv.status === 'Overdue'
  ).length;
  const upcomingAppts = appointments.filter(
    (a) => a.status === 'Scheduled' || a.status === 'Rescheduled'
  ).length;
  const totalRevenue = invoices.reduce((sum, inv) => sum + inv.amountPaid, 0);

  return (
    <section aria-label="Key Performance Metrics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      <StatCard
        title="Total Leads"
        value={leads.length}
        subtitle={`${followUpCount} follow-ups · ${negotiationCount} negotiating · ${wonCount} confirmed`}
        icon={UserPlus}
        tone="blue"
        href="/leads"
      />
      <StatCard
        title="Total Clients"
        value={customers.length}
        subtitle={`${activeCustomers} active engagements`}
        icon={Users}
        tone="emerald"
        href="/clients"
      />
      <StatCard
        title="Open Quotations"
        value={openQuotations}
        subtitle={`${acceptedQuotations} accepted quotes`}
        icon={FileSpreadsheet}
        tone="blue"
        href="/quotations"
      />
      <StatCard
        title="Pending Invoices"
        value={pendingInvoices}
        subtitle={`${invoices.length} total invoices issued`}
        icon={Receipt}
        tone="amber"
        href="/invoices"
      />
      <StatCard
        title="Upcoming Appointments"
        value={upcomingAppts}
        subtitle="Scheduled consultations"
        icon={CalendarClock}
        tone="slate"
        href="/appointments"
      />
      <StatCard
        title="Total Revenue"
        value={formatCurrency(totalRevenue, settings.general.currency)}
        subtitle="Collected across invoices"
        icon={DollarSign}
        tone="emerald"
        href="/invoices"
      />
    </section>
  );
}
