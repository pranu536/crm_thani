import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient, hasServiceRoleKey } from '@/lib/supabase/admin';

const setupAdminSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required'),
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = setupAdminSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid setup payload' },
        { status: 400 }
      );
    }

    const { fullName, email, password } = parsed.data;
    const supabase = await createClient();

    const { data: adminExists, error: checkError } = await supabase.rpc('has_admin_account');
    if (checkError) {
      return NextResponse.json({ error: checkError.message }, { status: 500 });
    }
    if (adminExists) {
      return NextResponse.json(
        { error: 'An Administrator account already exists. Public Admin registration is disabled.' },
        { status: 403 }
      );
    }

    // Prefer Admin API when service role key is present so initial setup confirms email immediately
    if (hasServiceRoleKey()) {
      const adminClient = createAdminClient();
      const { data: createdUser, error: createError } = await adminClient.auth.admin.createUser({
        email: email.toLowerCase(),
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
        app_metadata: { role: 'Admin' },
      });

      if (createError || !createdUser.user) {
        return NextResponse.json(
          { error: createError?.message ?? 'Failed to create initial Admin account' },
          { status: 400 }
        );
      }

      await adminClient
        .from('profiles')
        .upsert({
          id: createdUser.user.id,
          full_name: fullName,
          email: email.toLowerCase(),
          role: 'Admin',
          is_active: true,
        });

      return NextResponse.json({ ok: true, requiresEmailConfirm: false });
    }

    // Fallback when service role key is not yet configured: signUp + single-time advisory lock RPC
    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
      email: email.toLowerCase(),
      password,
      options: { data: { full_name: fullName } },
    });

    if (signUpError || !signUpData.user) {
      return NextResponse.json(
        { error: signUpError?.message ?? 'Failed to register initial Admin account' },
        { status: 400 }
      );
    }

    if (signUpData.session) {
      const { data: claimed, error: claimErr } = await supabase.rpc('claim_initial_admin', {
        p_full_name: fullName,
      });
      if (claimErr || !claimed) {
        return NextResponse.json(
          { error: claimErr?.message ?? 'Initial Admin was already claimed.' },
          { status: 403 }
        );
      }
      return NextResponse.json({ ok: true, requiresEmailConfirm: false });
    }

    return NextResponse.json({
      ok: true,
      requiresEmailConfirm: true,
      message: 'Check your email to confirm your account, then sign in to finish Admin setup.',
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to complete Admin setup' },
      { status: 500 }
    );
  }
}
