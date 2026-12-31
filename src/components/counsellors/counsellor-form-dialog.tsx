'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertTriangle, KeyRound, ShieldCheck } from 'lucide-react';
import type { Counsellor, CounsellorStatus } from '@/types';
import { COUNSELLOR_STATUSES } from '@/lib/constants';
import {
  DEFAULT_EMPLOYEE_PERMISSIONS,
  normalizeEmployeePermissions,
} from '@/lib/permissions';
import {
  DEFAULT_PHONE_COUNTRY,
  detectPhoneCountry,
  toE164PhoneNumber,
  validateInternationalPhone,
  type CountryCode,
} from '@/lib/phone';
import {
  findDuplicateCounsellor,
  isValidOptionalEmail,
  isValidOptionalTextNoWhitespaceOnly,
  isValidPersonName,
  normalizeEmail,
  normalizePhoneNumber,
} from '@/lib/followup-analytics';
import {
  checkRemoteEmployeeDuplicate,
  formatContactDuplicateError,
  type RemoteEmployeeDuplicateMatch,
} from '@/lib/contact-duplicate-rpc';
import { createClient } from '@/lib/supabase/client';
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
import { InternationalPhoneInput } from '@/components/shared/international-phone-input';
import {
  DuplicateContactAlert,
  DuplicateSummaryBanner,
  type DuplicateSummaryEntry,
} from '@/components/shared/duplicate-contact-alert';
import { PermissionMatrixEditor } from '@/components/shared/permission-matrix-editor';

function buildCounsellorSchema(
  existingCounsellor?: Counsellor | null,
  selectedPhoneCountry: CountryCode = DEFAULT_PHONE_COUNTRY
) {
  const requiresInitialPassword = !existingCounsellor?.account;
  return z
    .object({
      name: z.string().trim().min(2, 'Employee name is required'),
      email: z.string().trim().email('Enter a valid email address'),
      phone: z.string().min(1, 'Phone number is required.'),
      specialization: z.string().trim().min(2, 'Specialization is required'),
      status: z.enum(COUNSELLOR_STATUSES as [CounsellorStatus, ...CounsellorStatus[]]),
      targetConversions: z.string().trim().min(1, 'Conversion target is required'),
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
    })
    .superRefine((data, ctx) => {
      if (!isValidPersonName(data.name)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            'Employee name may contain only letters, spaces, hyphens (-), and apostrophes (\').',
          path: ['name'],
        });
      }

      const phoneError = validateInternationalPhone(data.phone, selectedPhoneCountry);
      if (phoneError) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: phoneError,
          path: ['phone'],
        });
      }

      if (!isValidOptionalTextNoWhitespaceOnly(data.specialization)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Specialization cannot contain only spaces.',
          path: ['specialization'],
        });
      }

      const targetNum = Number(data.targetConversions);
      if (
        !/^\d+$/.test(data.targetConversions) ||
        Number.isNaN(targetNum) ||
        targetNum < 1 ||
        targetNum > 200
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Enter a whole number between 1 and 200.',
          path: ['targetConversions'],
        });
      }

      if (data.enableLogin) {
        const rawPwd = data.password ?? '';
        const trimmedPwd = rawPwd.trim();
        if (rawPwd.length > 0 && trimmedPwd.length === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Password cannot contain only spaces.',
            path: ['password'],
          });
        } else if (requiresInitialPassword && trimmedPwd.length < 6) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Set an initial password of at least 6 characters.',
            path: ['password'],
          });
        } else if (trimmedPwd.length > 0 && trimmedPwd.length < 6) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Password must be at least 6 characters.',
            path: ['password'],
          });
        }
      }
    });
}

type CounsellorFormValues = z.infer<ReturnType<typeof buildCounsellorSchema>>;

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
  const supabase = useMemo(() => createClient(), []);
  const formInstanceKey = `${open ? 'open' : 'closed'}:${counsellor?.id ?? 'new'}`;
  const [phoneCountryState, setPhoneCountryState] = useState<{
    key: string;
    country: CountryCode;
  }>({ key: '', country: DEFAULT_PHONE_COUNTRY });
  const phoneCountry =
    phoneCountryState.key === formInstanceKey
      ? phoneCountryState.country
      : detectPhoneCountry(counsellor?.phone, DEFAULT_PHONE_COUNTRY);
  const setPhoneCountry = (country: CountryCode) =>
    setPhoneCountryState({ key: formInstanceKey, country });
  const counsellorSchema = useMemo(
    () => buildCounsellorSchema(counsellor, phoneCountry),
    [counsellor, phoneCountry]
  );
  const [accountError, setAccountError] = useState<string | null>(null);
  const [remoteEmailState, setRemoteEmailState] = useState<{
    key: string;
    match: RemoteEmployeeDuplicateMatch | null;
  } | null>(null);
  const [remoteLoginEmailState, setRemoteLoginEmailState] = useState<{
    key: string;
    match: RemoteEmployeeDuplicateMatch | null;
  } | null>(null);
  const [remotePhoneState, setRemotePhoneState] = useState<{
    key: string;
    match: RemoteEmployeeDuplicateMatch | null;
  } | null>(null);
  const [checkedRemoteKey, setCheckedRemoteKey] = useState<string>('');

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    clearErrors,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<CounsellorFormValues>({
    resolver: zodResolver(counsellorSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      specialization: '',
      status: 'Active',
      targetConversions: '',
      enableLogin: true,
      loginEmail: '',
      password: '',
      permissions: normalizeEmployeePermissions(DEFAULT_EMPLOYEE_PERMISSIONS, true),
    },
  });

  const watchedName = useWatch({ control, name: 'name' });
  const enableLogin = useWatch({ control, name: 'enableLogin' });
  const selectedStatus = useWatch({ control, name: 'status' });
  const watchedEmail = useWatch({ control, name: 'email' });
  const watchedPhone = useWatch({ control, name: 'phone' });
  const watchedSpec = useWatch({ control, name: 'specialization' });
  const watchedTarget = useWatch({ control, name: 'targetConversions' });
  const watchedLoginEmail = useWatch({ control, name: 'loginEmail' });
  const watchedPassword = useWatch({ control, name: 'password' });

  const localDuplicateDetails = useMemo(() => {
    const normPhone = normalizePhoneNumber(watchedPhone ?? '');
    const normEmail = normalizeEmail(watchedEmail);
    const normLogin = enableLogin ? normalizeEmail(watchedLoginEmail || watchedEmail) : '';

    const emailChanged = !counsellor || normEmail !== normalizeEmail(counsellor.email);
    const phoneChanged =
      !counsellor || normPhone !== normalizePhoneNumber(counsellor.phone);
    const prevLogin = counsellor
      ? normalizeEmail(counsellor.account?.loginEmail || counsellor.email)
      : '';
    const loginChanged = Boolean(normLogin) && (!counsellor || normLogin !== prevLogin);

    let emailMatch: Counsellor | null = null;
    let loginEmailMatch: Counsellor | null = null;
    let phoneMatch: Counsellor | null = null;

    for (const c of counsellors) {
      if (counsellor?.id && c.id === counsellor.id) continue;
      const empEmail = normalizeEmail(c.email);
      const empLogin = normalizeEmail(c.account?.loginEmail);
      const empPhone = normalizePhoneNumber(c.phone);

      if (emailChanged && normEmail && !emailMatch && (empEmail === normEmail || empLogin === normEmail)) {
        emailMatch = c;
      }
      if (
        loginChanged &&
        normLogin &&
        !loginEmailMatch &&
        (empEmail === normLogin || empLogin === normLogin)
      ) {
        loginEmailMatch = c;
      }
      if (phoneChanged && normPhone.length >= 6 && !phoneMatch && empPhone === normPhone) {
        phoneMatch = c;
      }
    }

    return { emailMatch, loginEmailMatch, phoneMatch };
  }, [watchedPhone, watchedEmail, watchedLoginEmail, enableLogin, counsellors, counsellor]);

  const currentEmailKey = `${formInstanceKey}:${normalizeEmail(watchedEmail)}`;
  const currentLoginKey = `${formInstanceKey}:${enableLogin ? normalizeEmail(watchedLoginEmail || watchedEmail) : ''}`;
  const currentPhoneKey = `${formInstanceKey}:${normalizePhoneNumber(watchedPhone ?? '')}`;
  const remoteEmailMatch =
    remoteEmailState?.key === currentEmailKey ? remoteEmailState.match : null;
  const remoteLoginEmailMatch =
    remoteLoginEmailState?.key === currentLoginKey ? remoteLoginEmailState.match : null;
  const remotePhoneMatch =
    remotePhoneState?.key === currentPhoneKey ? remotePhoneState.match : null;

  const effectiveEmailMatch = localDuplicateDetails.emailMatch
    ? {
        entityType: 'Employee' as const,
        id: localDuplicateDetails.emailMatch.id,
        fullName: localDuplicateDetails.emailMatch.name,
        recordCode: localDuplicateDetails.emailMatch.account?.accountId ?? null,
        secondaryLabel: localDuplicateDetails.emailMatch.specialization,
      }
    : remoteEmailMatch
      ? {
          entityType: 'Employee' as const,
          id: remoteEmailMatch.id,
          fullName: remoteEmailMatch.fullName,
          recordCode: remoteEmailMatch.accountCode,
          secondaryLabel: remoteEmailMatch.specialization,
        }
      : null;

  const effectiveLoginEmailMatch = localDuplicateDetails.loginEmailMatch
    ? {
        entityType: 'Employee' as const,
        id: localDuplicateDetails.loginEmailMatch.id,
        fullName: localDuplicateDetails.loginEmailMatch.name,
        recordCode: localDuplicateDetails.loginEmailMatch.account?.accountId ?? null,
        secondaryLabel: localDuplicateDetails.loginEmailMatch.specialization,
      }
    : remoteLoginEmailMatch
      ? {
          entityType: 'Employee' as const,
          id: remoteLoginEmailMatch.id,
          fullName: remoteLoginEmailMatch.fullName,
          recordCode: remoteLoginEmailMatch.accountCode,
          secondaryLabel: remoteLoginEmailMatch.specialization,
        }
      : null;

  const effectivePhoneMatch = localDuplicateDetails.phoneMatch
    ? {
        entityType: 'Employee' as const,
        id: localDuplicateDetails.phoneMatch.id,
        fullName: localDuplicateDetails.phoneMatch.name,
        recordCode: localDuplicateDetails.phoneMatch.account?.accountId ?? null,
        secondaryLabel: localDuplicateDetails.phoneMatch.specialization,
      }
    : remotePhoneMatch
      ? {
          entityType: 'Employee' as const,
          id: remotePhoneMatch.id,
          fullName: remotePhoneMatch.fullName,
          recordCode: remotePhoneMatch.accountCode,
          secondaryLabel: remotePhoneMatch.specialization,
        }
      : null;

  const isDuplicateCollision = Boolean(
    effectiveEmailMatch || effectiveLoginEmailMatch || effectivePhoneMatch
  );

  const normEmailVal = normalizeEmail(watchedEmail);
  const normLoginVal = enableLogin ? normalizeEmail(watchedLoginEmail || watchedEmail) : '';
  const normPhoneVal = normalizePhoneNumber(watchedPhone ?? '');
  const queryEmail =
    normEmailVal &&
    (!counsellor || normEmailVal !== normalizeEmail(counsellor.email)) &&
    !localDuplicateDetails.emailMatch
      ? watchedEmail
      : undefined;
  const queryLoginEmail =
    normLoginVal &&
    (!counsellor ||
      normLoginVal !== normalizeEmail(counsellor.account?.loginEmail || counsellor.email)) &&
      !localDuplicateDetails.loginEmailMatch
      ? normLoginVal
      : undefined;
  const queryPhone =
    normPhoneVal.length >= 6 &&
    (!counsellor || normPhoneVal !== normalizePhoneNumber(counsellor.phone)) &&
    !localDuplicateDetails.phoneMatch
      ? watchedPhone
      : undefined;
  const currentRemoteCheckKey =
    open && (queryEmail || queryLoginEmail || queryPhone)
      ? `${currentEmailKey}:${currentLoginKey}:${currentPhoneKey}`
      : '';
  const isCheckingDuplicates = Boolean(
    currentRemoteCheckKey && checkedRemoteKey !== currentRemoteCheckKey
  );

  useEffect(() => {
    if (!currentRemoteCheckKey) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void checkRemoteEmployeeDuplicate(supabase, {
        email: queryEmail,
        loginEmail: queryLoginEmail,
        phone: queryPhone,
        excludeCounsellorId: counsellor?.id,
      }).then((res) => {
        if (cancelled) return;
        if (res.emailMatch) {
          setRemoteEmailState({ key: currentEmailKey, match: res.emailMatch });
        }
        if (res.loginEmailMatch) {
          setRemoteLoginEmailState({ key: currentLoginKey, match: res.loginEmailMatch });
        }
        if (res.phoneMatch) {
          setRemotePhoneState({ key: currentPhoneKey, match: res.phoneMatch });
        }
        setCheckedRemoteKey(currentRemoteCheckKey);
      });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    currentRemoteCheckKey,
    queryEmail,
    queryLoginEmail,
    queryPhone,
    counsellor?.id,
    supabase,
    currentEmailKey,
    currentLoginKey,
    currentPhoneKey,
  ]);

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
        targetConversions: String(counsellor.targetConversions ?? ''),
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
        targetConversions: '',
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
            message: formatContactDuplicateError('phone', {
              entityType: 'Employee',
              fullName: dup.counsellor.name,
              id: dup.counsellor.id,
              clientCode: dup.counsellor.account?.accountId ?? null,
            }),
          });
        } else if (dup.matchedBy === 'email') {
          setError('email', {
            type: 'manual',
            message: formatContactDuplicateError('email', {
              entityType: 'Employee',
              fullName: dup.counsellor.name,
              id: dup.counsellor.id,
              clientCode: dup.counsellor.account?.accountId ?? null,
            }),
          });
        } else {
          setError('loginEmail', {
            type: 'manual',
            message: formatContactDuplicateError('loginEmail', {
              entityType: 'Employee',
              fullName: dup.counsellor.name,
              id: dup.counsellor.id,
              clientCode: dup.counsellor.account?.accountId ?? null,
            }),
          });
        }
        return;
      }
    }

    const remoteDup = await checkRemoteEmployeeDuplicate(supabase, {
      email:
        !counsellor || normalizeEmail(values.email) !== normalizeEmail(counsellor.email)
          ? values.email
          : undefined,
      loginEmail:
        values.enableLogin &&
        (!counsellor ||
          resolvedLoginEmail !==
            normalizeEmail(counsellor.account?.loginEmail || counsellor.email))
          ? resolvedLoginEmail
          : undefined,
      phone:
        !counsellor ||
        normalizePhoneNumber(values.phone) !== normalizePhoneNumber(counsellor.phone)
          ? values.phone
          : undefined,
      excludeCounsellorId: counsellor?.id,
    });
    if (remoteDup.emailMatch || remoteDup.loginEmailMatch || remoteDup.phoneMatch) {
      if (remoteDup.emailMatch) {
        setRemoteEmailState({ key: currentEmailKey, match: remoteDup.emailMatch });
        setError('email', {
          type: 'manual',
          message: formatContactDuplicateError('email', remoteDup.emailMatch),
        });
      }
      if (remoteDup.loginEmailMatch) {
        setRemoteLoginEmailState({ key: currentLoginKey, match: remoteDup.loginEmailMatch });
        setError('loginEmail', {
          type: 'manual',
          message: formatContactDuplicateError('loginEmail', remoteDup.loginEmailMatch),
        });
      }
      if (remoteDup.phoneMatch) {
        setRemotePhoneState({ key: currentPhoneKey, match: remoteDup.phoneMatch });
        setError('phone', {
          type: 'manual',
          message: formatContactDuplicateError('phone', remoteDup.phoneMatch),
        });
      }
      return;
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
      phone: toE164PhoneNumber(values.phone.trim(), phoneCountry),
      specialization: values.specialization.trim(),
      status: values.status,
      targetConversions: Number(values.targetConversions),
      enableLogin: values.enableLogin,
      loginEmail: values.enableLogin ? resolvedLoginEmail : undefined,
      password: trimmedPassword || undefined,
      permissions: values.permissions,
    };

    try {
      if (counsellor) {
        await updateCounsellor(counsellor.id, payload);
        onSaved(`Updated employee profile for "${values.name.trim()}".`);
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

  const areMandatoryFieldsValid = useMemo(() => {
    if (!isValidPersonName(watchedName)) return false;
    const trimmedEmail = normalizeEmail(watchedEmail);
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) return false;
    if (validateInternationalPhone(watchedPhone ?? '', phoneCountry) !== null) return false;
    if ((watchedSpec ?? '').trim().length < 2) return false;
    if (!selectedStatus) return false;
    const targetTrimmed = (watchedTarget ?? '').trim();
    const targetNum = Number(targetTrimmed);
    if (!/^\d+$/.test(targetTrimmed) || targetNum < 1 || targetNum > 200) return false;
    if (enableLogin) {
      if (watchedLoginEmail?.trim() && !isValidOptionalEmail(watchedLoginEmail)) return false;
      const rawPwd = watchedPassword ?? '';
      const trimmedPwd = rawPwd.trim();
      if (rawPwd.length > 0 && trimmedPwd.length === 0) return false;
      if (!counsellor?.account && trimmedPwd.length < 6) return false;
      if (trimmedPwd.length > 0 && trimmedPwd.length < 6) return false;
    }
    return true;
  }, [
    watchedName,
    watchedEmail,
    watchedPhone,
    phoneCountry,
    watchedSpec,
    selectedStatus,
    watchedTarget,
    enableLogin,
    watchedLoginEmail,
    watchedPassword,
    counsellor?.account,
  ]);

  const handleViewDuplicateEmployee = (match: DuplicateSummaryEntry) => {
    if (!match.id || !onOpenExistingCounsellor) return;
    const found = counsellors.find((c) => c.id === match.id);
    if (found) {
      onOpenChange(false);
      onOpenExistingCounsellor(found);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          setAccountError(null);
          setPhoneCountryState({ key: '', country: DEFAULT_PHONE_COUNTRY });
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        preventOutsideClose
        className="sm:max-w-[680px] max-h-[90vh] overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle>
            {isEditing ? 'Edit Employee Details' : 'Add Employee'}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Update employee contact details, service specialization, and login credentials.'
              : 'Add employee details and assign the appropriate permissions.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {accountError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-900"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{accountError}</span>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Full Name" htmlFor="cns-name" required error={errors.name?.message}>
              <Input
                id="cns-name"
                placeholder="Full name"
                {...register('name', {
                  onChange: () => {
                    void trigger('name');
                  },
                })}
              />
            </FormField>

            <FormField label="Email" htmlFor="cns-email" required error={errors.email?.message}>
              <Input
                id="cns-email"
                type="email"
                placeholder="employee@company.com"
                {...register('email', {
                  onChange: () => {
                    void trigger('email');
                  },
                })}
              />
              {effectiveEmailMatch && (
                <DuplicateContactAlert
                  field="email"
                  entityType="Employee"
                  fullName={effectiveEmailMatch.fullName}
                  recordId={effectiveEmailMatch.id}
                  recordCode={effectiveEmailMatch.recordCode}
                  secondaryLabel={effectiveEmailMatch.secondaryLabel}
                  onView={
                    effectiveEmailMatch.id && onOpenExistingCounsellor
                      ? () =>
                          handleViewDuplicateEmployee({
                            entityType: 'Employee',
                            id: effectiveEmailMatch.id,
                            fullName: effectiveEmailMatch.fullName,
                            recordCode: effectiveEmailMatch.recordCode,
                          })
                      : undefined
                  }
                />
              )}
            </FormField>

            <FormField label="Phone" htmlFor="cns-phone" required error={errors.phone?.message}>
              <Controller
                control={control}
                name="phone"
                render={({ field }) => (
                  <InternationalPhoneInput
                    id="cns-phone"
                    value={field.value ?? ''}
                    country={phoneCountry}
                    onCountryChange={(nextCountry) => {
                      setPhoneCountry(nextCountry);
                      if ((field.value ?? '').trim()) {
                        window.setTimeout(() => void trigger('phone'), 0);
                      }
                    }}
                    hasError={Boolean(errors.phone)}
                    onChange={(nextVal) => {
                      field.onChange(nextVal);
                      if (accountError) setAccountError(null);
                      void trigger('phone');
                    }}
                    onBlur={field.onBlur}
                  />
                )}
              />
              {effectivePhoneMatch && (
                <DuplicateContactAlert
                  field="phone"
                  entityType="Employee"
                  fullName={effectivePhoneMatch.fullName}
                  recordId={effectivePhoneMatch.id}
                  recordCode={effectivePhoneMatch.recordCode}
                  secondaryLabel={effectivePhoneMatch.secondaryLabel}
                  onView={
                    effectivePhoneMatch.id && onOpenExistingCounsellor
                      ? () =>
                          handleViewDuplicateEmployee({
                            entityType: 'Employee',
                            id: effectivePhoneMatch.id,
                            fullName: effectivePhoneMatch.fullName,
                            recordCode: effectivePhoneMatch.recordCode,
                          })
                      : undefined
                  }
                />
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
                {...register('specialization', {
                  onChange: () => {
                    void trigger('specialization');
                  },
                })}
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
                placeholder="e.g. 12"
                {...register('targetConversions', {
                  onChange: () => {
                    void trigger('targetConversions');
                  },
                })}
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
                  {effectiveLoginEmailMatch && (
                    <DuplicateContactAlert
                      field="loginEmail"
                      entityType="Employee"
                      fullName={effectiveLoginEmailMatch.fullName}
                      recordId={effectiveLoginEmailMatch.id}
                      recordCode={effectiveLoginEmailMatch.recordCode}
                      secondaryLabel={effectiveLoginEmailMatch.secondaryLabel}
                      onView={
                        effectiveLoginEmailMatch.id && onOpenExistingCounsellor
                          ? () =>
                              handleViewDuplicateEmployee({
                                entityType: 'Employee',
                                id: effectiveLoginEmailMatch.id,
                                fullName: effectiveLoginEmailMatch.fullName,
                                recordCode: effectiveLoginEmailMatch.recordCode,
                              })
                          : undefined
                      }
                    />
                  )}
                </FormField>
                <FormField
                  label={counsellor?.account ? 'Reset Password (Optional)' : 'Password'}
                  htmlFor="cns-login-pass"
                  required={!counsellor?.account}
                  error={errors.password?.message}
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
                        void trigger('password');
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

          <DuplicateSummaryBanner
            emailMatch={effectiveEmailMatch}
            loginEmailMatch={effectiveLoginEmailMatch}
            phoneMatch={effectivePhoneMatch}
            onViewMatch={handleViewDuplicateEmployee}
          />

          {isCheckingDuplicates && (
            <p className="text-[11px] text-slate-500">
              Checking existing Employees for duplicates...
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setAccountError(null);
                setPhoneCountryState({ key: '', country: DEFAULT_PHONE_COUNTRY });
                onOpenChange(false);
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                isSubmitting ||
                isDuplicateCollision ||
                isCheckingDuplicates ||
                !areMandatoryFieldsValid
              }
            >
              {isCheckingDuplicates
                ? 'Checking...'
                : isEditing
                  ? 'Save Changes'
                  : 'Add Employee'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
