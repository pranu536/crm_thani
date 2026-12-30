import type { SupabaseClient } from '@supabase/supabase-js';
import type { ContactDuplicateResult } from '@/lib/followup-analytics';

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

export function formatContactDuplicateError(
  field: 'email' | 'phone',
  match: { entityType: 'Lead' | 'Client'; fullName: string }
): string {
  const collection = match.entityType === 'Client' ? 'Clients' : 'Leads';
  const headline =
    field === 'email'
      ? 'This email address already exists. Please check the existing record.'
      : 'This phone number already exists. Please check the existing record.';
  return `${headline} A record with these details already exists in ${collection} (${match.fullName}).`;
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
