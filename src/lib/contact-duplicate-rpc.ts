import type { SupabaseClient } from '@supabase/supabase-js';
import type { ContactDuplicateResult } from '@/lib/followup-analytics';

export type DuplicateEntityType = 'Lead' | 'Client' | 'Employee';

export interface RemoteContactDuplicateMatch {
  entityType: 'Lead' | 'Client';
  id: string | null;
  fullName: string;
  clientCode: string | null;
  stageOrStatus: string | null;
  canView: boolean;
}

export interface RemoteContactDuplicateResult {
  emailMatch: RemoteContactDuplicateMatch | null;
  phoneMatch: RemoteContactDuplicateMatch | null;
}

export interface RemoteEmployeeDuplicateMatch {
  entityType: 'Employee';
  matchField: 'email' | 'loginEmail' | 'phone';
  id: string;
  fullName: string;
  accountCode: string | null;
  specialization: string | null;
}

export interface RemoteEmployeeDuplicateResult {
  emailMatch: RemoteEmployeeDuplicateMatch | null;
  loginEmailMatch: RemoteEmployeeDuplicateMatch | null;
  phoneMatch: RemoteEmployeeDuplicateMatch | null;
}

function collectionLabel(entityType: DuplicateEntityType): string {
  if (entityType === 'Client') return 'Clients';
  if (entityType === 'Employee') return 'Employees';
  return 'Leads';
}

export function formatContactDuplicateError(
  field: 'email' | 'loginEmail' | 'phone',
  match: {
    entityType: DuplicateEntityType;
    fullName: string;
    id?: string | null;
    clientCode?: string | null;
    accountCode?: string | null;
    secondaryLabel?: string | null;
  }
): string {
  const collection = collectionLabel(match.entityType);
  const fieldLabel =
    field === 'phone'
      ? 'This phone number'
      : field === 'loginEmail'
        ? 'This login email address'
        : 'This email address';
  const refTag = match.clientCode || match.accountCode || match.id;
  const details = refTag
    ? `${match.fullName} · ${match.entityType} ID: ${refTag}`
    : match.fullName;
  return `${fieldLabel} already exists in ${collection} (${details}).`;
}

export function firstDuplicateErrorMessage(
  result: Pick<
    ContactDuplicateResult | RemoteContactDuplicateResult,
    'emailMatch' | 'phoneMatch'
  >
): string | null {
  if (result.emailMatch && result.phoneMatch) {
    return `${formatContactDuplicateError('email', result.emailMatch)} ${formatContactDuplicateError('phone', result.phoneMatch)}`;
  }
  if (result.emailMatch) {
    return formatContactDuplicateError('email', result.emailMatch);
  }
  if (result.phoneMatch) {
    return formatContactDuplicateError('phone', result.phoneMatch);
  }
  return null;
}

export async function checkRemoteContactDuplicate(
  supabase: SupabaseClient,
  params: {
    email?: string;
    phone?: string;
    excludeLeadId?: string;
    excludeCustomerId?: string;
  }
): Promise<RemoteContactDuplicateResult> {
  const email = params.email?.trim() || null;
  const phone = params.phone?.trim() || null;
  if (!email && !phone) {
    return { emailMatch: null, phoneMatch: null };
  }

  try {
    const { data, error } = await supabase.rpc('check_contact_duplicate', {
      p_email: email,
      p_phone: phone,
      p_exclude_lead_id: params.excludeLeadId ?? null,
      p_exclude_client_id: params.excludeCustomerId ?? null,
    });
    if (error || !data || typeof data !== 'object') {
      return { emailMatch: null, phoneMatch: null };
    }
    const parsed = data as Partial<RemoteContactDuplicateResult>;
    return {
      emailMatch: parsed.emailMatch ?? null,
      phoneMatch: parsed.phoneMatch ?? null,
    };
  } catch {
    return { emailMatch: null, phoneMatch: null };
  }
}

export async function checkRemoteEmployeeDuplicate(
  supabase: SupabaseClient,
  params: {
    email?: string;
    loginEmail?: string;
    phone?: string;
    excludeCounsellorId?: string;
  }
): Promise<RemoteEmployeeDuplicateResult> {
  const email = params.email?.trim() || null;
  const loginEmail = params.loginEmail?.trim() || null;
  const phone = params.phone?.trim() || null;
  if (!email && !loginEmail && !phone) {
    return { emailMatch: null, loginEmailMatch: null, phoneMatch: null };
  }

  try {
    const { data, error } = await supabase.rpc('check_employee_duplicate', {
      p_email: email,
      p_login_email: loginEmail,
      p_phone: phone,
      p_exclude_counsellor_id: params.excludeCounsellorId ?? null,
    });
    if (error || !data || typeof data !== 'object') {
      return { emailMatch: null, loginEmailMatch: null, phoneMatch: null };
    }
    const parsed = data as Partial<RemoteEmployeeDuplicateResult>;
    return {
      emailMatch: parsed.emailMatch ?? null,
      loginEmailMatch: parsed.loginEmailMatch ?? null,
      phoneMatch: parsed.phoneMatch ?? null,
    };
  } catch {
    return { emailMatch: null, loginEmailMatch: null, phoneMatch: null };
  }
}
