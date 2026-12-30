'use client';

import React from 'react';
import {
  CalendarClock,
  DollarSign,
  // FileSpreadsheet, // Quotations temporarily disabled
  Receipt,
  UserPlus,
  Users,
} from 'lucide-react';
import { useCRM } from '@/context/crm-context';
import { useIsClient } from '@/lib/hooks';
import {
  computeNewLeadsTodayCount,
  computePortfolioSummaryCounts,
} from '@/lib/followup-analytics';
import { StatCard } from '@/components/shared/stat-card';
import { formatCurrency } from '@/lib/utils';

export function OverviewStats() {
  const { leads, customers, counsellors, permissions, /* quotations, */ invoices, appointments, settings } = useCRM();
  const isClient = useIsClient();
  const portfolioCounts = computePortfolioSummaryCounts(leads, customers, counsellors);

  const newLeadsToday = isClient ? computeNewLeadsTodayCount(leads, new Date()) : 0;
  const contactedCount = leads.filter(
    (l) => l.stage === 'Contacted' || l.stage === 'Interested'
  ).length;
  const pendingDocsPayCount = leads.filter(
    (l) => l.stage === 'Documents Pending' || l.stage === 'Payment Pending'
  ).length;
  const convertedCount = leads.filter(
    (l) => l.stage === 'Converted' || l.status === 'Converted'
  ).length;
  // Quotations temporarily disabled
  // const openQuotations = quotations.filter(
  //   (q) => q.status === 'Draft' || q.status === 'Sent'
  // ).length;
  // const acceptedQuotations = quotations.filter((q) => q.status === 'Accepted').length;
  const pendingInvoices = invoices.filter(
    (inv) => inv.status === 'Pending' || inv.status === 'Partially Paid' || inv.status === 'Overdue'
  ).length;
  const upcomingAppts = appointments.filter(
    (a) => a.status === 'Scheduled' || a.status === 'Rescheduled'
  ).length;
  const totalRevenue = invoices.reduce((sum, inv) => sum + inv.amountPaid, 0);

  return (
    <section aria-label="Key Performance Metrics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {permissions.canView('leads') && (
        <StatCard
          title="Total Leads"
          value={leads.length}
          subtitle={`${newLeadsToday} new today · ${contactedCount} active · ${pendingDocsPayCount} docs/pay · ${convertedCount} converted`}
          icon={UserPlus}
          tone="blue"
          href="/leads"
        />
      )}
      {permissions.canView('clients') && (
        <StatCard
          title="Total Clients"
          value={portfolioCounts.totalClients}
          subtitle={`${portfolioCounts.activeClients} active · ${portfolioCounts.managedClients} assigned · ${portfolioCounts.unassignedClients} unassigned`}
          icon={Users}
          tone="emerald"
          href="/clients"
        />
      )}
      {/* Temporarily disabled Open Quotations card
      <StatCard
        title="Open Quotations"
        value={openQuotations}
        subtitle={`${acceptedQuotations} accepted quotes`}
        icon={FileSpreadsheet}
        tone="blue"
        href="/quotations"
      />
      */}
      {permissions.canView('invoices') && (
        <StatCard
          title="Pending Invoices"
          value={pendingInvoices}
          subtitle={`${invoices.length} total invoices issued`}
          icon={Receipt}
          tone="amber"
          href="/invoices"
        />
      )}
      {permissions.canView('appointments') && (
        <StatCard
          title="Upcoming Appointments"
          value={upcomingAppts}
          subtitle="Scheduled consultations"
          icon={CalendarClock}
          tone="slate"
          href="/appointments"
        />
      )}
      {permissions.canView('invoices') && (
        <StatCard
          title="Total Revenue"
          value={formatCurrency(totalRevenue, settings.general.currency)}
          subtitle="Collected across invoices"
          icon={DollarSign}
          tone="emerald"
          href="/invoices"
        />
      )}
    </section>
  );
}
