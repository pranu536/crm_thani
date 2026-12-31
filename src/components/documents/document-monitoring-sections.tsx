'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Download,
  Eye,
  FileWarning,
  History,
  Lock,
} from 'lucide-react';
import type { Customer, DocumentChecklistServiceKey } from '@/types';
import {
  ALL_CHECKLIST_DOCUMENT_TYPES,
  DOCUMENT_SERVICE_KEYS,
  canAccessDocumentEntity,
  computePendingDocumentsReport,
  evaluateDocumentExpiry,
} from '@/lib/document-management';
import { cn, formatDate } from '@/lib/utils';
import { formatPhoneForDisplay } from '@/lib/phone';
import { useCRM } from '@/context/crm-context';
import { useIsClient } from '@/lib/hooks';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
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
import { CustomerProfileDialog } from '@/components/customers/customer-profile-dialog';
import { CustomerFormDialog } from '@/components/customers/customer-form-dialog';

interface DocumentMonitoringSectionsProps {
  compact?: boolean;
}

export function DocumentMonitoringSections({
  compact = false,
}: DocumentMonitoringSectionsProps) {
  const {
    customers,
    leads,
    counsellors,
    documents,
    documentDownloadLogs,
    checklistTemplates,
    permissions,
    session,
    getCounsellorName,
  } = useCRM();

  const isClient = useIsClient();
  const now = useMemo(
    () => (isClient ? new Date() : new Date('2026-12-01T10:00:00')),
    [isClient]
  );

  // Filters for Admin Documents Pending table
  const [empFilter, setEmpFilter] = useState('ALL');
  const [serviceFilter, setServiceFilter] = useState('ALL');
  const [docTypeFilter, setDocTypeFilter] = useState('ALL');
  const [durationFilter, setDurationFilter] = useState<'ALL' | '7' | '14' | '30'>('ALL');
  const [expiryCategoryFilter, setExpiryCategoryFilter] = useState<
    'ALL' | 'Expired' | '7d' | '30d' | '60d' | '90d'
  >('ALL');

  const [viewingCustomer, setViewingCustomer] = useState<Customer | null>(null);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [editCustomerOpen, setEditCustomerOpen] = useState(false);

  const pendingReportRows = useMemo(() => {
    if (!permissions.isAdmin) return [];
    const allRows = computePendingDocumentsReport(
      customers,
      checklistTemplates,
      documents,
      getCounsellorName,
      now
    );

    return allRows.filter((row) => {
      if (empFilter !== 'ALL' && row.assignedCounsellorId !== empFilter) return false;
      if (serviceFilter !== 'ALL' && row.serviceType !== (serviceFilter as DocumentChecklistServiceKey)) {
        return false;
      }
      if (docTypeFilter !== 'ALL') {
        const lower = docTypeFilter.toLowerCase();
        const matchesPending = row.pendingDocuments.some((d) =>
          d.toLowerCase().includes(lower)
        );
        const matchesRejected = row.rejectedDocuments.some((d) =>
          d.name.toLowerCase().includes(lower)
        );
        if (!matchesPending && !matchesRejected) return false;
      }
      if (durationFilter !== 'ALL' && row.daysPending < Number(durationFilter)) {
        return false;
      }
      return true;
    });
  }, [
    permissions.isAdmin,
    customers,
    checklistTemplates,
    documents,
    getCounsellorName,
    now,
    empFilter,
    serviceFilter,
    docTypeFilter,
    durationFilter,
  ]);

  const expiryReminders = useMemo(() => {
    return documents
      .filter((doc) =>
        canAccessDocumentEntity(
          doc.entityType,
          doc.entityId,
          leads,
          customers,
          session,
          permissions
        )
      )
      .map((doc) => evaluateDocumentExpiry(doc, now))
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .filter((item) =>
        expiryCategoryFilter === 'ALL' ? true : item.category === expiryCategoryFilter
      )
      .sort((a, b) => a.daysRemaining - b.daysRemaining);
  }, [documents, leads, customers, session, permissions, now, expiryCategoryFilter]);

  const visibleDownloadLogs = useMemo(() => {
    const sorted = [...documentDownloadLogs].sort((a, b) =>
      b.timestamp.localeCompare(a.timestamp)
    );
    if (permissions.isAdmin) return sorted;
    return sorted.filter(
      (log) =>
        log.downloadedById === session.userId ||
        (session.counsellorId && log.downloadedById === session.counsellorId) ||
        log.downloadedBy === session.name
    );
  }, [documentDownloadLogs, permissions.isAdmin, session]);

  return (
    <div className="space-y-5">
      {/* 1. Admin Only: Documents Pending */}
      {permissions.isAdmin && (
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-rose-700 dark:text-rose-400">
                  <FileWarning className="h-4 w-4" />
                  Documents Pending ({pendingReportRows.length})
                </CardTitle>
                <CardDescription>
                  Clients with missing or rejected required documents (optional checklist items excluded), sorted by longest pending duration.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select value={empFilter} onValueChange={setEmpFilter}>
                  <SelectTrigger className="h-8 w-[150px] text-xs">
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

                <Select value={serviceFilter} onValueChange={setServiceFilter}>
                  <SelectTrigger className="h-8 w-[170px] text-xs">
                    <SelectValue placeholder="All Services" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Service Types</SelectItem>
                    {DOCUMENT_SERVICE_KEYS.map((key) => (
                      <SelectItem key={key} value={key}>
                        {key}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={docTypeFilter} onValueChange={setDocTypeFilter}>
                  <SelectTrigger className="h-8 w-[160px] text-xs">
                    <SelectValue placeholder="All Doc Types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Document Types</SelectItem>
                    {ALL_CHECKLIST_DOCUMENT_TYPES.map((dt) => (
                      <SelectItem key={dt} value={dt}>
                        {dt}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={durationFilter}
                  onValueChange={(val) =>
                    setDurationFilter(val as 'ALL' | '7' | '14' | '30')
                  }
                >
                  <SelectTrigger className="h-8 w-[140px] text-xs">
                    <SelectValue placeholder="Duration" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Any Duration</SelectItem>
                    <SelectItem value="7">7+ Days Pending</SelectItem>
                    <SelectItem value="14">14+ Days Pending</SelectItem>
                    <SelectItem value="30">30+ Days Pending</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {pendingReportRows.length === 0 ? (
              <p className="py-5 text-center text-xs text-slate-500">
                No clients match the pending document filters.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Client Name</TableHead>
                      <TableHead className="whitespace-nowrap">Phone Number</TableHead>
                      <TableHead className="whitespace-nowrap">Service Type</TableHead>
                      <TableHead>Pending Documents</TableHead>
                      <TableHead>Rejected Documents</TableHead>
                      <TableHead className="whitespace-nowrap">Days Pending</TableHead>
                      <TableHead className="whitespace-nowrap">Assigned Employee</TableHead>
                      <TableHead className="whitespace-nowrap">Completion %</TableHead>
                      <TableHead className="whitespace-nowrap">Last Update</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(compact ? pendingReportRows.slice(0, 6) : pendingReportRows).map((row) => {
                      const isLongPending = row.daysPending >= 14;
                      return (
                        <TableRow
                          key={row.clientId}
                          className={cn(
                            isLongPending &&
                              'bg-rose-50/70 hover:bg-rose-100/70 dark:bg-rose-950/25 dark:hover:bg-rose-950/40'
                          )}
                        >
                          <TableCell className="font-semibold text-xs text-slate-900 dark:text-slate-100">
                            {row.clientName}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs">
                            {formatPhoneForDisplay(row.phone)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs">
                            {row.serviceType}
                          </TableCell>
                          <TableCell className="min-w-[160px] text-xs">
                            {row.pendingDocuments.length === 0 ? (
                              <span className="text-slate-400">None</span>
                            ) : (
                              <div className="space-y-0.5">
                                <span className="font-semibold text-rose-700 dark:text-rose-300">
                                  {row.pendingDocuments.length} pending:
                                </span>
                                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                                  {row.pendingDocuments.join(', ')}
                                </p>
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="min-w-[150px] text-xs">
                            {row.rejectedDocuments.length === 0 ? (
                              <span className="text-slate-400">None</span>
                            ) : (
                              <div className="space-y-0.5">
                                <span className="font-semibold text-rose-700 dark:text-rose-300">
                                  {row.rejectedDocuments.length} rejected:
                                </span>
                                <p className="text-[11px] text-rose-600 dark:text-rose-300">
                                  {row.rejectedDocuments.map((r) => r.name).join(', ')}
                                </p>
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <span
                              className={cn(
                                'inline-flex rounded-full px-2 py-0.5 text-xs font-semibold',
                                isLongPending
                                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-200'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200'
                              )}
                            >
                              {row.daysPending} day{row.daysPending === 1 ? '' : 's'}
                            </span>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs">
                            {row.assignedEmployee}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs font-semibold text-blue-600 dark:text-blue-400">
                            {row.completionPercentage}%
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">
                            {row.lastDocumentUpdate === '—'
                              ? '—'
                              : formatDate(row.lastDocumentUpdate)}
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs"
                              onClick={() => setViewingCustomer(row.customer)}
                            >
                              <Eye className="mr-1 h-3.5 w-3.5" />
                              View Client
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 2. Document Expiry Reminders + 3. Download History */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Document Expiry Reminders */}
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-orange-700 dark:text-orange-400">
                  <CalendarClock className="h-4 w-4" />
                  Document Expiry Reminders ({expiryReminders.length})
                </CardTitle>
                <CardDescription>
                  {permissions.isAdmin
                    ? 'All client and lead documents expiring within 90 days or expired.'
                    : 'Assigned client and lead documents expiring within 90 days or expired.'}
                </CardDescription>
              </div>
              <Select
                value={expiryCategoryFilter}
                onValueChange={(val) =>
                  setExpiryCategoryFilter(
                    val as 'ALL' | 'Expired' | '7d' | '30d' | '60d' | '90d'
                  )
                }
              >
                <SelectTrigger className="h-8 w-[145px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Alerts</SelectItem>
                  <SelectItem value="Expired">Expired</SelectItem>
                  <SelectItem value="7d">Expiring in 7d</SelectItem>
                  <SelectItem value="30d">Expiring in 30d</SelectItem>
                  <SelectItem value="60d">Expiring in 60d</SelectItem>
                  <SelectItem value="90d">Expiring in 90d</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            {expiryReminders.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                No expiring documents found in the selected window (documents without expiry dates are ignored).
              </p>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {expiryReminders.map((rem) => (
                  <div
                    key={rem.document.id}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-lg border p-2.5 text-xs',
                      rem.tone === 'red'
                        ? 'border-rose-300 bg-rose-50/80 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
                        : 'border-orange-300 bg-orange-50/80 text-orange-900 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-200'
                    )}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold truncate">
                        <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />
                        {rem.document.entityName} — {rem.document.documentName}
                      </p>
                      <p className="text-[11px] opacity-90">{rem.label}</p>
                    </div>
                    <span className="shrink-0 font-semibold whitespace-nowrap">
                      {formatDate(rem.document.expiryDate)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Document Download History */}
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Download className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  {permissions.isAdmin
                    ? 'Document Download History'
                    : 'My Document Download History'}
                </CardTitle>
                <CardDescription className="flex items-center gap-1.5">
                  <History className="h-3 w-3" />
                  Read-only chronological download audit (newest first).
                </CardDescription>
              </div>
              <span className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[10px] font-medium uppercase text-slate-500 dark:border-slate-700">
                <Lock className="h-2.5 w-2.5" />
                Demo Audit
              </span>
            </div>
          </CardHeader>
          <CardContent>
            {visibleDownloadLogs.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                No document downloads recorded yet in this session.
              </p>
            ) : (
              <div className="max-h-72 overflow-y-auto overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Document</TableHead>
                      <TableHead>Client / Lead</TableHead>
                      <TableHead>Downloaded By</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead className="whitespace-nowrap">Date &amp; Time</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visibleDownloadLogs.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell className="text-xs font-medium text-slate-900 dark:text-slate-100">
                          {log.documentName}
                        </TableCell>
                        <TableCell className="text-xs">{log.clientName}</TableCell>
                        <TableCell className="text-xs whitespace-nowrap">
                          {log.downloadedBy}
                        </TableCell>
                        <TableCell className="text-xs">{log.userRole}</TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">
                          {formatDate(log.downloadDate)} {log.downloadTime}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Client Profile & Edit Dialogs */}
      <CustomerProfileDialog
        customer={viewingCustomer}
        open={Boolean(viewingCustomer)}
        onOpenChange={(open) => {
          if (!open) setViewingCustomer(null);
        }}
        onEdit={(cust) => {
          setEditingCustomer(cust);
          setEditCustomerOpen(true);
        }}
      />

      <CustomerFormDialog
        open={editCustomerOpen}
        onOpenChange={setEditCustomerOpen}
        customer={editingCustomer}
        onSaved={() => {}}
      />
    </div>
  );
}
