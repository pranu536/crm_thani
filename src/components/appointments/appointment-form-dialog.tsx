'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertTriangle, CalendarDays } from 'lucide-react';
import type { Appointment, AppointmentStatus, AppointmentType } from '@/types';
import { APPOINTMENT_STATUSES, APPOINTMENT_TYPES } from '@/lib/constants';
import {
  isValidDateString,
  isValidFlexibleTime,
  isValidOptionalTextNoWhitespaceOnly,
} from '@/lib/followup-analytics';
import { useCRM } from '@/context/crm-context';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FormField } from '@/components/shared/form-field';

const appointmentSchema = z.object({
  customerId: z.string().min(1, 'Select a client'),
  counsellorId: z.string().min(1, 'Select an employee'),
  date: z
    .string()
    .trim()
    .min(1, 'Date is required')
    .refine(isValidDateString, 'Enter a valid appointment date'),
  time: z
    .string()
    .trim()
    .min(1, 'Time is required')
    .refine(isValidFlexibleTime, 'Enter a valid time (e.g. 10:30 AM or 14:30)'),
  type: z.enum(APPOINTMENT_TYPES as [AppointmentType, ...AppointmentType[]]),
  locationOrLink: z.string().trim().min(2, 'Location or meeting link is required'),
  status: z.enum(APPOINTMENT_STATUSES as [AppointmentStatus, ...AppointmentStatus[]]),
  notes: z
    .string()
    .refine(isValidOptionalTextNoWhitespaceOnly, 'Notes cannot contain only spaces')
    .optional(),
});

type AppointmentFormValues = z.infer<typeof appointmentSchema>;

interface AppointmentFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appointment?: Appointment | null;
  onSaved: (message: string) => void;
}

export function AppointmentFormDialog({
  open,
  onOpenChange,
  appointment,
  onSaved,
}: AppointmentFormDialogProps) {
  const {
    customers,
    counsellors,
    permissions,
    currentCounsellor,
    addAppointment,
    updateAppointment,
  } = useCRM();
  const isEditing = Boolean(appointment);
  const missingPrerequisites = customers.length === 0 || counsellors.length === 0;
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AppointmentFormValues>({
    resolver: zodResolver(appointmentSchema),
    defaultValues: {
      customerId: '',
      counsellorId: '',
      date: '',
      time: '10:00 AM',
      type: 'Initial Consultation',
      locationOrLink: '',
      status: 'Scheduled',
      notes: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    if (appointment) {
      reset({
        customerId: appointment.customerId,
        counsellorId: appointment.counsellorId,
        date: appointment.date,
        time: appointment.time,
        type: appointment.type,
        locationOrLink: appointment.locationOrLink,
        status: appointment.status,
        notes: appointment.notes,
      });
    } else {
      reset({
        customerId: customers[0]?.id ?? '',
        counsellorId:
          permissions.isCounsellor && currentCounsellor
            ? currentCounsellor.id
            : counsellors[0]?.id ?? '',
        date: new Date().toISOString().slice(0, 10),
        time: '10:00 AM',
        type: 'Initial Consultation',
        locationOrLink: '',
        status: 'Scheduled',
        notes: '',
      });
    }
  }, [
    open,
    appointment,
    customers,
    counsellors,
    permissions.isCounsellor,
    currentCounsellor,
    reset,
  ]);

  const onSubmit = async (values: AppointmentFormValues) => {
    setSubmitError(null);
    const customer = customers.find((c) => c.id === values.customerId);
    const counsellor = counsellors.find((c) => c.id === values.counsellorId);
    if (!customer || !counsellor) return;

    const payload = {
      ...values,
      locationOrLink: values.locationOrLink.trim(),
      customerName: customer.fullName,
      counsellorName: counsellor.name,
      notes: values.notes?.trim() ?? '',
    };

    try {
      if (appointment) {
        await updateAppointment(appointment.id, payload);
        onSaved(`Updated appointment for "${customer.fullName}".`);
      } else {
        await addAppointment(payload);
        onSaved(`Scheduled ${values.type} for "${customer.fullName}".`);
      }
      onOpenChange(false);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save appointment.');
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
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? 'Edit Appointment' : 'Schedule Appointment'}
          </DialogTitle>
          <DialogDescription>
            Schedule a consultation linking an existing client and employee.
          </DialogDescription>
        </DialogHeader>

        {!isEditing && missingPrerequisites ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white border border-slate-200 text-slate-500 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-400">
              <CalendarDays className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Client and employee required
            </h3>
            <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
              {customers.length === 0 && counsellors.length === 0
                ? 'Add at least one client and one employee before scheduling an appointment.'
                : customers.length === 0
                  ? 'No clients added yet. Add a client first before scheduling an appointment.'
                  : 'No employees added yet. Add an employee first before scheduling an appointment.'}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {customers.length === 0 && (
                <Button asChild size="sm" onClick={() => onOpenChange(false)}>
                  <Link href="/clients">Go to Clients</Link>
                </Button>
              )}
              {permissions.canManageCounsellors && counsellors.length === 0 && (
                <Button asChild size="sm" variant="outline" onClick={() => onOpenChange(false)}>
                  <Link href="/employees">Go to Employees</Link>
                </Button>
              )}
            </div>
          </div>
        ) : (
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
                <Controller
                  control={control}
                  name="customerId"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select client" />
                      </SelectTrigger>
                      <SelectContent>
                        {customers.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.fullName} ({c.customerCode})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </FormField>

              <FormField label="Employee" required error={errors.counsellorId?.message}>
                {permissions.isCounsellor ? (
                  <div className="flex h-9 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
                    {currentCounsellor?.name ?? 'Assigned Employee'} (Locked)
                  </div>
                ) : (
                  <Controller
                    control={control}
                    name="counsellorId"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select employee" />
                        </SelectTrigger>
                        <SelectContent>
                          {counsellors.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                )}
              </FormField>

              <FormField
                label="Appointment Date"
                htmlFor="apt-date"
                required
                error={errors.date?.message}
              >
                <Input id="apt-date" type="date" {...register('date')} />
              </FormField>

              <FormField
                label="Appointment Time"
                htmlFor="apt-time"
                required
                error={errors.time?.message}
              >
                <Input id="apt-time" placeholder="e.g. 02:30 PM" {...register('time')} />
              </FormField>

              <FormField label="Appointment Type" required error={errors.type?.message}>
                <Controller
                  control={control}
                  name="type"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {APPOINTMENT_TYPES.map((t) => (
                          <SelectItem key={t} value={t}>
                            {t}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </FormField>

              <FormField label="Status" required error={errors.status?.message}>
                <Controller
                  control={control}
                  name="status"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {APPOINTMENT_STATUSES.map((s) => (
                          <SelectItem key={s} value={s}>
                            {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </FormField>
            </div>

            <FormField
              label="Location / Meeting Link"
              htmlFor="apt-loc"
              required
              error={errors.locationOrLink?.message}
            >
              <Input
                id="apt-loc"
                placeholder="Office room or video meeting link"
                {...register('locationOrLink')}
              />
            </FormField>

            <FormField label="Notes" htmlFor="apt-notes" error={errors.notes?.message}>
              <Textarea
                id="apt-notes"
                placeholder="Agenda items or documents to prepare..."
                {...register('notes')}
              />
            </FormField>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isEditing ? 'Save Changes' : 'Schedule Appointment'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
