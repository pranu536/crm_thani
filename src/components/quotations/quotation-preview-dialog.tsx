'use client';

import React from 'react';
import Link from 'next/link';
import { CheckCircle2, FileSpreadsheet, Printer, Receipt } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { StatusBadge } from '@/components/shared/status-badge';
import { APP_BRAND } from '@/lib/constants';
import { useCRM } from '@/context/crm-context';
import { formatCurrency, formatDate } from '@/lib/utils';
import type { Quotation } from '@/types';

interface QuotationPreviewDialogProps {
  quotation: Quotation | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConvertToInvoice?: (quotation: Quotation) => void;
}

export function QuotationPreviewDialog({
  quotation,
  open,
  onOpenChange,
  onConvertToInvoice,
}: QuotationPreviewDialogProps) {
  const { settings, invoices } = useCRM();
  if (!quotation) return null;

  const currency = settings.general.currency;
  const linkedInvoice = quotation.convertedInvoiceId
    ? invoices.find((inv) => inv.id === quotation.convertedInvoiceId)
    : invoices.find((inv) => inv.sourceQuotationId === quotation.id);
  const canConvert = quotation.status === 'Accepted' && !linkedInvoice;
  const enabledJourneySteps = settings.immigrationJourney.filter((s) => s.enabled);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[740px] max-h-[90vh] overflow-y-auto print:max-w-none print:border-0 print:shadow-none">
        <DialogHeader className="print:hidden">
          <div className="flex items-center justify-between gap-3 pr-6">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle>
                  Quotation Preview ·{' '}
                  <span className="whitespace-nowrap font-mono text-sm sm:text-base">
                    {quotation.quotationNumber}
                  </span>
                </DialogTitle>
                <DialogDescription>
                  Review service scope, fee schedule, and invoice conversion readiness.
                </DialogDescription>
              </div>
            </div>
            <StatusBadge status={quotation.status} />
          </div>
        </DialogHeader>

        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6 dark:border-slate-800 dark:bg-slate-950/60 print:border-0 print:bg-white print:text-slate-900">
          {/* Header */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-base font-bold text-slate-900 dark:text-slate-100 print:text-slate-900">
                {settings.company.companyName || APP_BRAND.name}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {settings.company.address || 'Immigration Consultancy Services'}
              </p>
              {(settings.company.supportEmail || settings.company.phone) && (
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {[settings.company.supportEmail, settings.company.phone]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
            </div>
            <div className="sm:text-right shrink-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                Quotation
              </p>
              <p className="whitespace-nowrap font-mono text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 print:text-slate-900">
                {quotation.quotationNumber}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Issued: {formatDate(quotation.createdDate)} · Valid until:{' '}
                {formatDate(quotation.expiryDate)}
              </p>
            </div>
          </div>

          <Separator />

          {/* Client & Scope */}
          <div className="grid gap-4 sm:grid-cols-2 text-sm">
            <div className="rounded-lg bg-slate-50 p-3.5 space-y-1 dark:bg-slate-900">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                Prepared For ({quotation.subjectType === 'Lead' ? 'Lead' : 'Client'})
              </p>
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                {quotation.subjectName}
              </p>
              {quotation.subjectEmail && (
                <p className="text-xs text-slate-600 dark:text-slate-400">{quotation.subjectEmail}</p>
              )}
              {quotation.subjectPhone && (
                <p className="text-xs text-slate-600 dark:text-slate-400">{quotation.subjectPhone}</p>
              )}
            </div>

            <div className="rounded-lg bg-slate-50 p-3.5 space-y-1 dark:bg-slate-900">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                Immigration Scope
              </p>
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                {quotation.serviceCategory}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Destination: <span className="font-medium">{quotation.destinationCountry}</span>
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Visa Category: <span className="font-medium">{quotation.visaCategory}</span>
              </p>
            </div>
          </div>

          {/* Service & Fee Schedule */}
          <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5 text-left font-medium">Description</th>
                  <th className="px-4 py-2.5 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                <tr>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      Consultancy Fee ({quotation.serviceCategory})
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {quotation.serviceDescription}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap tabular-nums">
                    {formatCurrency(quotation.consultancyFee, currency)}
                  </td>
                </tr>
                {quotation.additionalCharges > 0 && (
                  <tr>
                    <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                      Additional Processing & Advisory Charges
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-900 dark:text-slate-100 whitespace-nowrap tabular-nums">
                      {formatCurrency(quotation.additionalCharges, currency)}
                    </td>
                  </tr>
                )}
                {quotation.discount > 0 && (
                  <tr>
                    <td className="px-4 py-2.5 text-emerald-700 dark:text-emerald-400">
                      Consultancy Fee Discount
                    </td>
                    <td className="px-4 py-2.5 text-right text-emerald-700 dark:text-emerald-400 whitespace-nowrap tabular-nums">
                      -{formatCurrency(quotation.discount, currency)}
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot className="bg-slate-50 border-t border-slate-200 dark:bg-slate-900 dark:border-slate-800">
                <tr>
                  <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100">
                    Total Quotation Amount
                  </td>
                  <td className="px-4 py-3 text-right text-base font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap tabular-nums">
                    {formatCurrency(quotation.totalAmount, currency)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Service Journey Reference */}
          {enabledJourneySteps.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2">
                Standard Consultancy Service Process
              </p>
              <div className="flex flex-wrap gap-1.5">
                {enabledJourneySteps.map((step) => (
                  <span
                    key={step.id}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    <span className="font-semibold text-blue-600 dark:text-blue-400">
                      {step.order}.
                    </span>
                    <span>{step.title}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {quotation.notes && (
            <div className="text-xs text-slate-600 dark:text-slate-400">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Notes & Terms:{' '}
              </span>
              {quotation.notes}
            </div>
          )}
        </div>

        <DialogFooter className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Print Preview
            </Button>
          </div>
          <div className="flex items-center gap-2">
            {linkedInvoice && (
              <Button type="button" variant="outline" size="sm" asChild>
                <Link href="/invoices">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Invoice {linkedInvoice.invoiceNumber}
                </Link>
              </Button>
            )}
            {canConvert && onConvertToInvoice && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  onConvertToInvoice(quotation);
                  onOpenChange(false);
                }}
              >
                <Receipt className="h-4 w-4" />
                Convert to Invoice
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
