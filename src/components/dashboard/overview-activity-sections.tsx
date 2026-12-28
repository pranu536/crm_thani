'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BellRing,
  CalendarDays,
  Clock,
  // FileSpreadsheet, // Quotations temporarily disabled
  UserPlus,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/shared/status-badge';
import { useCRM } from '@/context/crm-context';
import { formatDate } from '@/lib/utils';

export function OverviewActivitySections() {
  const { leads, activities, appointments, followUps, /* quotations, settings, */ getCounsellorName } =
    useCRM();

  const recentLeads = leads.slice(0, 5);
  const recentActivities = activities.slice(0, 5);
  const upcomingAppointments = appointments
    .filter((a) => a.status === 'Scheduled' || a.status === 'Rescheduled')
    .slice(0, 4);
  const pendingFollowUps = followUps
    .filter((f) => f.status === 'Pending' || f.status === 'Overdue')
    .slice(0, 4);
  // Quotations temporarily disabled
  // const recentQuotations = quotations.slice(0, 5);
  // const currency = settings.general.currency;

  return (
    <div className="space-y-5">
      {/* Row 1: Recent Leads & Recent Customer Activities */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Recent Leads</CardTitle>
              <CardDescription>Latest incoming enquiries awaiting qualification or assignment</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/leads">
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {recentLeads.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  No leads added yet.
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Start by adding your first lead from the Leads module.
                </p>
                <Button asChild size="sm" variant="outline" className="mt-3">
                  <Link href="/leads">Go to Leads</Link>
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentLeads.map((lead) => (
                  <div
                    key={lead.id}
                    className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                        <UserPlus className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {lead.fullName}
                        </p>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {lead.currentCity ? `${lead.currentCity} → ` : ''}
                          {lead.interestedDestination} · {lead.interestedVisaType}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {getCounsellorName(lead.assignedCounsellorId)}
                      </span>
                      <StatusBadge status={lead.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Client Activities</CardTitle>
            <CardDescription>Latest operational log entries</CardDescription>
          </CardHeader>
          <CardContent>
            {recentActivities.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  No recent activities yet.
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Actions you take across the CRM will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {recentActivities.map((item) => (
                  <div key={item.id} className="flex gap-3">
                    <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-600 dark:bg-blue-400" />
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {item.description}
                      </p>
                      <p className="text-[11px] text-slate-400 dark:text-slate-500">
                        {item.actor} · {item.timestamp}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Upcoming Appointments & Pending Follow-ups */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Upcoming Appointments */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Upcoming Appointments</CardTitle>
              <CardDescription>Scheduled client sessions</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/appointments">
                All <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {upcomingAppointments.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No appointments scheduled yet.
              </p>
            ) : (
              upcomingAppointments.map((apt) => (
                <div
                  key={apt.id}
                  className="rounded-lg border border-slate-100 bg-slate-50/60 p-3 space-y-1.5 dark:border-slate-800 dark:bg-slate-800/50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {apt.customerName}
                    </p>
                    <StatusBadge status={apt.status} />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{apt.type}</p>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
                      {formatDate(apt.date)} · {apt.time}
                    </span>
                    <span>{apt.counsellorName}</span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Pending Follow-ups */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Pending Follow-ups</CardTitle>
              <CardDescription>Calls and reminders requiring action</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/leads">
                View Leads <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {pendingFollowUps.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No follow-ups scheduled yet.
              </p>
            ) : (
              pendingFollowUps.map((fu) => (
                <div
                  key={fu.id}
                  className="rounded-lg border border-slate-100 bg-slate-50/60 p-3 space-y-1.5 dark:border-slate-800 dark:bg-slate-800/50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <BellRing className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {fu.subjectName}
                      </p>
                    </div>
                    <StatusBadge status={fu.status} />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{fu.notes}</p>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-slate-400" />
                      Due {formatDate(fu.followUpDate)} ({fu.type})
                    </span>
                    <span>{fu.assignedCounsellorName}</span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Recent Quotations (temporarily disabled)
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Recent Quotations</CardTitle>
              <CardDescription>Latest consultancy proposals issued</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/quotations">
                All <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {recentQuotations.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No quotations created yet.
              </p>
            ) : (
              recentQuotations.map((qtn) => (
                <div
                  key={qtn.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-800/50"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white border border-slate-200 text-slate-600 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300">
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {qtn.subjectName}
                      </p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {qtn.serviceCategory} · {formatCurrency(qtn.totalAmount, currency)}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-400 dark:text-slate-500">
                        <span className="whitespace-nowrap font-mono text-slate-500 dark:text-slate-400">
                          {qtn.quotationNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="whitespace-nowrap">{formatDate(qtn.createdDate)}</span>
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={qtn.status} />
                </div>
              ))
            )}
          </CardContent>
        </Card>
        */}
      </div>
    </div>
  );
}
