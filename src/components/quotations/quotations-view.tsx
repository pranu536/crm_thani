'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
} from 'lucide-react';
import { useCRM } from '@/context/crm-context';
import { IMMIGRATION_SERVICES, QUOTATION_STATUSES } from '@/lib/constants';
import { formatCurrency, formatDate } from '@/lib/utils';
import type { Quotation } from '@/types';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { EmptyState } from '@/components/shared/empty-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { NoticeBanner } from '@/components/shared/notice-banner';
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
import { QuotationFormDialog } from './quotation-form-dialog';
import { QuotationPreviewDialog } from './quotation-preview-dialog';

export function QuotationsView() {
  const {
    quotations,
    invoices,
    settings,
    permissions,
    deleteQuotation,
    convertQuotationToInvoice,
  } = useCRM();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [serviceFilter, setServiceFilter] = useState('ALL');
  const [formOpen, setFormOpen] = useState(false);
  const [editingQuotation, setEditingQuotation] = useState<Quotation | null>(null);
  const [previewQuotation, setPreviewQuotation] = useState<Quotation | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Quotation | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const currency = settings.general.currency;

  const stats = useMemo(() => {
    const totalCount = quotations.length;
    const activeSent = quotations.filter((q) => q.status === 'Sent' || q.status === 'Draft').length;
    const acceptedValue = quotations
      .filter((q) => q.status === 'Accepted')
      .reduce((sum, q) => sum + q.totalAmount, 0);
    const convertedCount = quotations.filter(
      (q) => q.convertedInvoiceId || invoices.some((inv) => inv.sourceQuotationId === q.id)
    ).length;
    return { totalCount, activeSent, acceptedValue, convertedCount };
  }, [quotations, invoices]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return quotations.filter((item) => {
      const matchesSearch =
        !q ||
        item.quotationNumber.toLowerCase().includes(q) ||
        item.subjectName.toLowerCase().includes(q) ||
        item.destinationCountry.toLowerCase().includes(q) ||
        item.serviceCategory.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'ALL' || item.status === statusFilter;
      const matchesService = serviceFilter === 'ALL' || item.serviceCategory === serviceFilter;
      return matchesSearch && matchesStatus && matchesService;
    });
  }, [quotations, search, statusFilter, serviceFilter]);

  const handleConvert = async (quotation: Quotation) => {
    const existing =
      (quotation.convertedInvoiceId
        ? invoices.find((i) => i.id === quotation.convertedInvoiceId)
        : undefined) ?? invoices.find((i) => i.sourceQuotationId === quotation.id);
    if (existing) {
      setBannerMessage(
        `Quotation ${quotation.quotationNumber} was already converted to invoice ${existing.invoiceNumber}. Duplicate invoices are prevented.`
      );
      return;
    }

    try {
      const createdInvoice = await convertQuotationToInvoice(quotation.id);
      if (createdInvoice) {
        setBannerMessage(
          `Converted accepted quotation ${quotation.quotationNumber} into invoice ${createdInvoice.invoiceNumber}.`
        );
      }
    } catch (err) {
      setBannerMessage(
        err instanceof Error ? err.message : 'Unable to convert quotation to invoice.'
      );
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Quotations"
        description="Prepare consultancy fee proposals, preview quotes, and convert accepted quotations into invoices."
        actions={
          permissions.canCreate('quotations') ? (
            <Button
              onClick={() => {
                setEditingQuotation(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Create Quotation
            </Button>
          ) : null
        }
      />

      <NoticeBanner
        message={bannerMessage}
        onDismiss={() => setBannerMessage(null)}
        action={
          bannerMessage ? (
            <Button size="sm" variant="outline" className="h-7 bg-white text-xs" asChild>
              <Link href="/invoices">View Invoices</Link>
            </Button>
          ) : null
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Quotations"
          value={stats.totalCount}
          subtitle="All prepared quotes"
          icon={FileSpreadsheet}
          tone="blue"
        />
        <StatCard
          title="Draft & Sent"
          value={stats.activeSent}
          subtitle="Awaiting client response"
          icon={FileSpreadsheet}
          tone="amber"
        />
        <StatCard
          title="Accepted Value"
          value={formatCurrency(stats.acceptedValue, currency)}
          subtitle="Approved consultancy proposals"
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="Converted to Invoices"
          value={stats.convertedCount}
          subtitle="Billed from accepted quotes"
          icon={Receipt}
          tone="slate"
          href="/invoices"
        />
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by quote #, client name, country, or service..."
              className="pl-9"
              aria-label="Search quotations"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by quotation status"
            className="h-9 rounded-lg border border-slate-200/90 bg-white px-3 text-sm text-slate-700 shadow-2xs transition-all hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:hover:border-slate-600 cursor-pointer"
          >
            <option value="ALL">All Statuses</option>
            {QUOTATION_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <select
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            aria-label="Filter by immigration service"
            className="h-9 rounded-lg border border-slate-200/90 bg-white px-3 text-sm text-slate-700 shadow-2xs transition-all hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:hover:border-slate-600 cursor-pointer"
          >
            <option value="ALL">All Services</option>
            {IMMIGRATION_SERVICES.map((svc) => (
              <option key={svc} value={svc}>
                {svc}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      {quotations.length === 0 ? (
        <EmptyState
          icon={FileSpreadsheet}
          title="No quotations created yet."
          description={
            permissions.canCreate('quotations')
              ? 'Create your first immigration consultancy quotation linked to a Lead or Client.'
              : 'No quotations are available yet.'
          }
          actionLabel={permissions.canCreate('quotations') ? 'Create Quotation' : undefined}
          onAction={
            permissions.canCreate('quotations')
              ? () => {
                  setEditingQuotation(null);
                  setFormOpen(true);
                }
              : undefined
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching quotations"
          description="Try clearing your search or changing the status and service filters."
          actionLabel="Reset Filters"
          onAction={() => {
            setSearch('');
            setStatusFilter('ALL');
            setServiceFilter('ALL');
          }}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="whitespace-nowrap min-w-[165px]">Quotation #</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>Service & Destination</TableHead>
                <TableHead className="whitespace-nowrap min-w-[140px]">Issue / Expiry</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((qtn) => {
                const linkedInv = qtn.convertedInvoiceId
                  ? invoices.find((i) => i.id === qtn.convertedInvoiceId)
                  : invoices.find((i) => i.sourceQuotationId === qtn.id);
                const canConvert = qtn.status === 'Accepted' && !linkedInv;

                return (
                  <TableRow key={qtn.id}>
                    <TableCell className="whitespace-nowrap font-mono text-[11px] sm:text-xs font-semibold text-slate-800 dark:text-slate-200 min-w-[165px]">
                      {qtn.quotationNumber}
                    </TableCell>
                    <TableCell>
                      <p className="font-medium text-slate-900 dark:text-slate-100">{qtn.subjectName}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {qtn.subjectType === 'Lead' ? 'Lead' : 'Client'}
                      </p>
                    </TableCell>
                    <TableCell>
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                        {qtn.serviceCategory}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {qtn.destinationCountry} · {qtn.visaCategory}
                      </p>
                    </TableCell>
                    <TableCell className="whitespace-nowrap min-w-[140px] text-xs text-slate-600 dark:text-slate-400">
                      <p className="whitespace-nowrap">{formatDate(qtn.createdDate)}</p>
                      <p className="whitespace-nowrap text-slate-400 dark:text-slate-500">
                        Exp: {formatDate(qtn.expiryDate)}
                      </p>
                    </TableCell>
                    <TableCell className="text-right font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatCurrency(qtn.totalAmount, currency)}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-1">
                        <StatusBadge status={qtn.status} />
                        {linkedInv && (
                          <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                            Invoiced: {linkedInv.invoiceNumber}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {canConvert && permissions.canConvertQuotationToInvoice && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleConvert(qtn)}
                            title="Convert to Invoice"
                          >
                            <Receipt className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span className="hidden xl:inline">Convert to Invoice</span>
                          </Button>
                        )}
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Preview ${qtn.quotationNumber}`}
                          onClick={() => setPreviewQuotation(qtn)}
                        >
                          <Eye className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                        </Button>
                        {permissions.canEdit('quotations') && (
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Edit ${qtn.quotationNumber}`}
                            onClick={() => {
                              setEditingQuotation(qtn);
                              setFormOpen(true);
                            }}
                          >
                            <Pencil className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                          </Button>
                        )}
                        {permissions.canDelete('quotations') && (
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Delete ${qtn.quotationNumber}`}
                            onClick={() => setDeleteTarget(qtn)}
                          >
                            <Trash2 className="h-4 w-4 text-rose-600" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <QuotationFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editingQuotation={editingQuotation}
      />

      <QuotationPreviewDialog
        quotation={previewQuotation}
        open={Boolean(previewQuotation)}
        onOpenChange={(open) => {
          if (!open) setPreviewQuotation(null);
        }}
        onConvertToInvoice={permissions.canConvertQuotationToInvoice ? handleConvert : undefined}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete Quotation"
        description={`Are you sure you want to delete quotation ${deleteTarget?.quotationNumber ?? ''} for ${deleteTarget?.subjectName ?? ''}? This cannot be undone.`}
        confirmLabel="Delete Quotation"
        onConfirm={async () => {
          if (deleteTarget) {
            try {
              await deleteQuotation(deleteTarget.id);
            } catch (err) {
              setBannerMessage(err instanceof Error ? err.message : 'Unable to delete quotation.');
            }
          }
        }}
      />
    </div>
  );
}
