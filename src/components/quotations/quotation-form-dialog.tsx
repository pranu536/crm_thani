'use client';

import React, { useEffect, useMemo } from 'react';
import Link from 'next/link';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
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
import { CountrySelect } from '@/components/shared/country-select';
import {
  DESTINATION_COUNTRIES,
  IMMIGRATION_SERVICES,
  QUOTATION_STATUSES,
  VISA_TYPES,
} from '@/lib/constants';
import { useCRM } from '@/context/crm-context';
import { formatDocumentNumberPreview } from '@/lib/document-numbering';
import { formatCurrency } from '@/lib/utils';
import type { ImmigrationServiceCategory, Quotation, QuotationStatus } from '@/types';

const quotationSchema = z.object({
  quotationNumber: z.string().optional(),
  subjectType: z.enum(['Lead', 'Customer']),
  subjectId: z.string().min(1, 'Please select a lead or client'),
  serviceCategory: z.string().min(1, 'Select an immigration service'),
  destinationCountry: z.string().min(1, 'Select a destination country'),
  visaCategory: z.string().min(1, 'Select a visa category'),
  serviceDescription: z.string().min(3, 'Enter a concise service description'),
  consultancyFee: z.number().min(0, 'Fee must be 0 or greater'),
  additionalCharges: z.number().min(0, 'Charges must be 0 or greater'),
  discount: z.number().min(0, 'Discount must be 0 or greater'),
  createdDate: z.string().min(1, 'Issue date is required'),
  expiryDate: z.string().min(1, 'Expiry date is required'),
  status: z.enum(['Draft', 'Sent', 'Accepted', 'Rejected', 'Expired']),
  notes: z.string(),
});

type QuotationFormValues = z.infer<typeof quotationSchema>;

interface QuotationFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingQuotation?: Quotation | null;
}

const selectClasses =
  'flex h-9 w-full rounded-lg border border-slate-200/90 bg-white px-3 py-1 text-sm text-slate-900 shadow-2xs transition-all hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/15 focus-visible:border-blue-600 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:hover:border-slate-600 cursor-pointer';

export function QuotationFormDialog({
  open,
  onOpenChange,
  editingQuotation,
}: QuotationFormDialogProps) {
  const { leads, customers, settings, permissions, documentNumbering, addQuotation, updateQuotation } = useCRM();
  const isEditing = Boolean(editingQuotation);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    reset,
    formState: { errors },
  } = useForm<QuotationFormValues>({
    resolver: zodResolver(quotationSchema),
    defaultValues: {
      quotationNumber: '',
      subjectType: 'Lead',
      subjectId: '',
      serviceCategory: settings.application.defaultServiceCategory,
      destinationCountry: DESTINATION_COUNTRIES[0],
      visaCategory: VISA_TYPES[0],
      serviceDescription: '',
      consultancyFee: 0,
      additionalCharges: 0,
      discount: 0,
      createdDate: '',
      expiryDate: '',
      status: 'Draft',
      notes: '',
    },
  });

  const watchedSubjectType = useWatch({ control, name: 'subjectType' });
  const watchedSubjectId = useWatch({ control, name: 'subjectId' });
  const watchedCreatedDate = useWatch({ control, name: 'createdDate' });
  const watchedFee = useWatch({ control, name: 'consultancyFee' }) || 0;
  const watchedCharges = useWatch({ control, name: 'additionalCharges' }) || 0;
  const watchedDiscount = useWatch({ control, name: 'discount' }) || 0;

  const computedTotal = useMemo(
    () => Math.max(0, Number((watchedFee + watchedCharges - watchedDiscount).toFixed(2))),
    [watchedFee, watchedCharges, watchedDiscount]
  );

  useEffect(() => {
    if (!open) return;
    const todayDt = new Date();
    const today = todayDt.toISOString().slice(0, 10);
    const validityDays = settings.application.quotationValidityDays || 14;
    const expiryDt = new Date(todayDt.getTime());
    expiryDt.setDate(expiryDt.getDate() + validityDays);
    const defaultExpiry = expiryDt.toISOString().slice(0, 10);

    if (editingQuotation) {
      reset({
        quotationNumber: editingQuotation.quotationNumber,
        subjectType: editingQuotation.subjectType,
        subjectId: editingQuotation.subjectId,
        serviceCategory: editingQuotation.serviceCategory,
        destinationCountry: editingQuotation.destinationCountry,
        visaCategory: editingQuotation.visaCategory,
        serviceDescription: editingQuotation.serviceDescription,
        consultancyFee: editingQuotation.consultancyFee,
        additionalCharges: editingQuotation.additionalCharges,
        discount: editingQuotation.discount,
        createdDate: editingQuotation.createdDate,
        expiryDate: editingQuotation.expiryDate,
        status: editingQuotation.status,
        notes: editingQuotation.notes,
      });
    } else {
      const defaultType: 'Lead' | 'Customer' =
        leads.length > 0 ? 'Lead' : customers.length > 0 ? 'Customer' : 'Lead';
      reset({
        quotationNumber: '',
        subjectType: defaultType,
        subjectId: '',
        serviceCategory: settings.application.defaultServiceCategory,
        destinationCountry: DESTINATION_COUNTRIES[0],
        visaCategory: VISA_TYPES[0],
        serviceDescription: '',
        consultancyFee: 0,
        additionalCharges: 0,
        discount: 0,
        createdDate: today,
        expiryDate: defaultExpiry,
        status: 'Draft',
        notes: '',
      });
    }
  }, [open, editingQuotation, leads.length, customers.length, settings.application, reset]);

  const handleSubjectChange = (subjectId: string) => {
    setValue('subjectId', subjectId, { shouldValidate: true });
    if (!subjectId || isEditing) return;

    if (watchedSubjectType === 'Lead') {
      const lead = leads.find((l) => l.id === subjectId);
      if (lead) {
        if (lead.interestedDestination) setValue('destinationCountry', lead.interestedDestination);
        if (lead.interestedVisaType) setValue('visaCategory', lead.interestedVisaType);
        if (lead.serviceCategory) setValue('serviceCategory', lead.serviceCategory);
      }
    } else {
      const customer = customers.find((c) => c.id === subjectId);
      if (customer) {
        if (customer.interestedDestination) {
          setValue('destinationCountry', customer.interestedDestination);
        }
        if (customer.visaCategory) setValue('visaCategory', customer.visaCategory);
        if (customer.serviceCategory) setValue('serviceCategory', customer.serviceCategory);
      }
    }
  };

  const availableSubjects = useMemo(() => {
    if (watchedSubjectType === 'Lead') {
      return leads.map((l) => ({
        id: l.id,
        label: `${l.fullName} — ${l.interestedDestination} (${l.stage})`,
      }));
    }
    return customers.map((c) => ({
      id: c.id,
      label: `${c.fullName} (${c.customerCode}) — ${c.interestedDestination}`,
    }));
  }, [watchedSubjectType, leads, customers]);

  const onSubmit = async (values: QuotationFormValues) => {
    const leadMatch =
      values.subjectType === 'Lead' ? leads.find((l) => l.id === values.subjectId) : undefined;
    const customerMatch =
      values.subjectType === 'Customer'
        ? customers.find((c) => c.id === values.subjectId)
        : undefined;

    const subjectName = leadMatch?.fullName ?? customerMatch?.fullName ?? 'Selected Client';
    const subjectEmail = leadMatch?.email ?? customerMatch?.email;
    const subjectPhone = leadMatch?.phone ?? customerMatch?.phone;

    const payload = {
      quotationNumber: values.quotationNumber?.trim() || undefined,
      subjectType: values.subjectType,
      subjectId: values.subjectId,
      subjectName,
      subjectEmail,
      subjectPhone,
      destinationCountry: values.destinationCountry,
      visaCategory: values.visaCategory,
      serviceCategory: values.serviceCategory as ImmigrationServiceCategory,
      serviceDescription: values.serviceDescription.trim(),
      consultancyFee: values.consultancyFee,
      additionalCharges: values.additionalCharges,
      discount: values.discount,
      createdDate: values.createdDate,
      expiryDate: values.expiryDate,
      status: values.status as QuotationStatus,
      notes: values.notes.trim(),
    };

    if (editingQuotation) {
      await updateQuotation(editingQuotation.id, payload);
    } else {
      await addQuotation(payload);
    }

    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[680px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? (
              <>
                Edit Quotation ·{' '}
                <span className="whitespace-nowrap font-mono text-sm sm:text-base">
                  {editingQuotation?.quotationNumber}
                </span>
              </>
            ) : (
              'Create Quotation'
            )}
          </DialogTitle>
          <DialogDescription>
            Prepare an immigration consultancy fee quotation linked to a Lead or Client.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Linked Record Type" required>
              <select
                {...register('subjectType')}
                onChange={(e) => {
                  setValue('subjectType', e.target.value as 'Lead' | 'Customer');
                  setValue('subjectId', '');
                }}
                className={selectClasses}
              >
                <option value="Lead">Lead</option>
                <option value="Customer">Client</option>
              </select>
            </FormField>

            <FormField
              label={watchedSubjectType === 'Lead' ? 'Select Lead' : 'Select Client'}
              required
              error={errors.subjectId?.message}
            >
              {availableSubjects.length === 0 ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
                  No {watchedSubjectType === 'Lead' ? 'leads' : 'clients'} added yet.{' '}
                  <Link
                    href={watchedSubjectType === 'Lead' ? '/leads' : '/clients'}
                    className="font-semibold underline"
                  >
                    Create one first
                  </Link>
                  .
                </div>
              ) : (
                <select
                  value={watchedSubjectId}
                  onChange={(e) => handleSubjectChange(e.target.value)}
                  className={selectClasses}
                >
                  <option value="">
                    Choose {watchedSubjectType === 'Lead' ? 'lead' : 'client'}...
                  </option>
                  {availableSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              )}
            </FormField>

            <FormField label="Immigration Service Category" required error={errors.serviceCategory?.message}>
              <select {...register('serviceCategory')} className={selectClasses}>
                {IMMIGRATION_SERVICES.map((svc) => (
                  <option key={svc} value={svc}>
                    {svc}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Destination Country" required error={errors.destinationCountry?.message}>
              <Controller
                control={control}
                name="destinationCountry"
                render={({ field }) => (
                  <CountrySelect
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="Select destination country"
                    ariaLabel="Destination Country"
                    extraOptions={settings.application.defaultVisaDestinations}
                  />
                )}
              />
            </FormField>

            <FormField label="Visa Category" required error={errors.visaCategory?.message}>
              <select {...register('visaCategory')} className={selectClasses}>
                {VISA_TYPES.map((visa) => (
                  <option key={visa} value={visa}>
                    {visa}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Quotation Status" required error={errors.status?.message}>
              <select {...register('status')} className={selectClasses}>
                {QUOTATION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Quotation Number">
              <Input
                value={
                  isEditing
                    ? editingQuotation?.quotationNumber ?? ''
                    : permissions.isAdmin
                      ? `Auto-generated (${formatDocumentNumberPreview(documentNumbering.quotation, { date: watchedCreatedDate || undefined })})`
                      : 'Auto-generated automatically on save'
                }
                readOnly
                disabled
                aria-label="Quotation Number"
                className="bg-slate-50 font-mono text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-300"
              />
            </FormField>

            <div className="grid grid-cols-2 gap-3">
              <FormField label="Issue Date" required error={errors.createdDate?.message}>
                <Input type="date" {...register('createdDate')} />
              </FormField>
              <FormField label="Expiry Date" required error={errors.expiryDate?.message}>
                <Input type="date" {...register('expiryDate')} />
              </FormField>
            </div>
          </div>

          <FormField label="Service Description" required error={errors.serviceDescription?.message}>
            <Textarea
              {...register('serviceDescription')}
              rows={2}
              placeholder="Outline consultancy deliverables, filing scope, and included advisory sessions..."
            />
          </FormField>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="grid gap-3 sm:grid-cols-3">
              <FormField label="Consultancy Fee" required error={errors.consultancyFee?.message}>
                <Input
                  type="number"
                  step="0.01"
                  min={0}
                  {...register('consultancyFee', { valueAsNumber: true })}
                />
              </FormField>
              <FormField label="Additional Charges" error={errors.additionalCharges?.message}>
                <Input
                  type="number"
                  step="0.01"
                  min={0}
                  {...register('additionalCharges', { valueAsNumber: true })}
                />
              </FormField>
              <FormField label="Discount" error={errors.discount?.message}>
                <Input
                  type="number"
                  step="0.01"
                  min={0}
                  {...register('discount', { valueAsNumber: true })}
                />
              </FormField>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-700 pt-3">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Total Quotation Amount
              </span>
              <span className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatCurrency(computedTotal, settings.general.currency)}
              </span>
            </div>
          </div>

          <FormField label="Terms & Notes">
            <Textarea
              {...register('notes')}
              rows={2}
              placeholder="Payment milestones, government fee exclusions, or special notes..."
            />
          </FormField>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={availableSubjects.length === 0}>
              {isEditing ? 'Save Changes' : 'Create Quotation'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
