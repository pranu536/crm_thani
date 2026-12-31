'use client';

import React, { useState } from 'react';
import { CreditCard, Printer, Receipt } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { StatusBadge } from '@/components/shared/status-badge';
import { APP_BRAND, PAYMENT_METHODS } from '@/lib/constants';
import { useCRM } from '@/context/crm-context';
import { formatCurrency, formatDate } from '@/lib/utils';
import { formatPhoneForDisplay } from '@/lib/phone';
import type { Invoice, PaymentMethod } from '@/types';

interface InvoiceDetailDialogProps {
  invoiceId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function InvoiceDetailDialog({
  invoiceId,
  open,
  onOpenChange,
}: InvoiceDetailDialogProps) {
  const { invoices, settings, permissions, recordInvoicePayment } = useCRM();
  const invoice: Invoice | undefined = invoices.find((i) => i.id === invoiceId);

  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [amount, setAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('Bank Transfer');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  if (!invoice) return null;

  const openPaymentForm = () => {
    setAmount(invoice.balanceDue > 0 ? String(invoice.balanceDue) : '');
    setPaymentDate(new Date().toISOString().slice(0, 10));
    setMethod('Bank Transfer');
    setReference('');
    setNotes('');
    setErrorMsg('');
    setShowPaymentForm(true);
  };

  const currency = settings.general.currency;

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setErrorMsg('Enter a valid payment amount greater than zero.');
      return;
    }
    if (numericAmount > invoice.balanceDue) {
      setErrorMsg(`Amount cannot exceed remaining balance of ${formatCurrency(invoice.balanceDue, currency)}.`);
      return;
    }
    if (!paymentDate) {
      setErrorMsg('Payment date is required.');
      return;
    }

    try {
      await recordInvoicePayment(invoice.id, {
        amount: numericAmount,
        paymentDate,
        method,
        reference: reference.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      setShowPaymentForm(false);
      setReference('');
      setNotes('');
      setErrorMsg('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to record payment.');
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) setShowPaymentForm(false);
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="sm:max-w-[760px] max-h-[92vh] overflow-y-auto print:max-w-none print:border-0 print:shadow-none">
        <DialogHeader className="print:hidden">
          <div className="flex items-center justify-between gap-3 pr-6">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                <Receipt className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle>Invoice · {invoice.invoiceNumber}</DialogTitle>
                <DialogDescription>
                  Printable invoice summary, balance breakdown, and payment log.
                </DialogDescription>
              </div>
            </div>
            <StatusBadge status={invoice.status} />
          </div>
        </DialogHeader>

        {/* Printable Invoice Body */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6 dark:border-slate-800 dark:bg-slate-950/60 print:border-0 print:bg-white print:text-slate-900">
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
                  {[
                    settings.company.supportEmail,
                    formatPhoneForDisplay(settings.company.phone),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
            </div>
            <div className="sm:text-right shrink-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                Invoice
              </p>
              <p className="whitespace-nowrap font-mono text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 print:text-slate-900">
                {invoice.invoiceNumber}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Issued: {formatDate(invoice.invoiceDate)} · Due: {formatDate(invoice.dueDate)}
              </p>
              {/* Quotations temporarily disabled: hide linked quote badge
              {invoice.sourceQuotationNumber && (
                <p className="mt-0.5 text-xs font-medium text-indigo-700 dark:text-indigo-400">
                  Linked Quote:{' '}
                  <span className="whitespace-nowrap font-mono">{invoice.sourceQuotationNumber}</span>
                </p>
              )}
              */}
            </div>
          </div>

          <Separator />

          <div className="grid gap-4 sm:grid-cols-2 text-sm">
            <div className="rounded-lg bg-slate-50 p-3.5 space-y-1 dark:bg-slate-900">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                Billed To
              </p>
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                {invoice.customerName}
              </p>
              {invoice.customerEmail && (
                <p className="text-xs text-slate-600 dark:text-slate-400">{invoice.customerEmail}</p>
              )}
              {invoice.customerPhone && (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {formatPhoneForDisplay(invoice.customerPhone)}
                </p>
              )}
            </div>

            <div className="rounded-lg bg-slate-50 p-3.5 space-y-1.5 dark:bg-slate-900">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                Payment Summary
              </p>
              <div className="flex justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-400">Total Amount</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatCurrency(invoice.totalAmount, currency)}
                </span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-400">Amount Paid</span>
                <span className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {formatCurrency(invoice.amountPaid, currency)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 dark:border-slate-700 pt-1 text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200">Balance Due</span>
                <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatCurrency(invoice.balanceDue, currency)}
                </span>
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5 text-left font-medium">Service Description</th>
                  <th className="px-4 py-2.5 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="px-4 py-3">
                    {invoice.serviceCategory && (
                      <p className="text-xs font-semibold text-blue-700 dark:text-blue-400 mb-0.5">
                        {invoice.serviceCategory}
                      </p>
                    )}
                    <p className="text-slate-800 dark:text-slate-200">
                      {invoice.serviceDescription}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap tabular-nums">
                    {formatCurrency(invoice.totalAmount, currency)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {invoice.notes && (
            <div className="text-xs text-slate-600 dark:text-slate-400">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Invoice Notes:{' '}
              </span>
              {invoice.notes}
            </div>
          )}

          {/* Payment History */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Payment History ({invoice.paymentHistory.length})
              </p>
              {permissions.canManageInvoices && invoice.balanceDue > 0 && !showPaymentForm && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="print:hidden"
                  onClick={openPaymentForm}
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  Record Payment
                </Button>
              )}
            </div>

            {showPaymentForm && (
              <form
                onSubmit={handleRecordPayment}
                className="rounded-lg border border-blue-200 bg-blue-50/50 p-4 space-y-3 dark:border-blue-900/70 dark:bg-blue-950/30 print:hidden"
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Payment Amount
                    </label>
                    <Input
                      type="number"
                      step="0.01"
                      min={0.01}
                      max={invoice.balanceDue}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="mt-1 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Payment Date
                    </label>
                    <Input
                      type="date"
                      value={paymentDate}
                      onChange={(e) => setPaymentDate(e.target.value)}
                      className="mt-1 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Payment Method
                    </label>
                    <select
                      value={method}
                      onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                      className="mt-1 flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Reference / Receipt #
                    </label>
                    <Input
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                      placeholder="Optional transfer ref"
                      className="mt-1 bg-white dark:bg-slate-900"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Notes
                  </label>
                  <Input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional payment note"
                    className="mt-1 bg-white dark:bg-slate-900"
                  />
                </div>
                {errorMsg && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{errorMsg}</p>
                )}
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setShowPaymentForm(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" size="sm">
                    Save Payment
                  </Button>
                </div>
              </form>
            )}

            {invoice.paymentHistory.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No payments recorded yet for this invoice.
              </p>
            ) : (
              <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">Date</th>
                      <th className="px-3 py-2 text-left font-medium">Method</th>
                      <th className="px-3 py-2 text-left font-medium">Reference</th>
                      <th className="px-3 py-2 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {invoice.paymentHistory.map((p) => (
                      <tr key={p.id}>
                        <td className="px-3 py-2 text-slate-700 dark:text-slate-300">
                          {formatDate(p.paymentDate)}
                        </td>
                        <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{p.method}</td>
                        <td className="px-3 py-2 text-slate-500 dark:text-slate-400">
                          {p.reference || p.notes || '—'}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {formatCurrency(p.amount, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Print Invoice
          </Button>
          <div className="flex items-center gap-2">
            {permissions.canEdit('invoices') && invoice.balanceDue > 0 && !showPaymentForm && (
              <Button type="button" size="sm" onClick={openPaymentForm}>
                <CreditCard className="h-4 w-4" />
                Record Payment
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
