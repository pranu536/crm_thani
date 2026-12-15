import type { SupabaseClient } from '@supabase/supabase-js';
import type { EmployeePermissionMap } from '@/types';
import { createClient } from '@/lib/supabase/server';
import {
  CRM_MODULE_REGISTRY,
  LEAD_MANAGE_ALL_KEY,
  normalizeEmployeePermissions,
} from '@/lib/permissions';

export async function verifyAdminCaller() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return { ok: false as const, status: 401, error: 'Authentication required.' };
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, role, is_active, full_name')
    .eq('id', user.id)
    .single();

  if (profileError || !profile || profile.role !== 'Admin' || !profile.is_active) {
    return {
      ok: false as const,
      status: 403,
      error: 'Forbidden: Admin access required.',
    };
  }

  return { ok: true as const, supabase, user, profile };
}

export async function upsertEmployeePermissionRows(
  supabase: SupabaseClient,
  counsellorId: string,
  permissions: Partial<EmployeePermissionMap> | null | undefined,
  actorUserId: string,
  fallbackToBaseline = false
): Promise<EmployeePermissionMap> {
  const normalized = normalizeEmployeePermissions(permissions, fallbackToBaseline);
  const manageAllEntry = normalized[LEAD_MANAGE_ALL_KEY];
  const manageAllEnabled = Boolean(manageAllEntry?.view);
  const rows = [
    ...CRM_MODULE_REGISTRY.map((mod) => {
      const entry = normalized[mod.key];
      return {
        counsellor_id: counsellorId,
        module_key: mod.key,
        can_view: Boolean(entry?.view),
        can_create: Boolean(entry?.create),
        can_edit: Boolean(entry?.edit),
        can_delete: Boolean(entry?.delete),
        updated_by: actorUserId,
      };
    }),
    {
      counsellor_id: counsellorId,
      module_key: LEAD_MANAGE_ALL_KEY,
      can_view: manageAllEnabled,
      can_create: manageAllEnabled,
      can_edit: manageAllEnabled,
      can_delete: false,
      updated_by: actorUserId,
    },
  ];

  const { error } = await supabase
    .from('employee_permissions')
    .upsert(rows, { onConflict: 'counsellor_id,module_key' });

  if (error) {
    throw new Error(error.message);
  }

  return normalized;
}
