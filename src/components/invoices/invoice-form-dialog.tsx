'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertTriangle } from 'lucide-react';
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
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/shared/form-field';
import { IMMIGRATION_SERVICES, INVOICE_STATUSES } from '@/lib/constants';
import { formatDocumentNumberPreview } from '@/lib/document-numbering';
import {
  isValidDateString,
  isValidOptionalTextNoWhitespaceOnly,
} from '@/lib/followup-analytics';
import { useCRM } from '@/context/crm-context';
import type { ImmigrationServiceCategory, Invoice, InvoiceStatus } from '@/types';

const invoiceSchema = z
  .object({
    invoiceNumber: z.string().optional(),
    customerId: z.string().min(1, 'Please select a client'),
    sourceQuotationId: z.string().optional(),
    serviceCategory: z.string().min(1, 'Select a service category'),
    serviceDescription: z.string().trim().min(3, 'Enter a service description'),
    invoiceDate: z
      .string()
      .trim()
      .min(1, 'Invoice date is required')
      .refine(isValidDateString, 'Enter a valid invoice date'),
    dueDate: z
      .string()
      .trim()
      .min(1, 'Due date is required')
      .refine(isValidDateString, 'Enter a valid due date'),
    totalAmount: z
      .number({ message: 'Enter a valid amount greater than 0' })
      .finite('Enter a valid amount')
      .min(1, 'Total amount must be greater than 0'),
    status: z.enum(['Paid', 'Partially Paid', 'Pending', 'Overdue']),
    notes: z
      .string()
      .refine(isValidOptionalTextNoWhitespaceOnly, 'Notes cannot contain only spaces'),
  })
  .superRefine((data, ctx) => {
    if (
      isValidDateString(data.invoiceDate) &&
      isValidDateString(data.dueDate) &&
      data.dueDate < data.invoiceDate
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Due date cannot be earlier than the invoice date.',
        path: ['dueDate'],
      });
    }
  });

type InvoiceFormValues = z.infer<typeof invoiceSchema>;

interface InvoiceFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingInvoice?: Invoice | null;
}

const selectClasses =
  'flex h-9 w-full rounded-lg border border-slate-200/90 bg-white px-3 py-1 text-sm text-slate-900 shadow-2xs transition-all hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/15 focus-visible:border-blue-600 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:hover:border-slate-600 cursor-pointer';

export function InvoiceFormDialog({
  open,
  onOpenChange,
  editingInvoice,
}: InvoiceFormDialogProps) {
  const {
    customers,
    // quotations, // Quotations temporarily disabled
    // invoices,
    settings,
    permissions,
    documentNumbering,
    addInvoice,
    updateInvoice,
  } = useCRM();
  const isEditing = Boolean(editingInvoice);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    reset,
    formState: { errors },
  } = useForm<InvoiceFormValues>({
    resolver: zodResolver(invoiceSchema),
    defaultValues: {
      invoiceNumber: '',
      customerId: '',
      sourceQuotationId: '',
      serviceCategory: settings.application.defaultServiceCategory,
      serviceDescription: '',
      invoiceDate: '',
      dueDate: '',
      totalAmount: 0,
      status: 'Pending',
      notes: '',
    },
  });

  const watchedCustomerId = useWatch({ control, name: 'customerId' });
  // const watchedQuotationId = useWatch({ control, name: 'sourceQuotationId' }); // Quotations temporarily disabled
  const watchedInvoiceDate = useWatch({ control, name: 'invoiceDate' });

  useEffect(() => {
    if (!open) return;
    const todayDt = new Date();
    const today = todayDt.toISOString().slice(0, 10);
    const dueDays = settings.application.invoiceDueDays || 14;
    const dueDt = new Date(todayDt.getTime());
    dueDt.setDate(dueDt.getDate() + dueDays);
    const defaultDue = dueDt.toISOString().slice(0, 10);

    if (editingInvoice) {
      reset({
        invoiceNumber: editingInvoice.invoiceNumber,
        customerId: editingInvoice.customerId,
        sourceQuotationId: editingInvoice.sourceQuotationId ?? '',
        serviceCategory:
          editingInvoice.serviceCategory ?? settings.application.defaultServiceCategory,
        serviceDescription: editingInvoice.serviceDescription,
        invoiceDate: editingInvoice.invoiceDate,
        dueDate: editingInvoice.dueDate,
        totalAmount: editingInvoice.totalAmount,
        status: editingInvoice.status,
        notes: editingInvoice.notes,
      });
    } else {
      reset({
        invoiceNumber: '',
        customerId: '',
        sourceQuotationId: '',
        serviceCategory: settings.application.defaultServiceCategory,
        serviceDescription: '',
        invoiceDate: today,
        dueDate: defaultDue,
        totalAmount: 0,
        status: 'Pending',
        notes: '',
      });
    }
  }, [open, editingInvoice, settings.application, reset]);

  // Quotations temporarily disabled
  // const linkableQuotations = useMemo(() => {
  //   return quotations.filter((q) => {
  //     if (editingInvoice?.sourceQuotationId === q.id) return true;
  //     const alreadyUsed = invoices.some(
  //       (inv) => inv.sourceQuotationId === q.id && inv.id !== editingInvoice?.id
  //     );
  //     return !alreadyUsed && (q.status === 'Accepted' || q.status === 'Sent');
  //   });
  // }, [quotations, invoices, editingInvoice]);
  //
  // const handleQuotationSelect = (quotationId: string) => { ... };

  const onSubmit = async (values: InvoiceFormValues) => {
    setSubmitError(null);
    const customer = customers.find((c) => c.id === values.customerId);
    // Preserve existing linked quotation reference only when editing prior records; hide quotation selection in UI
    const payload = {
      invoiceNumber: values.invoiceNumber?.trim() || undefined,
      customerId: values.customerId,
      customerName: customer?.fullName ?? editingInvoice?.customerName ?? 'Customer',
      customerEmail: customer?.email ?? editingInvoice?.customerEmail,
      customerPhone: customer?.phone ?? editingInvoice?.customerPhone,
      sourceQuotationId: editingInvoice?.sourceQuotationId || undefined,
      sourceQuotationNumber: editingInvoice?.sourceQuotationNumber || undefined,
      serviceCategory: values.serviceCategory as ImmigrationServiceCategory,
      serviceDescription: values.serviceDescription.trim(),
      invoiceDate: values.invoiceDate,
      dueDate: values.dueDate,
      totalAmount: values.totalAmount,
      status: values.status as InvoiceStatus,
      notes: values.notes.trim(),
    };

    try {
      if (editingInvoice) {
        await updateInvoice(editingInvoice.id, payload);
      } else {
        await addInvoice(payload);
      }
      onOpenChange(false);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save invoice.');
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) setSubmitError(null);
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="sm:max-w-[640px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? `Edit Invoice · ${editingInvoice?.invoiceNumber}` : 'Create Invoice'}
          </DialogTitle>
          <DialogDescription>
            Issue an invoice to an existing client.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-900"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{submitError}</span>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Client" required error={errors.customerId?.message}>
              {customers.length === 0 ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
                  No clients added yet.{' '}
                  <Link href="/clients" className="font-semibold underline">
                    Add a client first
                  </Link>
                  .
                </div>
              ) : (
                <select
                  value={watchedCustomerId}
                  onChange={(e) => setValue('customerId', e.target.value, { shouldValidate: true })}
                  className={selectClasses}
                >
                  <option value="">Select client...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.customerCode})
                    </option>
                  ))}
                </select>
              )}
            </FormField>

            {/* Linked Quotation temporarily disabled
            <FormField label="Linked Quotation (Optional)">
              <select
                value={watchedQuotationId}
                onChange={(e) => handleQuotationSelect(e.target.value)}
                className={selectClasses}
              >
                <option value="">No linked quotation</option>
                {linkableQuotations.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.quotationNumber} — {q.subjectName} ({q.totalAmount})
                  </option>
                ))}
              </select>
            </FormField>
            */}

            <FormField label="Service Category" required error={errors.serviceCategory?.message}>
              <select {...register('serviceCategory')} className={selectClasses}>
                {IMMIGRATION_SERVICES.map((svc) => (
                  <option key={svc} value={svc}>
                    {svc}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Invoice Number">
              <Input
                value={
                  isEditing
                    ? editingInvoice?.invoiceNumber ?? ''
                    : permissions.isAdmin
                      ? `Auto-generated (${formatDocumentNumberPreview(documentNumbering.invoice, { date: watchedInvoiceDate || undefined })})`
                      : 'Auto-generated automatically on save'
                }
                readOnly
                disabled
                aria-label="Invoice Number"
                className="font-mono text-xs bg-slate-50 dark:bg-slate-900/70"
              />
            </FormField>

            <FormField label="Invoice Date" required error={errors.invoiceDate?.message}>
              <Input type="date" {...register('invoiceDate')} />
            </FormField>

            <FormField label="Due Date" required error={errors.dueDate?.message}>
              <Input type="date" {...register('dueDate')} />
            </FormField>

            <FormField label="Total Amount" required error={errors.totalAmount?.message}>
              <Input
                type="number"
                step="0.01"
                min={0}
                {...register('totalAmount', { valueAsNumber: true })}
              />
            </FormField>

            <FormField label="Status" required error={errors.status?.message}>
              <select {...register('status')} className={selectClasses}>
                {INVOICE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <FormField label="Service Description" required error={errors.serviceDescription?.message}>
            <Textarea
              {...register('serviceDescription')}
              rows={2}
              placeholder="Consultancy retainer, visa documentation support, or coaching fees..."
            />
          </FormField>

          <FormField label="Notes" error={errors.notes?.message}>
            <Textarea
              {...register('notes')}
              rows={2}
              placeholder="Bank transfer instructions or installment terms..."
            />
          </FormField>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={customers.length === 0}>
              {isEditing ? 'Save Changes' : 'Create Invoice'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
