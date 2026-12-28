'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
} from 'lucide-react';
import { useCRM } from '@/context/crm-context';
import { INVOICE_STATUSES } from '@/lib/constants';
import { formatCurrency, formatDate } from '@/lib/utils';
import type { Invoice } from '@/types';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { EmptyState } from '@/components/shared/empty-state';
import { NoticeBanner } from '@/components/shared/notice-banner';
import { StatusBadge } from '@/components/shared/status-badge';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { InvoiceFormDialog } from './invoice-form-dialog';
import { InvoiceDetailDialog } from './invoice-detail-dialog';

export function InvoicesView() {
  const { invoices, settings, permissions, deleteInvoice } = useCRM();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [formOpen, setFormOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [detailInvoiceId, setDetailInvoiceId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Invoice | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const currency = settings.general.currency;

  const stats = useMemo(() => {
    const totalBilled = invoices.reduce((sum, inv) => sum + inv.totalAmount, 0);
    const totalPaid = invoices.reduce((sum, inv) => sum + inv.amountPaid, 0);
    const balanceDue = invoices.reduce((sum, inv) => sum + inv.balanceDue, 0);
    const overdueCount = invoices.filter((inv) => inv.status === 'Overdue').length;
    return { totalBilled, totalPaid, balanceDue, overdueCount };
  }, [invoices]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      const matchesSearch =
        !q ||
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        (inv.sourceQuotationNumber ?? '').toLowerCase().includes(q) ||
        inv.serviceDescription.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'ALL' || inv.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [invoices, search, statusFilter]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Invoices"
        description={
          permissions.canCreate('invoices') || permissions.canEdit('invoices')
            ? 'Manage client invoices, record partial or full payments, and print client receipts.'
            : 'View and print invoices linked to your assigned clients.'
        }
        actions={
          permissions.canCreate('invoices') ? (
            <Button
              onClick={() => {
                setEditingInvoice(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Create Invoice
            </Button>
          ) : null
        }
      />

      <NoticeBanner message={notice} onDismiss={() => setNotice(null)} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Invoiced"
          value={formatCurrency(stats.totalBilled, currency)}
          subtitle={`${invoices.length} invoice(s) issued`}
          icon={Receipt}
          tone="blue"
        />
        <StatCard
          title="Amount Collected"
          value={formatCurrency(stats.totalPaid, currency)}
          subtitle="Recorded across invoices"
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="Balance Due"
          value={formatCurrency(stats.balanceDue, currency)}
          subtitle="Outstanding receivables"
          icon={Clock}
          tone="amber"
        />
        <StatCard
          title="Overdue Invoices"
          value={stats.overdueCount}
          subtitle="Past due date requiring follow-up"
          icon={AlertCircle}
          tone={stats.overdueCount > 0 ? 'rose' : 'slate'}
        />
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by invoice #, client, or description..."
              className="pl-9"
              aria-label="Search invoices"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by invoice status"
            className="h-9 rounded-lg border border-slate-200/90 bg-white px-3 text-sm text-slate-700 shadow-2xs transition-all hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:hover:border-slate-600 cursor-pointer"
          >
            <option value="ALL">All Statuses</option>
            {INVOICE_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      {invoices.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No invoices issued yet."
          description={
            permissions.canManageInvoices
              ? 'Create an invoice for an active client to start tracking payments.'
              : 'Invoices generated for your assigned clients will appear here.'
          }
          actionLabel={permissions.canManageInvoices ? 'Create Invoice' : undefined}
          onAction={
            permissions.canManageInvoices
              ? () => {
                  setEditingInvoice(null);
                  setFormOpen(true);
                }
              : undefined
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching invoices"
          description="Adjust your search query or status filter to locate invoices."
          actionLabel="Reset Filters"
          onAction={() => {
            setSearch('');
            setStatusFilter('ALL');
          }}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice #</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>Service Description</TableHead>
                <TableHead className="whitespace-nowrap min-w-[140px]">Dates</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead className="text-right">Balance Due</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((inv) => (
                <TableRow key={inv.id}>
                  <TableCell className="whitespace-nowrap font-mono text-[11px] sm:text-xs font-semibold text-slate-800 dark:text-slate-200 min-w-[155px]">
                    {inv.invoiceNumber}
                  </TableCell>
                  <TableCell>
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      {inv.customerName}
                    </p>
                    {inv.customerEmail && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {inv.customerEmail}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="min-w-[180px]">
                    {/* Quotations temporarily disabled: hide linked quote number
                    {inv.sourceQuotationNumber && (
                      <p className="whitespace-nowrap font-mono text-[11px] sm:text-xs font-medium text-indigo-700 dark:text-indigo-400">
                        {inv.sourceQuotationNumber}
                      </p>
                    )}
                    */}
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {inv.serviceDescription}
                    </p>
                  </TableCell>
                  <TableCell className="whitespace-nowrap min-w-[140px] text-xs text-slate-600 dark:text-slate-400">
                    <p className="whitespace-nowrap">{formatDate(inv.invoiceDate)}</p>
                    <p className="whitespace-nowrap text-slate-400 dark:text-slate-500">
                      Due: {formatDate(inv.dueDate)}
                    </p>
                  </TableCell>
                  <TableCell className="text-right font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap tabular-nums">
                    {formatCurrency(inv.totalAmount, currency)}
                  </TableCell>
                  <TableCell className="text-right font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap tabular-nums">
                    {formatCurrency(inv.amountPaid, currency)}
                  </TableCell>
                  <TableCell className="text-right font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap tabular-nums">
                    {formatCurrency(inv.balanceDue, currency)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={inv.status} />
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setDetailInvoiceId(inv.id)}
                        title={
                          permissions.canEdit('invoices')
                            ? 'View Invoice & Record Payment'
                            : 'View & Print Invoice'
                        }
                      >
                        <CreditCard className="h-3.5 w-3.5 text-blue-600" />
                        <span className="hidden xl:inline">
                          {permissions.canEdit('invoices')
                            ? inv.balanceDue > 0
                              ? 'Pay / View'
                              : 'Receipt'
                            : 'View Invoice'}
                        </span>
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`View ${inv.invoiceNumber}`}
                        onClick={() => setDetailInvoiceId(inv.id)}
                      >
                        <Eye className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                      </Button>
                      {permissions.canEdit('invoices') && (
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Edit ${inv.invoiceNumber}`}
                          onClick={() => {
                            setEditingInvoice(inv);
                            setFormOpen(true);
                          }}
                        >
                          <Pencil className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                        </Button>
                      )}
                      {permissions.canDelete('invoices') && (
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Delete ${inv.invoiceNumber}`}
                          onClick={() => setDeleteTarget(inv)}
                        >
                          <Trash2 className="h-4 w-4 text-rose-600" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <InvoiceFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editingInvoice={editingInvoice}
      />

      <InvoiceDetailDialog
        invoiceId={detailInvoiceId}
        open={Boolean(detailInvoiceId)}
        onOpenChange={(open) => {
          if (!open) setDetailInvoiceId(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete Invoice"
        description={`Are you sure you want to delete invoice ${deleteTarget?.invoiceNumber ?? ''} for ${deleteTarget?.customerName ?? ''}? This cannot be undone.`}
        confirmLabel="Delete Invoice"
        onConfirm={async () => {
          if (deleteTarget) {
            try {
              await deleteInvoice(deleteTarget.id);
              setNotice(`Deleted invoice ${deleteTarget.invoiceNumber}.`);
            } catch (err) {
              setNotice(err instanceof Error ? err.message : 'Failed to delete invoice.');
            }
          }
        }}
      />
    </div>
  );
}
