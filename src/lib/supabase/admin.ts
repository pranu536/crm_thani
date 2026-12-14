import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { getSupabasePublicConfig, getSupabaseServiceRoleKey } from '@/lib/supabase/config';

export function hasServiceRoleKey(): boolean {
  return Boolean(getSupabaseServiceRoleKey());
}

/**
 * Strictly server-only Supabase admin client using the service_role/secret key.
 * Bypasses RLS — NEVER import in client components or expose to the browser.
 */
export function createAdminClient() {
  if (typeof window !== 'undefined') {
    throw new Error('createAdminClient() must only be called on the server.');
  }
  const { url } = getSupabasePublicConfig();
  const serviceKey = getSupabaseServiceRoleKey();
  if (!serviceKey) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY is not configured in .env.local. Add it to provision or manage Auth users from Admin routes.'
    );
  }

  return createSupabaseClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
