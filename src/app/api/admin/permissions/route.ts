import { NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyAdminCaller, upsertEmployeePermissionRows } from '@/lib/supabase/admin-auth';
import {
  CRM_MODULE_REGISTRY,
  normalizeGlobalModuleAvailability,
} from '@/lib/permissions';
import {
  mapEmployeePermissionRows,
  mapModuleAccessRows,
  type DbCrmModuleAccessRow,
  type DbEmployeePermissionRow,
} from '@/lib/supabase/mappers';

const actionSchema = z.object({
  view: z.boolean(),
  create: z.boolean(),
  edit: z.boolean(),
  delete: z.boolean(),
});

const updatePermissionsSchema = z.object({
  globalModules: z.record(z.string(), z.boolean()).optional(),
  counsellorId: z.string().uuid().optional(),
  permissions: z.record(z.string(), actionSchema).optional(),
});

export async function GET() {
  try {
    const auth = await verifyAdminCaller();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const [modulesRes, permsRes] = await Promise.all([
      auth.supabase.from('crm_modules_access').select('module_key, employee_enabled'),
      auth.supabase
        .from('employee_permissions')
        .select('counsellor_id, module_key, can_view, can_create, can_edit, can_delete'),
    ]);

    if (modulesRes.error) {
      return NextResponse.json({ error: modulesRes.error.message }, { status: 400 });
    }
    if (permsRes.error) {
      return NextResponse.json({ error: permsRes.error.message }, { status: 400 });
    }

    return NextResponse.json({
      globalModules: mapModuleAccessRows((modulesRes.data ?? []) as DbCrmModuleAccessRow[]),
      employeePermissions: mapEmployeePermissionRows(
        (permsRes.data ?? []) as DbEmployeePermissionRow[]
      ),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to fetch permissions' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const auth = await verifyAdminCaller();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const parsed = updatePermissionsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid permissions payload.' },
        { status: 400 }
      );
    }

    const { globalModules, counsellorId, permissions } = parsed.data;
    let savedGlobalModules = undefined;
    let savedEmployeePermissions = undefined;

    if (globalModules) {
      const normalized = normalizeGlobalModuleAvailability(globalModules);
      const moduleRows = CRM_MODULE_REGISTRY.map((mod) => ({
        module_key: mod.key,
        employee_enabled: mod.adminOnly ? false : normalized[mod.key] !== false,
        updated_by: auth.user.id,
      }));
      const { error: modErr } = await auth.supabase
        .from('crm_modules_access')
        .upsert(moduleRows, { onConflict: 'module_key' });
      if (modErr) {
        return NextResponse.json({ error: modErr.message }, { status: 400 });
      }
      savedGlobalModules = normalized;
    }

    if (counsellorId && permissions) {
      const { data: targetEmployee, error: empErr } = await auth.supabase
        .from('counsellors')
        .select('id, name')
        .eq('id', counsellorId)
        .single();

      if (empErr || !targetEmployee) {
        return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
      }

      savedEmployeePermissions = await upsertEmployeePermissionRows(
        auth.supabase,
        counsellorId,
        permissions,
        auth.user.id,
        false
      );

      await auth.supabase.from('activity_logs').insert({
        entity_type: 'counsellor',
        entity_id: counsellorId,
        title: 'Employee Permissions Updated',
        description: `Updated CRM module permissions for ${targetEmployee.name}.`,
        actor_id: auth.user.id,
        actor_name: auth.profile.full_name || 'Workspace Admin',
      });
    } else if (globalModules) {
      await auth.supabase.from('activity_logs').insert({
        entity_type: 'counsellor',
        entity_id: auth.user.id,
        title: 'CRM Module Access Updated',
        description: 'Updated workspace module availability for Employee accounts.',
        actor_id: auth.user.id,
        actor_name: auth.profile.full_name || 'Workspace Admin',
      });
    }

    return NextResponse.json({
      ok: true,
      globalModules: savedGlobalModules,
      permissions: savedEmployeePermissions,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to save permissions' },
      { status: 500 }
    );
  }
}
