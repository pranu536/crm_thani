-- Admin-Controlled "Manage All Leads & Assign Employees" Permission
-- Stored per-employee in public.employee_permissions (module_key = 'leads_manage_all').
-- Default: disabled (no row or all booleans false). Only Admins can grant or revoke it.

create or replace function private.can_manage_all_leads()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cid uuid;
  v_module_enabled boolean;
begin
  if (select private.is_admin()) then
    return true;
  end if;

  v_cid := (select private.current_counsellor_id());
  if v_cid is null then
    return false;
  end if;

  select ma.employee_enabled
  into v_module_enabled
  from public.crm_modules_access ma
  where ma.module_key = 'leads';

  if v_module_enabled is false then
    return false;
  end if;

  return exists (
    select 1
    from public.employee_permissions ep
    where ep.counsellor_id = v_cid
      and ep.module_key = 'leads_manage_all'
      and ep.can_view = true
  );
end;
$$;

create or replace function private.has_module_permission(p_module text, p_action text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cid uuid;
  v_module_enabled boolean;
  v_perm public.employee_permissions%rowtype;
begin
  if (select private.is_admin()) then
    return true;
  end if;

  if p_module = 'employees' then
    return false;
  end if;

  v_cid := (select private.current_counsellor_id());
  if v_cid is null then
    return false;
  end if;

  select ma.employee_enabled
  into v_module_enabled
  from public.crm_modules_access ma
  where ma.module_key = p_module;

  if v_module_enabled is false then
    return false;
  end if;

  -- When "Manage All Leads & Assign Employees" is granted, the employee can
  -- view, create, and edit leads across the CRM even if baseline flags differ.
  if p_module = 'leads'
    and p_action in ('view', 'create', 'edit')
    and (select private.can_manage_all_leads())
  then
    return true;
  end if;

  select *
  into v_perm
  from public.employee_permissions ep
  where ep.counsellor_id = v_cid
    and ep.module_key = p_module;

  if not found then
    return false;
  end if;

  case p_action
    when 'view' then return v_perm.can_view;
    when 'create' then return v_perm.can_view and v_perm.can_create;
    when 'edit' then return v_perm.can_view and v_perm.can_edit;
    when 'delete' then return v_perm.can_view and v_perm.can_delete;
    else return false;
  end case;
end;
$$;

create or replace function private.can_access_lead(p_lead_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.is_admin())
    or exists (
      select 1
      from public.leads l
      where l.id = p_lead_id
        and (
          (select private.can_manage_all_leads())
          or l.assigned_counsellor_id = (select private.current_counsellor_id())
        )
    );
$$;

-- Allow employees with Manage All Leads & Assign Employees to view active/assigned
-- employee details for lead assignment dropdowns and lead progress ownership display.
-- Write operations on public.counsellors remain strictly Admin-only.
drop policy if exists counsellors_select_policy on public.counsellors;
create policy counsellors_select_policy
on public.counsellors
for select
to authenticated
using (
  (select private.is_admin())
  or (select private.can_manage_all_leads())
  or (
    user_id = (select auth.uid())
    and (select private.is_active_user())
  )
);

-- Leads RLS policies: full CRM lead visibility/management & assignment when
-- leads_manage_all is enabled; strictly assigned-only otherwise.
drop policy if exists leads_select_policy on public.leads;
create policy leads_select_policy
on public.leads
for select
to authenticated
using (
  (select private.is_admin())
  or (select private.can_manage_all_leads())
  or (
    (select private.has_module_permission('leads', 'view'))
    and assigned_counsellor_id = (select private.current_counsellor_id())
  )
);

drop policy if exists leads_insert_policy on public.leads;
create policy leads_insert_policy
on public.leads
for insert
to authenticated
with check (
  (select private.is_admin())
  or (select private.can_manage_all_leads())
  or (
    (select private.has_module_permission('leads', 'create'))
    and assigned_counsellor_id is not null
    and assigned_counsellor_id = (select private.current_counsellor_id())
  )
);

drop policy if exists leads_update_policy on public.leads;
create policy leads_update_policy
on public.leads
for update
to authenticated
using (
  (select private.is_admin())
  or (select private.can_manage_all_leads())
  or (
    (select private.has_module_permission('leads', 'edit'))
    and assigned_counsellor_id = (select private.current_counsellor_id())
  )
)
with check (
  (select private.is_admin())
  or (select private.can_manage_all_leads())
  or (
    (select private.has_module_permission('leads', 'edit'))
    and assigned_counsellor_id is not null
    and assigned_counsellor_id = (select private.current_counsellor_id())
  )
);

drop policy if exists leads_delete_policy on public.leads;
create policy leads_delete_policy
on public.leads
for delete
to authenticated
using (
  (select private.is_admin())
  or (
    (select private.has_module_permission('leads', 'delete'))
    and (
      (select private.can_manage_all_leads())
      or assigned_counsellor_id = (select private.current_counsellor_id())
    )
  )
);

-- Follow-ups RLS: permitted employees can create/manage follow-ups on any lead
-- and assign the follow-up to any active employee or unassigned.
drop policy if exists follow_ups_insert_policy on public.follow_ups;
create policy follow_ups_insert_policy
on public.follow_ups
for insert
to authenticated
with check (
  (select private.is_admin())
  or (
    subject_type = 'Lead'
    and (select private.can_manage_all_leads())
    and (select private.can_access_lead(follow_ups.lead_id))
  )
  or (
    assigned_counsellor_id = (select private.current_counsellor_id())
    and (
      (
        subject_type = 'Customer'
        and (select private.has_module_permission('clients', 'edit'))
        and (select private.can_access_client(follow_ups.client_id))
      )
      or (
        subject_type = 'Lead'
        and (select private.has_module_permission('leads', 'edit'))
        and (select private.can_access_lead(follow_ups.lead_id))
      )
    )
  )
);

-- Allow lead conversion (Won -> Client) by employees with Manage All Leads & Assign Employees,
-- preserving the lead's assigned employee on the resulting client without loosening direct /clients creation.
drop policy if exists clients_insert_policy on public.clients;
create policy clients_insert_policy
on public.clients
for insert
to authenticated
with check (
  (select private.is_admin())
  or (
    (select private.has_module_permission('clients', 'create'))
    and assigned_counsellor_id is not null
    and assigned_counsellor_id = (select private.current_counsellor_id())
  )
  or (
    source_lead_id is not null
    and (select private.can_manage_all_leads())
    and exists (
      select 1
      from public.leads l
      where l.id = source_lead_id
    )
  )
);

-- Harden leads_manage_all rows: ensure no non-admin can grant it via table policies (already admin-only),
-- and document the reserved key in comment.
comment on function private.can_manage_all_leads() is
  'Returns true for active Admins or active Employees explicitly granted the leads_manage_all permission while the Leads module is enabled.';
