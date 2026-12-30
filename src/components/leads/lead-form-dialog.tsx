'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle } from 'lucide-react';
import { useForm, Controller, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type {
  ImmigrationServiceCategory,
  Lead,
  LeadSource,
  LeadStage,
  LeadStatus,
  LostReason,
  ServiceSpecificDetails,
} from '@/types';
import {
  ALLOWED_STAGE_TRANSITIONS,
  EXPERIENCE_LEVELS,
  IMMIGRATION_SERVICES,
  LEAD_SOURCES,
  LEAD_STAGES,
  LEAD_STATUSES,
  LOST_REASONS,
  QUALIFICATION_LEVELS,
  VISA_TYPES,
  formatLeadStatusLabel,
} from '@/lib/constants';
import {
  PHONE_VALIDATION_MESSAGE,
  findCrossEntityContactDuplicates,
  isTodayOrFutureDate,
  isTodayOrPastDate,
  isValidDateString,
  isValidNonZeroTime,
  isValidOptionalAge,
  isValidOptionalCity,
  isValidOptionalEmail,
  isValidOptionalTextNoWhitespaceOnly,
  isValidPersonName,
  isValidPhoneNumber,
  normalizeEmail,
  normalizePhoneNumber,
  parseTimeTo24Hour,
  toLocalDateISO,
} from '@/lib/followup-analytics';
import {
  checkRemoteContactDuplicate,
  formatContactDuplicateError,
  type RemoteContactDuplicateMatch,
} from '@/lib/contact-duplicate-rpc';
import { createClient } from '@/lib/supabase/client';
import {
  DuplicateContactAlert,
  DuplicateSummaryBanner,
  type DuplicateSummaryEntry,
} from '@/components/shared/duplicate-contact-alert';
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
import { CountrySelect } from '@/components/shared/country-select';
import { ServiceSpecificSection } from '@/components/shared/service-specific-fields';
import { TimePickerInput } from '@/components/shared/time-picker-input';

const VALID_LEAD_STAGE_SET = new Set<string>([
  'New',
  'Contacted',
  'Interested',
  'Documents Pending',
  'Payment Pending',
  'Converted',
  'Lost',
]);

function buildLeadSchema(existingLead?: Lead | null) {
  const isEditing = Boolean(existingLead);
  return z
    .object({
      fullName: z.string().trim().min(2, 'Full name is required'),
      email: z
        .string()
        .trim()
        .refine(isValidOptionalEmail, 'Enter a valid email address')
        .optional(),
      phone: z
        .string()
        .min(1, PHONE_VALIDATION_MESSAGE)
        .refine(isValidPhoneNumber, PHONE_VALIDATION_MESSAGE),
      currentCity: z.string().optional(),
      age: z.string().optional(),
      experienceLevel: z.string().optional(),
      highestQualification: z.string().optional(),
      interestedDestination: z.string().trim().min(2, 'Destination is required'),
      interestedVisaType: z.string().trim().min(2, 'Visa category is required'),
      serviceCategory: z.string().optional(),
      serviceSubcategory: z.string().optional(),
      serviceDetails: z.record(z.string(), z.string().optional()).optional(),
      source: z.string().optional(),
      referralName: z.string().optional(),
      partnerAgencyName: z.string().optional(),
      assignedCounsellorId: z.string().min(1, 'Assigned employee is required'),
      stage: z.string().min(1, 'Lead stage is required'),
      status: z.string().optional(),
      nextFollowUpAt: z.string().optional(),
      nextFollowUpTime: z.string().optional(),
      lostReason: z.string().optional(),
      lostReasonNotes: z.string().optional(),
      createdDate: z.string().optional(),
      lastContactDate: z.string().optional(),
      negotiationNotes: z.string().optional(),
      notes: z.string().optional(),
    })
    .superRefine((data, ctx) => {
      const fullNameChanged =
        !isEditing || data.fullName.trim() !== (existingLead?.fullName ?? '').trim();
      if (fullNameChanged && !isValidPersonName(data.fullName)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            'Full name may contain only letters, spaces, hyphens (-), and apostrophes (\').',
          path: ['fullName'],
        });
      }

      const cityChanged =
        !isEditing || (data.currentCity ?? '') !== (existingLead?.currentCity ?? '');
      if (data.currentCity !== undefined && data.currentCity !== '') {
        if (data.currentCity.trim().length === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Current city cannot contain only spaces.',
            path: ['currentCity'],
          });
        } else if (cityChanged && !isValidOptionalCity(data.currentCity)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message:
              'Enter a valid city name without numbers or invalid special characters.',
            path: ['currentCity'],
          });
        }
      }

      if (!isValidOptionalTextNoWhitespaceOnly(data.highestQualification)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Qualification cannot contain only spaces.',
          path: ['highestQualification'],
        });
      }

      if (!isValidOptionalTextNoWhitespaceOnly(data.referralName)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Referral name cannot contain only spaces.',
          path: ['referralName'],
        });
      }

      if (!isValidOptionalTextNoWhitespaceOnly(data.partnerAgencyName)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Partner agency name cannot contain only spaces.',
          path: ['partnerAgencyName'],
        });
      }

      if (!data.assignedCounsellorId || data.assignedCounsellorId === 'UNASSIGNED') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Assigned employee is required.',
          path: ['assignedCounsellorId'],
        });
      }

      if (!data.stage || !VALID_LEAD_STAGE_SET.has(data.stage)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Lead stage is required.',
          path: ['stage'],
        });
      }

      if (data.status && !LEAD_STATUSES.includes(data.status as LeadStatus)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Select a valid lead status.',
          path: ['status'],
        });
      }

      const isTerminal = data.stage === 'Converted' || data.stage === 'Lost';
      if (!isTerminal) {
        const nextDate = data.nextFollowUpAt?.trim() ?? '';
        if (!nextDate) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Next follow-up date is required.',
            path: ['nextFollowUpAt'],
          });
        } else if (!isValidDateString(nextDate)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Enter a valid next follow-up date.',
            path: ['nextFollowUpAt'],
          });
        } else if (
          (!isEditing || nextDate !== (existingLead?.nextFollowUpAt ?? '')) &&
          !isTodayOrFutureDate(nextDate)
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Next follow-up date must be today or a future date.',
            path: ['nextFollowUpAt'],
          });
        }

        const nextTime = data.nextFollowUpTime?.trim() ?? '';
        if (!nextTime) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Next follow-up time is required.',
            path: ['nextFollowUpTime'],
          });
        } else if (!isValidNonZeroTime(nextTime)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Enter a valid non-zero follow-up time.',
            path: ['nextFollowUpTime'],
          });
        }
      }

      if (data.createdDate?.trim() && !isValidDateString(data.createdDate.trim())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Enter a valid created date.',
          path: ['createdDate'],
        });
      }

      if (data.lastContactDate?.trim()) {
        if (!isValidDateString(data.lastContactDate.trim())) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Enter a valid last contact date.',
            path: ['lastContactDate'],
          });
        } else if (!isTodayOrPastDate(data.lastContactDate.trim())) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Last contact date cannot be in the future.',
            path: ['lastContactDate'],
          });
        }
      }

      if (
        !isValidOptionalAge(data.age) &&
        (!isEditing || (data.age ?? '') !== (existingLead?.age !== undefined ? String(existingLead.age) : ''))
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Age must be a whole number between 16 and 100.',
          path: ['age'],
        });
      }

      if (!isValidOptionalTextNoWhitespaceOnly(data.negotiationNotes)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Negotiation notes cannot contain only spaces.',
          path: ['negotiationNotes'],
        });
      }

      if (!isValidOptionalTextNoWhitespaceOnly(data.notes)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'General notes cannot contain only spaces.',
          path: ['notes'],
        });
      }

      if (data.stage === 'Lost') {
        if (!data.lostReason?.trim()) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Lost reason is required when stage is Lost.',
            path: ['lostReason'],
          });
        }
        if (
          data.lostReason === 'Other' &&
          (!data.lostReasonNotes || data.lostReasonNotes.trim().length < 3)
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Please provide an explanation when selecting Other.',
            path: ['lostReasonNotes'],
          });
        }
      }
    });
}

type LeadFormValues = z.infer<ReturnType<typeof buildLeadSchema>>;

interface LeadFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lead?: Lead | null;
  onSaved: (message: string) => void;
  onOpenExistingLead?: (lead: Lead) => void;
}

const QUALIFICATION_LIST = QUALIFICATION_LEVELS as readonly string[];

export function LeadFormDialog({
  open,
  onOpenChange,
  lead,
  onSaved,
  onOpenExistingLead,
}: LeadFormDialogProps) {
  const {
    leads,
    customers,
    counsellors,
    settings,
    permissions,
    currentCounsellor,
    addLead,
    updateLead,
    markLeadAsLost,
    getCounsellorName,
  } = useCRM();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [submitErrorState, setSubmitErrorState] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const [remoteEmailState, setRemoteEmailState] = useState<{
    key: string;
    match: RemoteContactDuplicateMatch | null;
  } | null>(null);
  const [remotePhoneState, setRemotePhoneState] = useState<{
    key: string;
    match: RemoteContactDuplicateMatch | null;
  } | null>(null);
  const [checkedRemoteKey, setCheckedRemoteKey] = useState<string>('');
  const isEditing = Boolean(lead);
  const formInstanceKey = `${open ? 'open' : 'closed'}:${lead?.id ?? 'new'}`;
  const [customQualState, setCustomQualState] = useState<{
    key: string;
    enabled: boolean;
  }>({ key: '', enabled: false });
  const customQualMode =
    customQualState.key === formInstanceKey
      ? customQualState.enabled
      : Boolean(
          lead?.highestQualification &&
            !QUALIFICATION_LIST.includes(lead.highestQualification)
        );
  const setCustomQualMode = (enabled: boolean) =>
    setCustomQualState({ key: formInstanceKey, enabled });

  const schema = useMemo(() => buildLeadSchema(lead), [lead]);

  const activeCounsellors = useMemo(
    () => counsellors.filter((c) => c.status === 'Active'),
    [counsellors]
  );

  const selectableCounsellors = useMemo(() => {
    if (!lead?.assignedCounsellorId) return activeCounsellors;
    const assigned = counsellors.find((c) => c.id === lead.assignedCounsellorId);
    if (!assigned || assigned.status === 'Active') return activeCounsellors;
    return [assigned, ...activeCounsellors];
  }, [activeCounsellors, counsellors, lead]);

  const availableServices = useMemo(() => {
    const enabled = settings.serviceCatalog?.filter((s) => s.enabled).map((s) => s.name);
    return enabled && enabled.length > 0 ? enabled : IMMIGRATION_SERVICES;
  }, [settings.serviceCatalog]);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    clearErrors,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<LeadFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      currentCity: '',
      age: '',
      experienceLevel: '',
      highestQualification: '',
      interestedDestination: '',
      interestedVisaType: '',
      serviceCategory: '',
      serviceSubcategory: '',
      serviceDetails: {},
      source: '',
      referralName: '',
      partnerAgencyName: '',
      assignedCounsellorId: '',
      stage: '',
      status: '',
      nextFollowUpAt: '',
      nextFollowUpTime: '',
      lostReason: '',
      lostReasonNotes: '',
      createdDate: '',
      lastContactDate: '',
      negotiationNotes: '',
      notes: '',
    },
  });

  const watchedEmail = useWatch({ control, name: 'email' });
  const watchedPhone = useWatch({ control, name: 'phone' });
  const watchedStage = useWatch({ control, name: 'stage' });
  const watchedLostReason = useWatch({ control, name: 'lostReason' });
  const watchedSource = useWatch({ control, name: 'source' });
  const watchedQual = useWatch({ control, name: 'highestQualification' });
  const watchedServiceCategory = useWatch({ control, name: 'serviceCategory' });
  const watchedSubcategory = useWatch({ control, name: 'serviceSubcategory' });
  const watchedServiceDetails = useWatch({ control, name: 'serviceDetails' });

  const localDuplicates = useMemo(
    () =>
      findCrossEntityContactDuplicates(
        { email: watchedEmail, phone: watchedPhone },
        leads,
        customers,
        {
          excludeLeadId: lead?.id,
          excludeCustomerId: lead?.convertedCustomerId || undefined,
        }
      ),
    [watchedEmail, watchedPhone, leads, customers, lead?.id, lead?.convertedCustomerId]
  );

  const emailCollision = useMemo(() => {
    if (!localDuplicates.emailMatch) return null;
    if (lead && normalizeEmail(watchedEmail) === normalizeEmail(lead.email)) {
      return null;
    }
    return localDuplicates.emailMatch;
  }, [localDuplicates.emailMatch, lead, watchedEmail]);

  const phoneCollision = useMemo(() => {
    if (!localDuplicates.phoneMatch) return null;
    if (lead && normalizePhoneNumber(watchedPhone ?? '') === normalizePhoneNumber(lead.phone)) {
      return null;
    }
    return localDuplicates.phoneMatch;
  }, [localDuplicates.phoneMatch, lead, watchedPhone]);

  const currentEmailKey = `${formInstanceKey}:${normalizeEmail(watchedEmail)}`;
  const currentPhoneKey = `${formInstanceKey}:${normalizePhoneNumber(watchedPhone ?? '')}`;
  const currentSubmitKey = `${currentEmailKey}:${normalizePhoneNumber(watchedPhone ?? '')}`;

  const submitError = submitErrorState?.key === currentSubmitKey ? submitErrorState.message : null;
  const remoteEmailMatch =
    remoteEmailState?.key === currentEmailKey ? remoteEmailState.match : null;
  const remotePhoneMatch =
    remotePhoneState?.key === currentPhoneKey ? remotePhoneState.match : null;

  const isDuplicateCollision = Boolean(
    emailCollision || phoneCollision || remoteEmailMatch || remotePhoneMatch
  );

  const normWatchedEmail = normalizeEmail(watchedEmail);
  const normWatchedPhone = normalizePhoneNumber(watchedPhone ?? '');
  const emailChangedForCheck =
    Boolean(normWatchedEmail) && (!lead || normWatchedEmail !== normalizeEmail(lead.email));
  const phoneChangedForCheck =
    normWatchedPhone.length >= 6 &&
    (!lead || normWatchedPhone !== normalizePhoneNumber(lead.phone));
  const queryEmailForRemote = emailChangedForCheck && !emailCollision ? watchedEmail : undefined;
  const queryPhoneForRemote = phoneChangedForCheck && !phoneCollision ? watchedPhone : undefined;
  const currentRemoteCheckKey =
    open && (queryEmailForRemote || queryPhoneForRemote)
      ? `${currentSubmitKey}:${Boolean(queryEmailForRemote)}:${Boolean(queryPhoneForRemote)}`
      : '';
  const isCheckingDuplicates = Boolean(
    currentRemoteCheckKey && checkedRemoteKey !== currentRemoteCheckKey
  );

  // Live cross-RLS check for Employees whose local state excludes other employees' leads/clients
  useEffect(() => {
    if (!currentRemoteCheckKey) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void checkRemoteContactDuplicate(supabase, {
        email: queryEmailForRemote,
        phone: queryPhoneForRemote,
        excludeLeadId: lead?.id,
        excludeCustomerId: lead?.convertedCustomerId || undefined,
      }).then((res) => {
        if (cancelled) return;
        if (res.emailMatch) {
          setRemoteEmailState({ key: currentEmailKey, match: res.emailMatch });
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
    queryEmailForRemote,
    queryPhoneForRemote,
    lead,
    supabase,
    currentEmailKey,
    currentPhoneKey,
  ]);

  useEffect(() => {
    if (errors.email?.type === 'manual') {
      clearErrors('email');
    }
  }, [watchedEmail, clearErrors, errors.email?.type]);

  useEffect(() => {
    if (errors.phone?.type === 'manual') {
      clearErrors('phone');
    }
  }, [watchedPhone, clearErrors, errors.phone?.type]);

  useEffect(() => {
    if (!open) return;
    if (lead) {
      const existingQual = lead.highestQualification ?? '';
      reset({
        fullName: lead.fullName,
        email: lead.email ?? '',
        phone: lead.phone,
        currentCity: lead.currentCity ?? '',
        age: lead.age !== undefined ? String(lead.age) : '',
        experienceLevel: lead.experienceLevel ?? '',
        highestQualification: existingQual,
        interestedDestination: lead.interestedDestination,
        interestedVisaType: lead.interestedVisaType,
        serviceCategory: lead.serviceCategory ?? '',
        serviceSubcategory: lead.serviceSubcategory ?? '',
        serviceDetails: (lead.serviceDetails ?? {}) as Record<string, string | undefined>,
        source: lead.source ?? '',
        referralName: lead.referralName ?? '',
        partnerAgencyName: lead.partnerAgencyName ?? '',
        assignedCounsellorId: lead.assignedCounsellorId || '',
        stage: lead.stage,
        status: lead.status ?? '',
        nextFollowUpAt: lead.nextFollowUpAt ?? '',
        nextFollowUpTime: lead.nextFollowUpTime ?? '',
        lostReason: lead.lostReason ?? '',
        lostReasonNotes: lead.lostReasonNotes ?? '',
        createdDate: lead.createdDate ?? '',
        lastContactDate: lead.lastContactDate ?? '',
        negotiationNotes: lead.negotiationNotes ?? '',
        notes: lead.notes ?? '',
      });
    } else {
      reset({
        fullName: '',
        email: '',
        phone: '',
        currentCity: '',
        age: '',
        experienceLevel: '',
        highestQualification: '',
        interestedDestination: '',
        interestedVisaType: '',
        serviceCategory: '',
        serviceSubcategory: '',
        serviceDetails: {},
        source: '',
        referralName: '',
        partnerAgencyName: '',
        assignedCounsellorId:
          !permissions.canAssignLeads && currentCounsellor ? currentCounsellor.id : '',
        stage: '',
        status: '',
        nextFollowUpAt: '',
        nextFollowUpTime: '',
        lostReason: '',
        lostReasonNotes: '',
        createdDate: '',
        lastContactDate: '',
        negotiationNotes: '',
        notes: '',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lead?.id, reset]);

  const onSubmit = async (values: LeadFormValues) => {
    const emailKeyAtSubmit = `${formInstanceKey}:${normalizeEmail(values.email)}`;
    const phoneKeyAtSubmit = `${formInstanceKey}:${normalizePhoneNumber(values.phone)}`;
    const submitKeyAtSubmit = `${emailKeyAtSubmit}:${normalizePhoneNumber(values.phone)}`;
    setSubmitErrorState(null);

    const checkEmail =
      Boolean(normalizeEmail(values.email)) &&
      (!lead || normalizeEmail(values.email) !== normalizeEmail(lead.email));
    const checkPhone =
      !lead || normalizePhoneNumber(values.phone) !== normalizePhoneNumber(lead.phone);

    if (checkEmail || checkPhone) {
      const localCheck = findCrossEntityContactDuplicates(
        {
          email: checkEmail ? values.email : undefined,
          phone: checkPhone ? values.phone : undefined,
        },
        leads,
        customers,
        {
          excludeLeadId: lead?.id,
          excludeCustomerId: lead?.convertedCustomerId || undefined,
        }
      );

      if (localCheck.emailMatch) {
        setError('email', {
          type: 'manual',
          message: formatContactDuplicateError('email', localCheck.emailMatch),
        });
      }
      if (localCheck.phoneMatch) {
        setError('phone', {
          type: 'manual',
          message: formatContactDuplicateError('phone', localCheck.phoneMatch),
        });
      }
      if (localCheck.emailMatch || localCheck.phoneMatch) {
        return;
      }

      const remoteCheck = await checkRemoteContactDuplicate(supabase, {
        email: checkEmail ? values.email : undefined,
        phone: checkPhone ? values.phone : undefined,
        excludeLeadId: lead?.id,
        excludeCustomerId: lead?.convertedCustomerId || undefined,
      });
      if (remoteCheck.emailMatch || remoteCheck.phoneMatch) {
        if (remoteCheck.emailMatch) {
          setRemoteEmailState({ key: emailKeyAtSubmit, match: remoteCheck.emailMatch });
          setError('email', {
            type: 'manual',
            message: formatContactDuplicateError('email', remoteCheck.emailMatch),
          });
        }
        if (remoteCheck.phoneMatch) {
          setRemotePhoneState({ key: phoneKeyAtSubmit, match: remoteCheck.phoneMatch });
          setError('phone', {
            type: 'manual',
            message: formatContactDuplicateError('phone', remoteCheck.phoneMatch),
          });
        }
        return;
      }
    }

    if (customQualMode && !values.highestQualification?.trim()) {
      setError('highestQualification', {
        type: 'manual',
        message: 'Please enter the custom highest qualification.',
      });
      return;
    }

    const parsedAge = values.age?.trim() ? Number(values.age.trim()) : undefined;
    const normalizedSource = (values.source?.trim() || undefined) as LeadSource | undefined;
    const validatedStage = values.stage as LeadStage;
    const isLostUpdate = isEditing && validatedStage === 'Lost' && lead?.stage !== 'Lost';
    const normalizedFollowUpTime = values.nextFollowUpTime?.trim()
      ? (parseTimeTo24Hour(values.nextFollowUpTime.trim()) ?? values.nextFollowUpTime.trim())
      : undefined;

    const payload = {
      fullName: values.fullName.trim(),
      email: values.email?.trim() ?? '',
      phone: values.phone.trim(),
      currentCity: values.currentCity?.trim() ?? '',
      interestedDestination: values.interestedDestination.trim(),
      interestedVisaType: values.interestedVisaType.trim(),
      age:
        parsedAge !== undefined && !Number.isNaN(parsedAge) && parsedAge >= 16 && parsedAge <= 100
          ? Math.round(parsedAge)
          : undefined,
      experienceLevel: values.experienceLevel?.trim() || undefined,
      highestQualification: values.highestQualification?.trim() || undefined,
      serviceCategory: (values.serviceCategory?.trim() || undefined) as
        | ImmigrationServiceCategory
        | undefined,
      serviceSubcategory: values.serviceSubcategory?.trim() || undefined,
      serviceDetails: (values.serviceDetails ?? {}) as ServiceSpecificDetails,
      source: normalizedSource,
      referralName:
        normalizedSource === 'Referral' ? values.referralName?.trim() || undefined : undefined,
      partnerAgencyName:
        normalizedSource === 'Partner Agency'
          ? values.partnerAgencyName?.trim() || undefined
          : undefined,
      assignedCounsellorId:
        values.assignedCounsellorId === 'UNASSIGNED'
          ? ''
          : values.assignedCounsellorId ?? '',
      stage: isLostUpdate ? lead!.stage : validatedStage,
      status: (values.status?.trim() || lead?.status || validatedStage) as LeadStatus,
      nextFollowUpAt:
        validatedStage === 'Converted' || validatedStage === 'Lost'
          ? undefined
          : values.nextFollowUpAt?.trim() || undefined,
      nextFollowUpTime:
        validatedStage === 'Converted' || validatedStage === 'Lost'
          ? undefined
          : normalizedFollowUpTime,
      createdDate: values.createdDate?.trim() ?? '',
      lastContactDate: values.lastContactDate?.trim() || undefined,
      negotiationNotes: values.negotiationNotes?.trim() || undefined,
      notes: values.notes?.trim() ?? '',
    };

    try {
      if (lead) {
        await updateLead(lead.id, payload);
        if (isLostUpdate && values.lostReason) {
          await markLeadAsLost(
            lead.id,
            values.lostReason as LostReason,
            values.lostReasonNotes
          );
        }
        onSaved(`Updated lead "${values.fullName.trim()}".`);
      } else {
        await addLead(payload);
        onSaved(`Added new lead "${values.fullName.trim()}".`);
      }
      onOpenChange(false);
    } catch (err) {
      setSubmitErrorState({
        key: submitKeyAtSubmit,
        message: err instanceof Error ? err.message : 'Unable to save lead.',
      });
    }
  };

  const effectiveEmailAlert = emailCollision ?? remoteEmailMatch;
  const effectivePhoneAlert = phoneCollision ?? remotePhoneMatch;

  const handleOpenDuplicateMatch = (
    match: DuplicateSummaryEntry | RemoteContactDuplicateMatch
  ) => {
    if (!match.id) return;
    if (match.entityType === 'Lead') {
      const existingLead = leads.find((l) => l.id === match.id);
      if (existingLead && onOpenExistingLead) {
        onOpenChange(false);
        onOpenExistingLead(existingLead);
        return;
      }
      onOpenChange(false);
      router.push(`/leads?leadId=${match.id}`);
      return;
    }
    onOpenChange(false);
    router.push(`/clients?clientId=${match.id}`);
  };

  const todayISO = toLocalDateISO(new Date());

  const allowedFormStages: LeadStage[] = lead
    ? [
        lead.stage,
        ...ALLOWED_STAGE_TRANSITIONS[lead.stage].filter((s) => s !== 'Converted'),
      ]
    : ['New', 'Contacted', 'Interested', 'Documents Pending', 'Payment Pending'];
  const editableStages = LEAD_STAGES.filter((s) => allowedFormStages.includes(s.id));

  const qualSelectVal =
    customQualMode || (watchedQual && !QUALIFICATION_LIST.includes(watchedQual))
      ? '__CUSTOM__'
      : watchedQual || '';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        preventOutsideClose
        className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Edit Lead Details' : 'Add New Lead'}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Update prospect information, pipeline stage, service requirements, or employee assignment.'
              : 'Enter lead contact information, background qualifications, and service enquiry details.'}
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
            <FormField label="Full Name" htmlFor="lead-name" required error={errors.fullName?.message}>
              <Input id="lead-name" placeholder="Full name" {...register('fullName')} />
            </FormField>

            <FormField label="Email" htmlFor="lead-email" error={errors.email?.message}>
              <Input
                id="lead-email"
                type="email"
                placeholder="name@company.com"
                {...register('email')}
              />
              {effectiveEmailAlert && (
                <DuplicateContactAlert
                  field="email"
                  entityType={effectiveEmailAlert.entityType}
                  fullName={effectiveEmailAlert.fullName}
                  recordId={effectiveEmailAlert.id}
                  recordCode={
                    'clientCode' in effectiveEmailAlert
                      ? effectiveEmailAlert.clientCode
                      : effectiveEmailAlert.entityType === 'Client'
                        ? effectiveEmailAlert.secondaryLabel
                        : null
                  }
                  secondaryLabel={
                    'secondaryLabel' in effectiveEmailAlert
                      ? `${effectiveEmailAlert.secondaryLabel} · ${getCounsellorName(effectiveEmailAlert.assignedCounsellorId)}`
                      : effectiveEmailAlert.stageOrStatus
                  }
                  canView={'canView' in effectiveEmailAlert ? effectiveEmailAlert.canView : true}
                  onView={
                    effectiveEmailAlert.id
                      ? () => handleOpenDuplicateMatch(effectiveEmailAlert)
                      : undefined
                  }
                />
              )}
            </FormField>

            <FormField label="Phone Number" htmlFor="lead-phone" required error={errors.phone?.message}>
              <Input
                id="lead-phone"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                placeholder="10-digit phone number (e.g. 9876543210)"
                {...register('phone', {
                  onChange: () => {
                    void trigger('phone');
                  },
                })}
              />
              {effectivePhoneAlert && (
                <DuplicateContactAlert
                  field="phone"
                  entityType={effectivePhoneAlert.entityType}
                  fullName={effectivePhoneAlert.fullName}
                  recordId={effectivePhoneAlert.id}
                  recordCode={
                    'clientCode' in effectivePhoneAlert
                      ? effectivePhoneAlert.clientCode
                      : effectivePhoneAlert.entityType === 'Client'
                        ? effectivePhoneAlert.secondaryLabel
                        : null
                  }
                  secondaryLabel={
                    'secondaryLabel' in effectivePhoneAlert
                      ? `${effectivePhoneAlert.secondaryLabel} · ${getCounsellorName(effectivePhoneAlert.assignedCounsellorId)}`
                      : effectivePhoneAlert.stageOrStatus
                  }
                  canView={'canView' in effectivePhoneAlert ? effectivePhoneAlert.canView : true}
                  onView={
                    effectivePhoneAlert.id
                      ? () => handleOpenDuplicateMatch(effectivePhoneAlert)
                      : undefined
                  }
                />
              )}
            </FormField>

            <FormField label="Current City" htmlFor="lead-current-city" error={errors.currentCity?.message}>
              <Input id="lead-current-city" placeholder="Current city" {...register('currentCity')} />
            </FormField>

            <FormField
              label="Interested Destination"
              required
              error={errors.interestedDestination?.message}
            >
              <Controller
                control={control}
                name="interestedDestination"
                render={({ field }) => (
                  <CountrySelect
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="Select destination country"
                    ariaLabel="Interested Destination"
                    extraOptions={settings.application.defaultVisaDestinations}
                  />
                )}
              />
            </FormField>

            <FormField
              label="Visa Category"
              required
              error={errors.interestedVisaType?.message}
            >
              <Controller
                control={control}
                name="interestedVisaType"
                render={({ field }) => (
                  <Select value={field.value || ''} onValueChange={field.onChange}>
                    <SelectTrigger aria-label="Visa Category">
                      <SelectValue placeholder="Select visa category" />
                    </SelectTrigger>
                    <SelectContent>
                      {VISA_TYPES.map((visa) => (
                        <SelectItem key={visa} value={visa}>
                          {visa}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            <FormField label="Service Category">
              <Controller
                control={control}
                name="serviceCategory"
                render={({ field }) => (
                  <Select
                    value={field.value || ''}
                    onValueChange={(nextVal) => {
                      const resolved = nextVal === '__NONE__' ? '' : nextVal;
                      field.onChange(resolved);
                      setValue('serviceSubcategory', '');
                    }}
                  >
                    <SelectTrigger aria-label="Service Category">
                      <SelectValue placeholder="Select service category" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__NONE__">Not specified</SelectItem>
                      {availableServices.map((svc) => (
                        <SelectItem key={svc} value={svc}>
                          {svc}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            <FormField label="Applicant Age" htmlFor="lead-age" error={errors.age?.message}>
              <Input
                id="lead-age"
                type="number"
                min={16}
                max={95}
                placeholder="e.g. 27"
                {...register('age')}
              />
            </FormField>

            <FormField label="Work Experience">
              <Controller
                control={control}
                name="experienceLevel"
                render={({ field }) => (
                  <Select
                    value={field.value || ''}
                    onValueChange={(v) => field.onChange(v === '__NONE__' ? '' : v)}
                  >
                    <SelectTrigger aria-label="Work Experience">
                      <SelectValue placeholder="Select experience" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__NONE__">Not specified</SelectItem>
                      {EXPERIENCE_LEVELS.map((exp) => (
                        <SelectItem key={exp} value={exp}>
                          {exp}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            <FormField
              label="Highest Qualification"
              error={errors.highestQualification?.message}
            >
              <Select
                value={qualSelectVal}
                onValueChange={(v) => {
                  clearErrors('highestQualification');
                  if (v === '__NONE__') {
                    setCustomQualMode(false);
                    setValue('highestQualification', '');
                  } else if (v === '__CUSTOM__') {
                    setCustomQualMode(true);
                    if (!watchedQual || QUALIFICATION_LIST.includes(watchedQual)) {
                      setValue('highestQualification', '');
                    }
                  } else {
                    setCustomQualMode(false);
                    setValue('highestQualification', v);
                  }
                }}
              >
                <SelectTrigger aria-label="Highest Qualification">
                  <SelectValue placeholder="Select qualification" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__NONE__">Not specified</SelectItem>
                  {QUALIFICATION_LEVELS.map((qual) => (
                    <SelectItem key={qual} value={qual}>
                      {qual}
                    </SelectItem>
                  ))}
                  <SelectItem value="__CUSTOM__">Custom</SelectItem>
                </SelectContent>
              </Select>
              {qualSelectVal === '__CUSTOM__' && (
                <Input
                  id="lead-custom-qualification"
                  className="mt-2"
                  placeholder="Enter custom highest qualification"
                  aria-label="Custom Highest Qualification"
                  value={watchedQual ?? ''}
                  onChange={(e) => {
                    clearErrors('highestQualification');
                    setValue('highestQualification', e.target.value, { shouldDirty: true });
                  }}
                />
              )}
            </FormField>

            <FormField label="Lead Source" error={errors.source?.message}>
              <Controller
                control={control}
                name="source"
                render={({ field }) => (
                  <Select
                    value={field.value || ''}
                    onValueChange={(v) => {
                      const next = v === '__NONE__' ? '' : v;
                      field.onChange(next);
                      if (next !== 'Referral') setValue('referralName', '');
                      if (next !== 'Partner Agency') setValue('partnerAgencyName', '');
                    }}
                  >
                    <SelectTrigger aria-label="Lead Source">
                      <SelectValue placeholder="Select source" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__NONE__">Not specified</SelectItem>
                      {LEAD_SOURCES.map((source) => (
                        <SelectItem key={source} value={source}>
                          {source}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            {watchedSource === 'Referral' && (
              <FormField
                label="Referral Person Name"
                htmlFor="lead-referral-name"
                error={errors.referralName?.message}
              >
                <Input
                  id="lead-referral-name"
                  placeholder="Enter referral person's name"
                  {...register('referralName')}
                />
              </FormField>
            )}

            {watchedSource === 'Partner Agency' && (
              <FormField
                label="Partner Agency Name"
                htmlFor="lead-partner-agency-name"
                error={errors.partnerAgencyName?.message}
              >
                <Input
                  id="lead-partner-agency-name"
                  placeholder="Enter partner agency name"
                  {...register('partnerAgencyName')}
                />
              </FormField>
            )}

            <FormField
              label="Assigned Employee"
              required
              error={errors.assignedCounsellorId?.message}
            >
              {permissions.canAssignLeads ? (
                <>
                  <Controller
                    control={control}
                    name="assignedCounsellorId"
                    render={({ field }) => (
                      <Select value={field.value || ''} onValueChange={field.onChange}>
                        <SelectTrigger aria-label="Assigned Employee">
                          <SelectValue placeholder="Select employee" />
                        </SelectTrigger>
                        <SelectContent>
                          {selectableCounsellors.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                              {c.status !== 'Active' ? ` (${c.status})` : ''}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {activeCounsellors.length === 0 && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-400">
                      No active employees available.{' '}
                      {permissions.canManageCounsellors && (
                        <>
                          <Link
                            href="/employees"
                            onClick={() => onOpenChange(false)}
                            className="font-medium underline hover:text-amber-900 dark:hover:text-amber-200"
                          >
                            Add an employee
                          </Link>{' '}
                          first.
                        </>
                      )}
                    </p>
                  )}
                </>
              ) : (
                <div className="flex h-9 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
                  {currentCounsellor?.name ?? 'Assigned Employee'} (Locked to your account)
                </div>
              )}
            </FormField>

            <FormField label="Lead Stage" required error={errors.stage?.message}>
              <Controller
                control={control}
                name="stage"
                render={({ field }) => (
                  <Select
                    value={field.value || ''}
                    onValueChange={field.onChange}
                    disabled={isEditing && editableStages.length <= 1}
                  >
                    <SelectTrigger aria-label="Lead Stage">
                      <SelectValue placeholder="Select lead stage" />
                    </SelectTrigger>
                    <SelectContent>
                      {editableStages.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            {watchedStage !== 'Converted' && watchedStage !== 'Lost' && (
              <>
                <FormField
                  label="Next Follow-up Date"
                  htmlFor="lead-next-fu-date"
                  required
                  error={errors.nextFollowUpAt?.message}
                >
                  <Input
                    id="lead-next-fu-date"
                    type="date"
                    min={isEditing ? undefined : todayISO}
                    {...register('nextFollowUpAt')}
                  />
                </FormField>

                <FormField
                  label="Next Follow-up Time"
                  htmlFor="lead-next-fu-time"
                  required
                  error={errors.nextFollowUpTime?.message}
                >
                  <Controller
                    control={control}
                    name="nextFollowUpTime"
                    render={({ field }) => (
                      <TimePickerInput
                        id="lead-next-fu-time"
                        ariaLabel="Next Follow-up Time"
                        value={field.value}
                        onChange={field.onChange}
                        placeholder="Select follow-up time"
                      />
                    )}
                  />
                </FormField>
              </>
            )}

            {watchedStage === 'Lost' && (
              <>
                <FormField label="Lost Reason" required error={errors.lostReason?.message}>
                  <Controller
                    control={control}
                    name="lostReason"
                    render={({ field }) => (
                      <Select value={field.value ?? ''} onValueChange={field.onChange}>
                        <SelectTrigger aria-label="Lost Reason">
                          <SelectValue placeholder="Select lost reason" />
                        </SelectTrigger>
                        <SelectContent>
                          {LOST_REASONS.map((r) => (
                            <SelectItem key={r} value={r}>
                              {r}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </FormField>

                <FormField
                  label={watchedLostReason === 'Other' ? 'Lost Explanation' : 'Lost Details (Optional)'}
                  htmlFor="lead-lost-notes"
                  required={watchedLostReason === 'Other'}
                  error={errors.lostReasonNotes?.message}
                >
                  <Input
                    id="lead-lost-notes"
                    placeholder="Reason details..."
                    {...register('lostReasonNotes')}
                  />
                </FormField>
              </>
            )}

            <FormField label="Lead Status" error={errors.status?.message}>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select
                    value={field.value || ''}
                    onValueChange={(v) => field.onChange(v === '__NONE__' ? '' : v)}
                  >
                    <SelectTrigger aria-label="Lead Status">
                      <SelectValue placeholder="Select status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__NONE__">Not specified</SelectItem>
                      {LEAD_STATUSES.filter(
                        (status) =>
                          (status !== 'Converted' && status !== 'Lost') ||
                          lead?.status === status
                      ).map((status) => (
                        <SelectItem key={status} value={status}>
                          {formatLeadStatusLabel(status)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            <FormField
              label="Created Date"
              htmlFor="lead-date"
              error={errors.createdDate?.message}
            >
              <Input id="lead-date" type="date" max="2100-12-31" {...register('createdDate')} />
            </FormField>

            <FormField
              label="Last Contact Date"
              htmlFor="lead-last-contact"
              error={errors.lastContactDate?.message}
            >
              <Input
                id="lead-last-contact"
                type="date"
                max={todayISO}
                {...register('lastContactDate')}
              />
            </FormField>
          </div>

          <ServiceSpecificSection
            serviceCategory={watchedServiceCategory}
            serviceSubcategory={watchedSubcategory}
            onSubcategoryChange={(val) => setValue('serviceSubcategory', val)}
            details={(watchedServiceDetails ?? {}) as ServiceSpecificDetails}
            onDetailsChange={(next) =>
              setValue('serviceDetails', next as Record<string, string | undefined>, {
                shouldDirty: true,
              })
            }
            serviceCatalog={settings.serviceCatalog}
          />

          <FormField
            label="Negotiation Notes"
            htmlFor="lead-neg-notes"
            error={errors.negotiationNotes?.message}
          >
            <Textarea
              id="lead-neg-notes"
              placeholder="Services discussed, fee expectations, visa requirements, or service agreement details..."
              {...register('negotiationNotes')}
            />
          </FormField>

          <FormField label="General Notes" htmlFor="lead-notes" error={errors.notes?.message}>
            <Textarea
              id="lead-notes"
              placeholder="Eligibility summary, test scores, or initial enquiry notes..."
              {...register('notes')}
            />
          </FormField>

          <DuplicateSummaryBanner
            emailMatch={
              effectiveEmailAlert
                ? {
                    entityType: effectiveEmailAlert.entityType,
                    id: effectiveEmailAlert.id,
                    fullName: effectiveEmailAlert.fullName,
                    recordCode:
                      'clientCode' in effectiveEmailAlert
                        ? effectiveEmailAlert.clientCode
                        : effectiveEmailAlert.entityType === 'Client'
                          ? effectiveEmailAlert.secondaryLabel
                          : null,
                  }
                : null
            }
            phoneMatch={
              effectivePhoneAlert
                ? {
                    entityType: effectivePhoneAlert.entityType,
                    id: effectivePhoneAlert.id,
                    fullName: effectivePhoneAlert.fullName,
                    recordCode:
                      'clientCode' in effectivePhoneAlert
                        ? effectivePhoneAlert.clientCode
                        : effectivePhoneAlert.entityType === 'Client'
                          ? effectivePhoneAlert.secondaryLabel
                          : null,
                  }
                : null
            }
            onViewMatch={handleOpenDuplicateMatch}
          />

          {isCheckingDuplicates && (
            <p className="text-[11px] text-slate-500">
              Checking existing Leads and Clients for duplicates...
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || isDuplicateCollision || isCheckingDuplicates}
            >
              {isCheckingDuplicates
                ? 'Checking...'
                : isEditing
                  ? 'Save Changes'
                  : 'Create Lead'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
