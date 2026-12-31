import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient, hasServiceRoleKey } from '@/lib/supabase/admin';
import { verifyAdminCaller, upsertEmployeePermissionRows } from '@/lib/supabase/admin-auth';
import {
  toE164PhoneNumber,
  validateInternationalPhone,
} from '@/lib/phone';
import {
  isValidOptionalEmail,
  isValidPersonName,
  normalizeEmail,
  normalizePhoneNumber,
} from '@/lib/followup-analytics';
import { getInitials } from '@/lib/utils';

const permissionActionSchema = z.object({
  view: z.boolean(),
  create: z.boolean(),
  edit: z.boolean(),
  delete: z.boolean(),
});

const createCounsellorSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Employee name is required')
    .refine(
      isValidPersonName,
      'Employee name may contain only letters, spaces, hyphens, and apostrophes'
    ),
  email: z.string().trim().email('Enter a valid email address'),
  phone: z
    .string()
    .min(1, 'Phone number is required.')
    .superRefine((val, ctx) => {
      const err = validateInternationalPhone(val);
      if (err) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: err });
      }
    }),
  specialization: z.string().trim().min(2, 'Specialization is required'),
  status: z.enum(['Active', 'On Leave', 'Inactive']),
  targetConversions: z.number().int().min(1).max(500),
  enableLogin: z.boolean().default(false),
  loginEmail: z
    .string()
    .trim()
    .refine(isValidOptionalEmail, 'Enter a valid login email address')
    .optional(),
  password: z.string().optional(),
  permissions: z.record(z.string(), permissionActionSchema).optional(),
});

const updateCounsellorSchema = z.object({
  id: z.string().uuid(),
  name: z
    .string()
    .trim()
    .min(2)
    .refine(
      isValidPersonName,
      'Employee name may contain only letters, spaces, hyphens, and apostrophes'
    )
    .optional(),
  email: z.string().trim().email('Enter a valid email address').optional(),
  phone: z
    .string()
    .superRefine((val, ctx) => {
      const err = validateInternationalPhone(val);
      if (err) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: err });
      }
    })
    .optional(),
  specialization: z.string().trim().min(2).optional(),
  status: z.enum(['Active', 'On Leave', 'Inactive']).optional(),
  targetConversions: z.number().int().min(1).max(500).optional(),
  enableLogin: z.boolean().optional(),
  loginEmail: z
    .string()
    .trim()
    .refine(isValidOptionalEmail, 'Enter a valid login email address')
    .optional(),
  password: z.string().optional(),
  permissions: z.record(z.string(), permissionActionSchema).optional(),
});

async function checkEmployeeContactConflict(
  supabase: Parameters<typeof upsertEmployeePermissionRows>[0],
  params: {
    email?: string | null;
    loginEmail?: string | null;
    phone?: string | null;
    excludeId?: string | null;
  }
): Promise<string | null> {
  const normEmail = normalizeEmail(params.email ?? undefined);
  const normLogin = normalizeEmail(params.loginEmail ?? undefined);
  const normPhone = normalizePhoneNumber(params.phone ?? '');

  const { data: rows } = await supabase
    .from('counsellors')
    .select('id, name, email, login_email, phone');

  for (const row of rows ?? []) {
    if (params.excludeId && row.id === params.excludeId) continue;
    const rowEmail = normalizeEmail(row.email ?? undefined);
    const rowLogin = normalizeEmail(row.login_email ?? undefined);
    const rowPhone = normalizePhoneNumber(row.phone ?? '');

    if (normEmail && (rowEmail === normEmail || rowLogin === normEmail)) {
      return `This email address already exists in Employees (${row.name} · ID: ${row.id}).`;
    }
    if (normLogin && (rowEmail === normLogin || rowLogin === normLogin)) {
      return `This login email address already exists in Employees (${row.name} · ID: ${row.id}).`;
    }
    if (normPhone && normPhone.length >= 6 && rowPhone === normPhone) {
      return `This phone number already exists in Employees (${row.name} · ID: ${row.id}).`;
    }
  }
  return null;
}

export async function POST(request: Request) {
  try {
    const auth = await verifyAdminCaller();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const parsed = createCounsellorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid employee input' },
        { status: 400 }
      );
    }

    const v = parsed.data;
    if (v.password !== undefined && v.password.length > 0 && v.password.trim().length === 0) {
      return NextResponse.json(
        { error: 'Password cannot contain only spaces.' },
        { status: 400 }
      );
    }
    const normalizedPhone = toE164PhoneNumber(v.phone);
    const resolvedLoginEmail = normalizeEmail(v.loginEmail?.trim() || v.email);
    const password = v.password?.trim() ?? '';
    const accountActive = v.enableLogin && v.status !== 'Inactive';

    const dupMsg = await checkEmployeeContactConflict(auth.supabase, {
      email: v.email,
      loginEmail: v.enableLogin ? resolvedLoginEmail : null,
      phone: normalizedPhone,
    });
    if (dupMsg) {
      return NextResponse.json({ error: dupMsg }, { status: 409 });
    }

    let createdUserId: string | null = null;
    let accountId: string | null = null;

    if (v.enableLogin) {
      if (!hasServiceRoleKey()) {
        return NextResponse.json(
          {
            error:
              'SUPABASE_SERVICE_ROLE_KEY is missing in .env.local. Add it on the server to create individual Employee login accounts, or uncheck "Create Login".',
          },
          { status: 503 }
        );
      }
      if (password.length < 6) {
        return NextResponse.json(
          { error: 'Password must be at least 6 characters for an Employee login account.' },
          { status: 400 }
        );
      }

      const adminClient = createAdminClient();
      const { data: authRes, error: authErr } = await adminClient.auth.admin.createUser({
        email: resolvedLoginEmail,
        password,
        email_confirm: true,
        user_metadata: { full_name: v.name },
        app_metadata: { role: 'Employee' },
        ...(accountActive ? {} : { ban_duration: '876000h' }),
      });

      if (authErr || !authRes.user) {
        return NextResponse.json(
          { error: authErr?.message ?? 'Failed to create Employee auth account.' },
          { status: 400 }
        );
      }

      createdUserId = authRes.user.id;
      accountId = `ACC-${Date.now()}`;

      await adminClient
        .from('profiles')
        .upsert({
          id: createdUserId,
          full_name: v.name,
          email: resolvedLoginEmail,
          role: 'Employee',
          is_active: accountActive,
        });
    }

    const { data: row, error: insertError } = await auth.supabase
      .from('counsellors')
      .insert({
        user_id: createdUserId,
        account_id: accountId,
        name: v.name,
        email: v.email.toLowerCase(),
        login_email: v.enableLogin ? resolvedLoginEmail : null,
        phone: normalizedPhone,
        specialization: v.specialization,
        status: v.status,
        avatar_initials: getInitials(v.name) || 'CN',
        target_conversions: v.targetConversions,
        account_enabled: accountActive,
        deactivated_at: v.enableLogin && !accountActive ? new Date().toISOString().slice(0, 10) : null,
      })
      .select()
      .single();

    if (insertError) {
      if (createdUserId && hasServiceRoleKey()) {
        await createAdminClient().auth.admin.deleteUser(createdUserId);
      }
      return NextResponse.json({ error: insertError.message }, { status: 400 });
    }

    const savedPermissions = await upsertEmployeePermissionRows(
      auth.supabase,
      row.id,
      v.permissions,
      auth.user.id,
      true
    );

    await auth.supabase.from('activity_logs').insert({
      entity_type: 'counsellor',
      entity_id: row.id,
      title: 'Employee Added',
      description: `${row.name} (${row.specialization}) added to employee roster${row.account_enabled ? ` with login (${row.login_email})` : ''}.`,
      actor_id: auth.user.id,
      actor_name: auth.profile.full_name || 'Workspace Admin',
    });

    return NextResponse.json({ counsellor: row, permissions: savedPermissions }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to create employee' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await verifyAdminCaller();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const parsed = updateCounsellorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid update payload' },
        { status: 400 }
      );
    }

    const v = parsed.data;
    if (v.password !== undefined && v.password.length > 0 && v.password.trim().length === 0) {
      return NextResponse.json(
        { error: 'Password cannot contain only spaces.' },
        { status: 400 }
      );
    }
    const { data: existing, error: fetchErr } = await auth.supabase
      .from('counsellors')
      .select('*')
      .eq('id', v.id)
      .single();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
    }

    if (v.name !== undefined && !isValidPersonName(v.name)) {
      return NextResponse.json(
        {
          error:
            'Employee name may contain only letters, spaces, hyphens, and apostrophes.',
        },
        { status: 400 }
      );
    }

    const nextStatus = v.status ?? existing.status;
    const nextEnableLogin =
      v.enableLogin !== undefined
        ? v.enableLogin && nextStatus !== 'Inactive'
        : nextStatus === 'Inactive'
          ? false
          : existing.account_enabled;

    const nextLoginEmail = (
      v.loginEmail?.trim() ||
      existing.login_email ||
      v.email ||
      existing.email
    ).toLowerCase();

    const checkEmail =
      v.email !== undefined && normalizeEmail(v.email) !== normalizeEmail(existing.email)
        ? v.email
        : null;
    const checkLogin =
      nextEnableLogin &&
      nextLoginEmail !== normalizeEmail(existing.login_email || existing.email)
        ? nextLoginEmail
        : null;
    const checkPhone =
      v.phone !== undefined && normalizePhoneNumber(v.phone) !== normalizePhoneNumber(existing.phone)
        ? v.phone
        : null;

    if (checkEmail || checkLogin || checkPhone) {
      const dupMsg = await checkEmployeeContactConflict(auth.supabase, {
        email: checkEmail,
        loginEmail: checkLogin,
        phone: checkPhone,
        excludeId: v.id,
      });
      if (dupMsg) {
        return NextResponse.json({ error: dupMsg }, { status: 409 });
      }
    }

    const trimmedPassword = v.password?.trim() ?? '';
    let nextUserId: string | null = existing.user_id;
    let nextAccountId: string | null = existing.account_id;

    // Manage Supabase Auth user when creating, updating password, or toggling access
    const needsAuthOperation =
      (v.enableLogin && !existing.user_id) ||
      Boolean(trimmedPassword) ||
      (Boolean(existing.user_id) &&
        (nextEnableLogin !== existing.account_enabled ||
          nextStatus !== existing.status ||
          nextLoginEmail !== existing.login_email));

    if (needsAuthOperation) {
      if (!hasServiceRoleKey()) {
        return NextResponse.json(
          {
            error:
              'SUPABASE_SERVICE_ROLE_KEY is required on the server to provision, update password, or toggle Auth access for Employee accounts.',
          },
          { status: 503 }
        );
      }
      const adminClient = createAdminClient();

      if (!existing.user_id && v.enableLogin) {
        if (trimmedPassword.length < 6) {
          return NextResponse.json(
            { error: 'Password of at least 6 characters is required to create a login account.' },
            { status: 400 }
          );
        }
        const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
          email: nextLoginEmail,
          password: trimmedPassword,
          email_confirm: true,
          user_metadata: { full_name: v.name ?? existing.name },
          app_metadata: { role: 'Employee' },
          ...(nextEnableLogin ? {} : { ban_duration: '876000h' }),
        });
        if (createErr || !created.user) {
          return NextResponse.json(
            { error: createErr?.message ?? 'Unable to create linked Auth user.' },
            { status: 400 }
          );
        }
        nextUserId = created.user.id;
        nextAccountId = existing.account_id ?? `ACC-${Date.now()}`;
        await adminClient.from('profiles').upsert({
          id: nextUserId,
          full_name: v.name ?? existing.name,
          email: nextLoginEmail,
          role: 'Employee',
          is_active: nextEnableLogin,
        });
      } else if (existing.user_id) {
        const updatePayload: Record<string, unknown> = {
          email: nextLoginEmail,
          ban_duration: nextEnableLogin ? 'none' : '876000h',
          user_metadata: { full_name: v.name ?? existing.name },
        };
        if (trimmedPassword) {
          if (trimmedPassword.length < 6) {
            return NextResponse.json(
              { error: 'New password must be at least 6 characters.' },
              { status: 400 }
            );
          }
          updatePayload.password = trimmedPassword;
        }
        const { error: updErr } = await adminClient.auth.admin.updateUserById(
          existing.user_id,
          updatePayload
        );
        if (updErr) {
          return NextResponse.json({ error: updErr.message }, { status: 400 });
        }
        await adminClient
          .from('profiles')
          .update({
            full_name: v.name ?? existing.name,
            email: nextLoginEmail,
            is_active: nextEnableLogin,
          })
          .eq('id', existing.user_id);
      }
    }

    const today = new Date().toISOString().slice(0, 10);
    const { data: updated, error: updateError } = await auth.supabase
      .from('counsellors')
      .update({
        user_id: nextUserId,
        account_id: nextAccountId,
        name: v.name ?? existing.name,
        email: (v.email ?? existing.email).toLowerCase(),
        login_email: nextUserId || v.enableLogin ? nextLoginEmail : existing.login_email,
        phone: v.phone !== undefined ? toE164PhoneNumber(v.phone) : existing.phone,
        specialization: v.specialization ?? existing.specialization,
        status: nextStatus,
        avatar_initials: v.name ? getInitials(v.name) || 'CN' : existing.avatar_initials,
        target_conversions: v.targetConversions ?? existing.target_conversions,
        account_enabled: nextEnableLogin,
        deactivated_at: nextEnableLogin ? null : existing.deactivated_at ?? today,
      })
      .eq('id', v.id)
      .select()
      .single();

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 400 });
    }

    let savedPermissions = undefined;
    if (v.permissions) {
      savedPermissions = await upsertEmployeePermissionRows(
        auth.supabase,
        updated.id,
        v.permissions,
        auth.user.id,
        false
      );
    }

    await auth.supabase.from('activity_logs').insert({
      entity_type: 'counsellor',
      entity_id: updated.id,
      title: 'Employee Updated',
      description: `Updated employee ${updated.name} (Status: ${updated.status}, Access: ${updated.account_enabled ? 'Enabled' : 'Disabled'}).`,
      actor_id: auth.user.id,
      actor_name: auth.profile.full_name || 'Workspace Admin',
    });

    return NextResponse.json({ counsellor: updated, permissions: savedPermissions });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to update employee' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await verifyAdminCaller();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Employee id is required.' }, { status: 400 });
    }

    const { data: existing, error: fetchErr } = await auth.supabase
      .from('counsellors')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
    }

    const { error: delErr } = await auth.supabase.from('counsellors').delete().eq('id', id);
    if (delErr) {
      return NextResponse.json({ error: delErr.message }, { status: 400 });
    }

    if (existing.user_id && hasServiceRoleKey()) {
      const adminClient = createAdminClient();
      await adminClient.auth.admin.updateUserById(existing.user_id, {
        ban_duration: '876000h',
      });
      await adminClient
        .from('profiles')
        .update({ is_active: false })
        .eq('id', existing.user_id);
    }

    await auth.supabase.from('activity_logs').insert({
      entity_type: 'counsellor',
      entity_id: id,
      title: 'Employee Removed',
      description: `Removed employee ${existing.name}.`,
      actor_id: auth.user.id,
      actor_name: auth.profile.full_name || 'Workspace Admin',
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to delete employee' },
      { status: 500 }
    );
  }
}
