'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  BellRing,
  CalendarDays,
  CheckCircle2,
  // FileSpreadsheet, // Quotations temporarily disabled
  Globe,
  Mail,
  Pencil,
  Phone,
  Plus,
  Receipt,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type { Customer, FollowUpType } from '@/types';
import { LEAD_FOLLOW_UP_TYPES } from '@/lib/constants';
import { cn, formatCurrency, formatDate } from '@/lib/utils';
import { formatPhoneForDisplay } from '@/lib/phone';
import { useCRM } from '@/context/crm-context';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ServiceDetailsSummary } from '@/components/shared/service-specific-fields';
import { StatusBadge } from '@/components/shared/status-badge';
import { EntityDocumentsTab } from '@/components/documents/entity-documents-tab';

interface CustomerProfileDialogProps {
  customer: Customer | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (customer: Customer) => void;
}

export function CustomerProfileDialog({
  customer,
  open,
  onOpenChange,
  onEdit,
}: CustomerProfileDialogProps) {
  const {
    leads,
    counsellors,
    // quotations, // Quotations temporarily disabled
    invoices,
    appointments,
    activities,
    followUps,
    documents,
    settings,
    permissions,
    currentCounsellor,
    getCounsellorName,
    updateCustomer,
    addFollowUp,
    completeFollowUp,
    deleteFollowUp,
  } = useCRM();

  const [showFollowUpForm, setShowFollowUpForm] = useState(false);
  const [fuDate, setFuDate] = useState('');
  const [fuTime, setFuTime] = useState('10:00');
  const [fuType, setFuType] = useState<FollowUpType>('Phone Call');
  const [fuCounsellorId, setFuCounsellorId] = useState('');
  const [fuNotes, setFuNotes] = useState('');

  if (!customer) return null;

  const openNewFollowUpForm = () => {
    setFuDate(new Date().toISOString().slice(0, 10));
    setFuTime('10:00');
    setFuType('Phone Call');
    setFuCounsellorId(customer.assignedCounsellorId || '');
    setFuNotes('');
    setShowFollowUpForm(true);
  };

  const currency = settings.general.currency;
  const sourceLead = customer.sourceLeadId
    ? leads.find((l) => l.id === customer.sourceLeadId)
    : undefined;

  // Quotations temporarily disabled
  // const customerQuotations = quotations.filter(
  //   (q) =>
  //     (q.subjectType === 'Customer' && q.subjectId === customer.id) ||
  //     (customer.sourceLeadId && q.subjectType === 'Lead' && q.subjectId === customer.sourceLeadId)
  // );
  const customerInvoices = invoices.filter((inv) => inv.customerId === customer.id);
  const customerAppointments = appointments.filter((a) => a.customerId === customer.id);
  const customerFollowUps = followUps.filter(
    (f) =>
      (f.subjectType === 'Customer' && f.subjectId === customer.id) ||
      (customer.sourceLeadId && (f.leadId === customer.sourceLeadId || f.subjectId === customer.sourceLeadId))
  );
  const customerActivities = activities.filter(
    (act) =>
      act.entityId === customer.id ||
      // customerQuotations.some((q) => q.id === act.entityId) ||
      customerInvoices.some((inv) => inv.id === act.entityId) ||
      customerAppointments.some((ap) => ap.id === act.entityId)
  );

  const totalPaid = customerInvoices.reduce((s, inv) => s + inv.amountPaid, 0);
  const totalInvoiced = customerInvoices.reduce((s, inv) => s + inv.totalAmount, 0);
  const openFollowUpCount = customerFollowUps.filter((f) => f.status !== 'Completed').length;
  const customerDocCount = documents.filter(
    (d) => !d.isArchivedVersion && d.entityType === 'customer' && d.entityId === customer.id
  ).length;

  const enabledSteps = settings.immigrationJourney.filter((s) => s.enabled);
  const currentStepTitle = customer.journeyStep ?? enabledSteps[0]?.title ?? '';
  const currentStepIndex = Math.max(
    0,
    enabledSteps.findIndex((s) => s.title === currentStepTitle)
  );

  const activeCounsellors = counsellors.filter((c) => c.status === 'Active');

  const handleAddFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fuDate || !fuNotes.trim()) return;
    await addFollowUp({
      subjectType: 'Customer',
      subjectId: customer.id,
      subjectName: customer.fullName,
      assignedCounsellorId: fuCounsellorId,
      assignedCounsellorName: getCounsellorName(fuCounsellorId),
      followUpDate: fuDate,
      followUpTime: fuTime || undefined,
      type: fuType,
      notes: fuNotes.trim(),
      status: 'Pending',
    });
    setShowFollowUpForm(false);
    setFuNotes('');
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) setShowFollowUpForm(false);
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        preventOutsideClose
        className="sm:max-w-[920px] max-h-[90vh] overflow-y-auto overflow-x-hidden"
      >
        <DialogHeader className="pr-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <DialogTitle className="text-xl">{customer.fullName}</DialogTitle>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {customer.customerCode}
                </span>
              </div>
              <DialogDescription className="mt-1">
                {customer.serviceCategory ? `${customer.serviceCategory} · ` : ''}
                {customer.interestedDestination} · {customer.visaCategory} · Assigned to{' '}
                {getCounsellorName(customer.assignedCounsellorId)}
                {customer.sourceLeadId
                  ? ` · Converted from Lead${sourceLead?.source ? ` (${sourceLead.source})` : ''}`
                  : ''}
              </DialogDescription>
            </div>
            <StatusBadge status={customer.status} />
          </div>
        </DialogHeader>

        <Tabs defaultValue="overview" className="w-full min-w-0">
          <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="personal">Client Details</TabsTrigger>
            <TabsTrigger value="documents">Documents ({customerDocCount})</TabsTrigger>
            {/* Quotations temporarily disabled
            <TabsTrigger value="quotations">
              Quotations ({customerQuotations.length})
            </TabsTrigger>
            */}
            <TabsTrigger value="invoices">Invoices ({customerInvoices.length})</TabsTrigger>
            <TabsTrigger value="followups">Follow-ups ({customerFollowUps.length})</TabsTrigger>
            <TabsTrigger value="appointments">
              Appointments ({customerAppointments.length})
            </TabsTrigger>
            <TabsTrigger value="history">Activity History</TabsTrigger>
          </TabsList>

          {/* 1. Overview */}
          <TabsContent value="overview" className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {/* Quotations temporarily disabled
              <Card>
                <CardContent className="p-3.5">
                  <p className="text-xs text-slate-500">Quotations</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {customerQuotations.length}
                  </p>
                </CardContent>
              </Card>
              */}
              <Card>
                <CardContent className="p-3.5">
                  <p className="text-xs text-slate-500">Paid / Invoiced</p>
                  <p className="mt-1 text-lg font-bold text-emerald-700">
                    {formatCurrency(totalPaid, currency)}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    of {formatCurrency(totalInvoiced, currency)}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <p className="text-xs text-slate-500">Open Follow-ups</p>
                  <p className="mt-1 text-lg font-bold text-amber-600">{openFollowUpCount}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <p className="text-xs text-slate-500">Appointments</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {customerAppointments.length}
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* 7-Step Immigration Service Journey */}
            {enabledSteps.length > 0 && (
              <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Immigration Service Journey (Click step to update)
                  </h4>
                  <span className="text-xs font-medium text-blue-700 dark:text-blue-400">
                    {currentStepTitle || 'Not set'}
                  </span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {enabledSteps.map((step, idx) => {
                    const isCompleted = idx < currentStepIndex;
                    const isCurrent = step.title === currentStepTitle;
                    return (
                      <button
                        key={step.id}
                        type="button"
                        onClick={() => updateCustomer(customer.id, { journeyStep: step.title })}
                        className={cn(
                          'rounded-lg border p-2.5 text-left transition-colors cursor-pointer',
                          isCurrent
                            ? 'border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/60'
                            : isCompleted
                              ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-800/70 dark:bg-emerald-950/40'
                              : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:bg-slate-800'
                        )}
                      >
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Step {step.order}
                        </p>
                        <p
                          className={cn(
                            'text-xs font-semibold mt-0.5',
                            isCurrent
                              ? 'text-blue-900 dark:text-blue-200'
                              : isCompleted
                                ? 'text-emerald-800 dark:text-emerald-300'
                                : 'text-slate-700 dark:text-slate-300'
                          )}
                        >
                          {step.title}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-2 dark:border-slate-800 dark:bg-slate-800/50">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Profile Summary & Notes
              </h4>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {customer.notes || 'No case notes recorded for this client.'}
              </p>
            </div>

            <ServiceDetailsSummary
              age={customer.age}
              experienceLevel={customer.experienceLevel}
              highestQualification={customer.highestQualification}
              serviceCategory={customer.serviceCategory}
              serviceSubcategory={customer.serviceSubcategory}
              serviceDetails={customer.serviceDetails}
            />
          </TabsContent>

          {/* 2. Client Details */}
          <TabsContent value="personal" className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 rounded-lg border border-slate-200 p-4 bg-white dark:border-slate-800 dark:bg-slate-900/70">
              <div className="space-y-2.5 text-sm">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Contact &amp; Identity
                </p>
                <p className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                  <Mail className="h-4 w-4 text-slate-400 shrink-0" />
                  <span className="text-slate-500 dark:text-slate-400">Email:</span>{' '}
                  <span className="truncate">{customer.email || '—'}</span>
                </p>
                <p className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                  <Phone className="h-4 w-4 text-slate-400 shrink-0" />
                  <span className="text-slate-500 dark:text-slate-400">Phone:</span>{' '}
                  {formatPhoneForDisplay(customer.phone)}
                </p>
                <p className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                  <CalendarDays className="h-4 w-4 text-slate-400 shrink-0" />
                  <span className="text-slate-500 dark:text-slate-400">Date of Birth:</span>{' '}
                  {customer.dateOfBirth ? formatDate(customer.dateOfBirth) : '—'}
                </p>
                <p className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                  <ShieldCheck className="h-4 w-4 text-slate-400 shrink-0" />
                  <span className="text-slate-500 dark:text-slate-400">Passport:</span>{' '}
                  <span className="font-mono">{customer.passportNumber || '—'}</span>
                </p>
              </div>
              <div className="space-y-2.5 text-sm text-slate-700 dark:text-slate-200">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Destination &amp; Case
                </p>
                <p className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                  <Globe className="h-4 w-4 text-slate-400 shrink-0" />
                  <span className="text-slate-500 dark:text-slate-400">Nationality:</span>{' '}
                  {customer.nationality || '—'}
                </p>
                <p className="text-slate-700 dark:text-slate-200">
                  <span className="text-slate-500 dark:text-slate-400">Current City:</span>{' '}
                  {customer.currentCity || '—'}
                </p>
                <p className="text-slate-700 dark:text-slate-200">
                  <span className="text-slate-500 dark:text-slate-400">Destination &amp; Visa:</span>{' '}
                  {customer.interestedDestination} — {customer.visaCategory}
                </p>
                <p className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                  <UserCheck className="h-4 w-4 text-slate-400 shrink-0" />
                  <span className="text-slate-500 dark:text-slate-400">Assigned Employee:</span>{' '}
                  {getCounsellorName(customer.assignedCounsellorId)}
                </p>
                {sourceLead?.source === 'Referral' && sourceLead.referralName && (
                  <p className="text-slate-700 dark:text-slate-200">
                    <span className="text-slate-500 dark:text-slate-400">Referral Person:</span>{' '}
                    {sourceLead.referralName}
                  </p>
                )}
                {sourceLead?.source === 'Partner Agency' && sourceLead.partnerAgencyName && (
                  <p className="text-slate-700 dark:text-slate-200">
                    <span className="text-slate-500 dark:text-slate-400">Partner Agency:</span>{' '}
                    {sourceLead.partnerAgencyName}
                  </p>
                )}
              </div>
            </div>
            <ServiceDetailsSummary
              age={customer.age}
              experienceLevel={customer.experienceLevel}
              highestQualification={customer.highestQualification}
              serviceCategory={customer.serviceCategory}
              serviceSubcategory={customer.serviceSubcategory}
              serviceDetails={customer.serviceDetails}
            />
          </TabsContent>

          {/* 3. Quotations (temporarily disabled)
          <TabsContent value="quotations" className="space-y-2.5">
            <div className="flex justify-end">
              <Button size="sm" variant="outline" asChild>
                <Link href="/quotations">Manage Quotations</Link>
              </Button>
            </div>
            {customerQuotations.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                No quotations linked to this client yet.
              </p>
            ) : (
              customerQuotations.map((qtn) => (
                <div
                  key={qtn.id}
                  className="flex flex-col gap-2 rounded-lg border border-slate-200 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-2.5">
                    <FileSpreadsheet className="mt-0.5 h-4 w-4 text-blue-600 shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        <span className="whitespace-nowrap font-mono font-semibold">
                          {qtn.quotationNumber}
                        </span>{' '}
                        — {qtn.serviceCategory} ({formatCurrency(qtn.totalAmount, currency)})
                      </p>
                      <p className="text-xs text-slate-500">
                        {qtn.destinationCountry} · {qtn.visaCategory} · Expires {formatDate(qtn.expiryDate)}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={qtn.status} />
                </div>
              ))
            )}
          </TabsContent>
          */}

          {/* 4. Invoices */}
          <TabsContent value="invoices" className="space-y-2.5">
            <div className="flex justify-end">
              <Button size="sm" variant="outline" asChild>
                <Link href="/invoices">Open Invoices</Link>
              </Button>
            </div>
            {customerInvoices.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                No invoices issued for this client yet.
              </p>
            ) : (
              customerInvoices.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3.5"
                >
                  <div className="flex items-start gap-2.5">
                    <Receipt className="mt-0.5 h-4 w-4 text-emerald-600 shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {inv.invoiceNumber} — {formatCurrency(inv.totalAmount, currency)}
                      </p>
                      <p className="text-xs text-slate-500">
                        Paid {formatCurrency(inv.amountPaid, currency)} · Balance{' '}
                        {formatCurrency(inv.balanceDue, currency)} · Due {formatDate(inv.dueDate)}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={inv.status} />
                </div>
              ))
            )}
          </TabsContent>

          {/* 5. Follow-ups (inside Customer Profile) */}
          <TabsContent value="followups" className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-500">
                Schedule reminders and maintain complete follow-up history for this client.
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  showFollowUpForm ? setShowFollowUpForm(false) : openNewFollowUpForm()
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Add Follow-up
              </Button>
            </div>

            {showFollowUpForm && (
              <form
                onSubmit={handleAddFollowUp}
                className="rounded-lg border border-blue-200 bg-blue-50/50 p-3.5 space-y-3 dark:border-blue-900/70 dark:bg-blue-950/30"
              >
                <div className="grid gap-3 sm:grid-cols-4">
                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Date
                    </label>
                    <Input
                      type="date"
                      value={fuDate}
                      onChange={(e) => setFuDate(e.target.value)}
                      required
                      className="mt-1 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Time
                    </label>
                    <Input
                      type="time"
                      value={fuTime}
                      onChange={(e) => setFuTime(e.target.value)}
                      className="mt-1 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Type
                    </label>
                    <select
                      value={fuType}
                      onChange={(e) => setFuType(e.target.value as FollowUpType)}
                      className="mt-1 flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {LEAD_FOLLOW_UP_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Employee
                    </label>
                    {permissions.canReassignRecords ? (
                      <select
                        value={fuCounsellorId}
                        onChange={(e) => setFuCounsellorId(e.target.value)}
                        className="mt-1 flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      >
                        <option value="">Unassigned</option>
                        {activeCounsellors.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="mt-1 flex h-9 items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                        {currentCounsellor?.name ?? 'Assigned Employee'}
                      </div>
                    )}
                  </div>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Follow-up Notes
                  </label>
                  <Input
                    value={fuNotes}
                    onChange={(e) => setFuNotes(e.target.value)}
                    placeholder="What needs to be discussed or checked?"
                    required
                    className="mt-1 bg-white dark:bg-slate-900"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setShowFollowUpForm(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" size="sm">
                    Save Follow-up
                  </Button>
                </div>
              </form>
            )}

            {customerFollowUps.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                No follow-ups recorded for this client yet.
              </p>
            ) : (
              customerFollowUps.map((fu) => (
                <div
                  key={fu.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70"
                >
                  <div className="flex items-start gap-2.5">
                    <BellRing className="mt-0.5 h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {fu.type} · {formatDate(fu.followUpDate)}
                        {fu.followUpTime ? ` at ${fu.followUpTime}` : ''}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">{fu.notes}</p>
                      <p className="text-[11px] text-slate-400">
                        {fu.assignedCounsellorName}
                        {fu.completedAt ? ` · Completed ${formatDate(fu.completedAt)}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <StatusBadge status={fu.status} />
                    {fu.status !== 'Completed' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => completeFollowUp(fu.id)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        Complete
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => deleteFollowUp(fu.id)}
                      aria-label="Delete follow-up"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </TabsContent>

          {/* 6. Appointments */}
          <TabsContent value="appointments" className="space-y-2.5">
            {customerAppointments.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                No appointments scheduled for this client.
              </p>
            ) : (
              customerAppointments.map((apt) => (
                <div
                  key={apt.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 p-3.5"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {apt.type}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {formatDate(apt.date)} at {apt.time} · {apt.locationOrLink}
                    </p>
                  </div>
                  <StatusBadge status={apt.status} />
                </div>
              ))
            )}
          </TabsContent>

          {/* 7. Activity History */}
          <TabsContent value="history" className="space-y-4">
            {customer.assignmentHistory && customer.assignmentHistory.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Assignment History ({customer.assignmentHistory.length})
                </h4>
                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                  {customer.assignmentHistory.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300 border-b border-slate-200/70 last:border-0 pb-1.5 last:pb-0 dark:border-slate-800"
                    >
                      <span>
                        <strong>{entry.previousCounsellorName}</strong> →{' '}
                        <strong>{entry.newCounsellorName}</strong>
                        {entry.note ? ` · ${entry.note}` : ''}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {entry.assignedBy} · {formatDate(entry.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {customerActivities.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                Client joined on {formatDate(customer.joinedDate)}. No further logged events.
              </p>
            ) : (
              <div className="space-y-2.5">
                {customerActivities.map((act) => (
                  <div
                    key={act.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-0.5"
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {act.title}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{act.description}</p>
                    <p className="text-[11px] text-slate-400">
                      {act.actor} · {act.timestamp}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="documents" className="min-w-0">
            <EntityDocumentsTab
              entityType="customer"
              entityId={customer.id}
              entityName={customer.fullName}
              visaCategory={customer.visaCategory}
              serviceCategory={customer.serviceCategory}
            />
          </TabsContent>
        </Tabs>

        <DialogFooter className="pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              onOpenChange(false);
              onEdit(customer);
            }}
          >
            <Pencil className="h-4 w-4" />
            Edit Client
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
