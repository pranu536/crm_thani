import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { hasServiceRoleKey } from '@/lib/supabase/admin';

export async function GET() {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('has_admin_account');
    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
    }
    return NextResponse.json({
      hasAdmin: Boolean(data),
      serviceRoleConfigured: hasServiceRoleKey(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to check setup status' },
      { status: 500 }
    );
  }
}
