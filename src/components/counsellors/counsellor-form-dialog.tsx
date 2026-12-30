'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertTriangle, ExternalLink, KeyRound, ShieldCheck } from 'lucide-react';
import type { Counsellor, CounsellorStatus } from '@/types';
import { COUNSELLOR_STATUSES } from '@/lib/constants';
import {
  DEFAULT_EMPLOYEE_PERMISSIONS,
  normalizeEmployeePermissions,
} from '@/lib/permissions';
import {
  findDuplicateCounsellor,
  isValidOptionalEmail,
  isValidPhoneNumber,
  normalizeEmail,
  normalizePhoneNumber,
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
import { PasswordInput } from '@/components/ui/password-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FormField } from '@/components/shared/form-field';
import { PermissionMatrixEditor } from '@/components/shared/permission-matrix-editor';

const counsellorSchema = z.object({
  name: z.string().trim().min(2, 'Employee name is required'),
  email: z.string().trim().email('Enter a valid email address'),
  phone: z
    .string()
    .trim()
    .min(1, 'Phone number is required')
    .refine(
      isValidPhoneNumber,
      'Enter a valid phone number (7–15 digits; numbers, +, spaces, hyphens, parentheses only)'
    ),
  specialization: z.string().trim().min(2, 'Specialization is required'),
  status: z.enum(COUNSELLOR_STATUSES as [CounsellorStatus, ...CounsellorStatus[]]),
  targetConversions: z.number().int().min(1, 'Target must be at least 1').max(200),
  enableLogin: z.boolean(),
  loginEmail: z
    .string()
    .trim()
    .refine(isValidOptionalEmail, 'Enter a valid login email address')
    .optional(),
  password: z.string().optional(),
  permissions: z.record(
    z.string(),
    z.object({
      view: z.boolean(),
      create: z.boolean(),
      edit: z.boolean(),
      delete: z.boolean(),
    })
  ),
});

type CounsellorFormValues = z.infer<typeof counsellorSchema>;

interface CounsellorFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  counsellor?: Counsellor | null;
  onSaved: (message: string) => void;
  onOpenExistingCounsellor?: (counsellor: Counsellor) => void;
}

export function CounsellorFormDialog({
  open,
  onOpenChange,
  counsellor,
  onSaved,
  onOpenExistingCounsellor,
}: CounsellorFormDialogProps) {
  const {
    counsellors,
    globalModuleAvailability,
    employeePermissionsByCounsellor,
    addCounsellor,
    updateCounsellor,
  } = useCRM();
  const isEditing = Boolean(counsellor);
  const [accountError, setAccountError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<CounsellorFormValues>({
    resolver: zodResolver(counsellorSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      specialization: '',
      status: 'Active',
      targetConversions: 12,
      enableLogin: true,
      loginEmail: '',
      password: '',
      permissions: normalizeEmployeePermissions(DEFAULT_EMPLOYEE_PERMISSIONS, true),
    },
  });

  const enableLogin = useWatch({ control, name: 'enableLogin' });
  const selectedStatus = useWatch({ control, name: 'status' });
  const watchedEmail = useWatch({ control, name: 'email' });
  const watchedPhone = useWatch({ control, name: 'phone' });
  const watchedLoginEmail = useWatch({ control, name: 'loginEmail' });

  const duplicateMatch = useMemo(
    () =>
      findDuplicateCounsellor(
        {
          phone: watchedPhone,
          email: watchedEmail,
          loginEmail: enableLogin ? watchedLoginEmail : undefined,
        },
        counsellors,
        counsellor?.id
      ),
    [watchedPhone, watchedEmail, watchedLoginEmail, enableLogin, counsellors, counsellor?.id]
  );

  const isDuplicateCollision = useMemo(() => {
    if (!duplicateMatch) return false;
    if (!counsellor) return true;
    if (duplicateMatch.matchedBy === 'phone') {
      return normalizePhoneNumber(watchedPhone ?? '') !== normalizePhoneNumber(counsellor.phone);
    }
    if (duplicateMatch.matchedBy === 'email') {
      return normalizeEmail(watchedEmail) !== normalizeEmail(counsellor.email);
    }
    const prevLogin = normalizeEmail(counsellor.account?.loginEmail || counsellor.email);
    return normalizeEmail(watchedLoginEmail) !== prevLogin;
  }, [duplicateMatch, counsellor, watchedPhone, watchedEmail, watchedLoginEmail]);

  useEffect(() => {
    if (errors.phone?.type === 'manual') clearErrors('phone');
  }, [watchedPhone, clearErrors, errors.phone?.type]);

  useEffect(() => {
    if (errors.email?.type === 'manual') clearErrors('email');
  }, [watchedEmail, clearErrors, errors.email?.type]);

  useEffect(() => {
    if (errors.loginEmail?.type === 'manual') clearErrors('loginEmail');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchedPhone, watchedEmail, watchedLoginEmail]);

  useEffect(() => {
    if (!open) return;
    if (counsellor) {
      reset({
        name: counsellor.name,
        email: counsellor.email,
        phone: counsellor.phone,
        specialization: counsellor.specialization,
        status: counsellor.status,
        targetConversions: counsellor.targetConversions,
        enableLogin: counsellor.account?.enabled ?? Boolean(counsellor.account),
        loginEmail: counsellor.account?.loginEmail ?? counsellor.email,
        password: '',
        permissions: normalizeEmployeePermissions(
          counsellor.permissions ?? employeePermissionsByCounsellor[counsellor.id],
          false
        ),
      });
    } else {
      reset({
        name: '',
        email: '',
        phone: '',
        specialization: '',
        status: 'Active',
        targetConversions: 12,
        enableLogin: true,
        loginEmail: '',
        password: '',
        permissions: normalizeEmployeePermissions(DEFAULT_EMPLOYEE_PERMISSIONS, true),
      });
    }
  }, [open, counsellor, reset, employeePermissionsByCounsellor]);

  const onSubmit = async (values: CounsellorFormValues) => {
    const resolvedLoginEmail = normalizeEmail(values.loginEmail || values.email);
    const trimmedPassword = values.password?.trim() ?? '';

    const dup = findDuplicateCounsellor(
      {
        phone: values.phone,
        email: values.email,
        loginEmail: values.enableLogin ? resolvedLoginEmail : undefined,
      },
      counsellors,
      counsellor?.id
    );
    if (dup) {
      const changed =
        !counsellor ||
        (dup.matchedBy === 'phone'
          ? normalizePhoneNumber(values.phone) !== normalizePhoneNumber(counsellor.phone)
          : dup.matchedBy === 'email'
            ? normalizeEmail(values.email) !== normalizeEmail(counsellor.email)
            : resolvedLoginEmail !==
              normalizeEmail(counsellor.account?.loginEmail || counsellor.email));

      if (changed) {
        if (dup.matchedBy === 'phone') {
          setError('phone', {
            type: 'manual',
            message: `This phone number is already registered to "${dup.counsellor.name}".`,
          });
        } else if (dup.matchedBy === 'email') {
          setError('email', {
            type: 'manual',
            message: `This email address is already registered to "${dup.counsellor.name}".`,
          });
        } else {
          setError('loginEmail', {
            type: 'manual',
            message: `Login email "${resolvedLoginEmail}" is already linked to "${dup.counsellor.name}".`,
          });
        }
        return;
      }
    }

    if (values.enableLogin) {
      if (!counsellor?.account && trimmedPassword.length < 6) {
        setAccountError('Set an initial password of at least 6 characters for the login account.');
        return;
      }
      if (trimmedPassword.length > 0 && trimmedPassword.length < 6) {
        setAccountError('Password must be at least 6 characters.');
        return;
      }
    }

    setAccountError(null);

    const payload = {
      name: values.name.trim(),
      email: values.email.trim(),
      phone: values.phone.trim(),
      specialization: values.specialization.trim(),
      status: values.status,
      targetConversions: values.targetConversions,
      enableLogin: values.enableLogin,
      loginEmail: values.enableLogin ? resolvedLoginEmail : undefined,
      password: trimmedPassword || undefined,
      permissions: values.permissions,
    };

    try {
      if (counsellor) {
        await updateCounsellor(counsellor.id, payload);
        onSaved(`Updated employee profile for "${values.name}".`);
      } else {
        const created = await addCounsellor(payload);
        onSaved(
          created.account?.enabled
            ? `Added employee "${created.name}" with login account (${created.account.loginEmail}).`
            : `Added employee "${created.name}".`
        );
      }
      onOpenChange(false);
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : 'Unable to save employee.');
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) setAccountError(null);
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="sm:max-w-[680px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? 'Edit Employee Details' : 'Add Employee'}
          </DialogTitle>
          <DialogDescription>
            Manage employee contact details, service specialization, and individual CRM login credentials.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Full Name" htmlFor="cns-name" required error={errors.name?.message}>
              <Input id="cns-name" placeholder="Full name" {...register('name')} />
            </FormField>

            <FormField label="Email" htmlFor="cns-email" required error={errors.email?.message}>
              <Input
                id="cns-email"
                type="email"
                placeholder="employee@company.com"
                {...register('email')}
              />
              {duplicateMatch && duplicateMatch.matchedBy === 'email' && (
                <div className="mt-1.5 rounded-lg border border-amber-300 bg-amber-50/90 p-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="font-semibold">This email address is already registered.</p>
                      <p>
                        Existing employee: <strong>{duplicateMatch.counsellor.name}</strong> ·{' '}
                        {duplicateMatch.counsellor.email} ({duplicateMatch.counsellor.specialization})
                      </p>
                      {onOpenExistingCounsellor && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="mt-1 h-7 border-amber-300 bg-white text-xs dark:border-amber-700 dark:bg-slate-900"
                          onClick={() => {
                            onOpenChange(false);
                            onOpenExistingCounsellor(duplicateMatch.counsellor);
                          }}
                        >
                          <ExternalLink className="h-3 w-3" />
                          View Existing Employee
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </FormField>

            <FormField label="Phone" htmlFor="cns-phone" required error={errors.phone?.message}>
              <Input
                    id="cns-phone"
                    placeholder="Phone number"
                    {...register('phone', {
                      onChange: () => {
                        if (accountError) setAccountError(null);
                      },
                    })}
                  />
              {duplicateMatch && duplicateMatch.matchedBy === 'phone' && (
                <div className="mt-1.5 rounded-lg border border-amber-300 bg-amber-50/90 p-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="font-semibold">This phone number is already registered.</p>
                      <p>
                        Existing employee: <strong>{duplicateMatch.counsellor.name}</strong> ·{' '}
                        {duplicateMatch.counsellor.phone} ({duplicateMatch.counsellor.specialization})
                      </p>
                      {onOpenExistingCounsellor && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="mt-1 h-7 border-amber-300 bg-white text-xs dark:border-amber-700 dark:bg-slate-900"
                          onClick={() => {
                            onOpenChange(false);
                            onOpenExistingCounsellor(duplicateMatch.counsellor);
                          }}
                        >
                          <ExternalLink className="h-3 w-3" />
                          View Existing Employee
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </FormField>

            <FormField label="Status" required error={errors.status?.message}>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select status" />
                    </SelectTrigger>
                    <SelectContent>
                      {COUNSELLOR_STATUSES.map((s) => (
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

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Specialization"
              htmlFor="cns-spec"
              required
              error={errors.specialization?.message}
            >
              <Input
                id="cns-spec"
                placeholder="e.g. Canada Express Entry & PNP"
                {...register('specialization')}
              />
            </FormField>

            <FormField
              label="Quarterly Conversion Target"
              htmlFor="cns-target"
              required
              error={errors.targetConversions?.message}
            >
              <Input
                id="cns-target"
                type="number"
                min={1}
                max={200}
                {...register('targetConversions', { valueAsNumber: true })}
              />
            </FormField>
          </div>

          {/* Individual Login Account Section */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#0258B6] dark:text-sky-400" />
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                  Individual Employee Login Account
                </span>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-[#0258B6] focus:ring-sky-500 dark:border-slate-700 dark:bg-slate-900"
                  {...register('enableLogin')}
                />
                <span>{counsellor?.account ? 'Access Enabled' : 'Create Login'}</span>
              </label>
            </div>

            {enableLogin ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Login Email" htmlFor="cns-login-email" error={errors.loginEmail?.message}>
                  <Input
                    id="cns-login-email"
                    type="email"
                    placeholder="Defaults to employee email"
                    {...register('loginEmail', {
                      onChange: () => {
                        if (accountError) setAccountError(null);
                      },
                    })}
                  />
                </FormField>
                <FormField
                  label={counsellor?.account ? 'Reset Password (Optional)' : 'Password'}
                  htmlFor="cns-login-pass"
                  required={!counsellor?.account}
                >
                  <PasswordInput
                    key={open ? (counsellor?.id ?? 'new') : 'closed'}
                    id="cns-login-pass"
                    autoComplete="new-password"
                    placeholder={
                      counsellor?.account ? 'Leave blank to keep existing' : 'Min 6 characters'
                    }
                    {...register('password', {
                      onChange: () => {
                        if (accountError) setAccountError(null);
                      },
                    })}
                  />
                </FormField>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No portal login enabled. Leads and clients can still be assigned for Admin tracking.
              </p>
            )}

            {selectedStatus === 'Inactive' && (
              <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                Setting status to Inactive automatically deactivates login access while preserving
                existing assignment history.
              </p>
            )}

            {accountError && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {accountError}
              </p>
            )}
          </div>

          {/* Module Permissions Section */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#0258B6] dark:text-sky-400" />
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                Module &amp; Feature Permissions
              </span>
            </div>
            <Controller
              control={control}
              name="permissions"
              render={({ field }) => (
                <PermissionMatrixEditor
                  value={field.value}
                  onChange={field.onChange}
                  globalAvailability={globalModuleAvailability}
                  compact
                />
              )}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting || isDuplicateCollision}>
              {isEditing ? 'Save Changes' : 'Add Employee'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
