-- Thani Immigrations CRM: Dynamic Per-Employee Module & Action Permissions
-- Additive migration preserving existing data, roles, ownership rules, and workflows.

-- 1. Global CRM module availability for Employees (Admin always has full access)
create table if not exists public.crm_modules_access (
  module_key text primary key,
  employee_enabled boolean not null default true,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_crm_modules_access_updated_at on public.crm_modules_access;
create trigger trg_crm_modules_access_updated_at
  before update on public.crm_modules_access
  for each row execute function private.set_updated_at();

insert into public.crm_modules_access (module_key, employee_enabled)
values
  ('dashboard', true),
  ('leads', true),
  ('clients', true),
  ('employees', false),
  ('appointments', true),
  ('quotations', true),
  ('invoices', true),
  ('reports', true),
  ('settings', true)
on conflict (module_key) do nothing;

-- 2. Individual Employee module & action permissions
create table if not exists public.employee_permissions (
  counsellor_id uuid not null references public.counsellors(id) on delete cascade,
  module_key text not null,
  can_view boolean not null default false,
  can_create boolean not null default false,
  can_edit boolean not null default false,
  can_delete boolean not null default false,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (counsellor_id, module_key)
);

create index if not exists idx_employee_permissions_module_key
  on public.employee_permissions (module_key);

drop trigger if exists trg_employee_permissions_updated_at on public.employee_permissions;
create trigger trg_employee_permissions_updated_at
  before update on public.employee_permissions
  for each row execute function private.set_updated_at();

-- Preserve existing baseline capabilities for pre-existing employee records
insert into public.employee_permissions (
  counsellor_id, module_key, can_view, can_create, can_edit, can_delete
)
select c.id, m.module_key, m.can_view, m.can_create, m.can_edit, m.can_delete
from public.counsellors c
cross join (
  values
    ('dashboard', true, false, false, false),
    ('leads', true, true, true, false),
    ('clients', true, true, true, false),
    ('employees', false, false, false, false),
    ('appointments', true, true, true, false),
    ('quotations', true, true, true, false),
    ('invoices', true, false, false, false),
    ('reports', false, false, false, false),
    ('settings', true, false, true, false)
) as m(module_key, can_view, can_create, can_edit, can_delete)
on conflict (counsellor_id, module_key) do nothing;

-- 3. Grants & RLS on permission tables
revoke all on public.crm_modules_access, public.employee_permissions from anon, public;
grant select, insert, update, delete on public.crm_modules_access, public.employee_permissions to authenticated;

alter table public.crm_modules_access enable row level security;
alter table public.employee_permissions enable row level security;

drop policy if exists "crm_modules_access_select_policy" on public.crm_modules_access;
create policy "crm_modules_access_select_policy" on public.crm_modules_access
  for select to authenticated
  using ((select private.is_active_user()));

drop policy if exists "crm_modules_access_insert_policy" on public.crm_modules_access;
create policy "crm_modules_access_insert_policy" on public.crm_modules_access
  for insert to authenticated
  with check ((select private.is_admin()));

drop policy if exists "crm_modules_access_update_policy" on public.crm_modules_access;
create policy "crm_modules_access_update_policy" on public.crm_modules_access
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists "crm_modules_access_delete_policy" on public.crm_modules_access;
create policy "crm_modules_access_delete_policy" on public.crm_modules_access
  for delete to authenticated
  using ((select private.is_admin()));

drop policy if exists "employee_permissions_select_policy" on public.employee_permissions;
create policy "employee_permissions_select_policy" on public.employee_permissions
  for select to authenticated
  using (
    (select private.is_admin())
    or counsellor_id = (select private.current_counsellor_id())
  );

drop policy if exists "employee_permissions_insert_policy" on public.employee_permissions;
create policy "employee_permissions_insert_policy" on public.employee_permissions
  for insert to authenticated
  with check ((select private.is_admin()));

drop policy if exists "employee_permissions_update_policy" on public.employee_permissions;
create policy "employee_permissions_update_policy" on public.employee_permissions
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists "employee_permissions_delete_policy" on public.employee_permissions;
create policy "employee_permissions_delete_policy" on public.employee_permissions
  for delete to authenticated
  using ((select private.is_admin()));

-- 4. Private authorization check used by RLS across modules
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

  -- Employees module and Admin/Security settings can never be delegated to non-Admins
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

revoke all on function private.has_module_permission(text, text) from public, anon;
grant execute on function private.has_module_permission(text, text) to authenticated;

-- 5. Enforce dynamic module/action permissions alongside existing record-ownership RLS
-- LEADS
drop policy if exists "leads_select_policy" on public.leads;
create policy "leads_select_policy" on public.leads
  for select to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.has_module_permission('leads', 'view'))
      and assigned_counsellor_id = (select private.current_counsellor_id())
    )
  );

drop policy if exists "leads_insert_policy" on public.leads;
create policy "leads_insert_policy" on public.leads
  for insert to authenticated
  with check (
    (select private.is_admin())
    or (
      (select private.has_module_permission('leads', 'create'))
      and assigned_counsellor_id is not null
      and assigned_counsellor_id = (select private.current_counsellor_id())
    )
  );

drop policy if exists "leads_update_policy" on public.leads;
create policy "leads_update_policy" on public.leads
  for update to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.has_module_permission('leads', 'edit'))
      and assigned_counsellor_id = (select private.current_counsellor_id())
    )
  )
  with check (
    (select private.is_admin())
    or (
      (select private.has_module_permission('leads', 'edit'))
      and assigned_counsellor_id = (select private.current_counsellor_id())
    )
  );

drop policy if exists "leads_delete_policy" on public.leads;
create policy "leads_delete_policy" on public.leads
  for delete to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.has_module_permission('leads', 'delete'))
      and assigned_counsellor_id = (select private.current_counsellor_id())
    )
  );

-- CLIENTS
drop policy if exists "clients_select_policy" on public.clients;
create policy "clients_select_policy" on public.clients
  for select to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.has_module_permission('clients', 'view'))
      and assigned_counsellor_id = (select private.current_counsellor_id())
    )
  );

drop policy if exists "clients_insert_policy" on public.clients;
create policy "clients_insert_policy" on public.clients
  for insert to authenticated
  with check (
    (select private.is_admin())
    or (
      (select private.has_module_permission('clients', 'create'))
      and assigned_counsellor_id is not null
      and assigned_counsellor_id = (select private.current_counsellor_id())
    )
  );

drop policy if exists "clients_update_policy" on public.clients;
create policy "clients_update_policy" on public.clients
  for update to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.has_module_permission('clients', 'edit'))
      and assigned_counsellor_id = (select private.current_counsellor_id())
    )
  )
  with check (
    (select private.is_admin())
    or (
      (select private.has_module_permission('clients', 'edit'))
      and assigned_counsellor_id = (select private.current_counsellor_id())
    )
  );

drop policy if exists "clients_delete_policy" on public.clients;
create policy "clients_delete_policy" on public.clients
  for delete to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.has_module_permission('clients', 'delete'))
      and assigned_counsellor_id = (select private.current_counsellor_id())
    )
  );

-- FOLLOW-UPS (scoped to parent Lead or Client permissions + ownership)
drop policy if exists "follow_ups_select_policy" on public.follow_ups;
create policy "follow_ups_select_policy" on public.follow_ups
  for select to authenticated
  using (
    (select private.is_admin())
    or (
      subject_type = 'Customer'
      and (select private.has_module_permission('clients', 'view'))
      and (select private.can_access_client(client_id))
    )
    or (
      subject_type = 'Lead'
      and (select private.has_module_permission('leads', 'view'))
      and (select private.can_access_lead(lead_id))
    )
  );

drop policy if exists "follow_ups_insert_policy" on public.follow_ups;
create policy "follow_ups_insert_policy" on public.follow_ups
  for insert to authenticated
  with check (
    (select private.is_admin())
    or (
      assigned_counsellor_id = (select private.current_counsellor_id())
      and (
        (
          subject_type = 'Customer'
          and (select private.has_module_permission('clients', 'edit'))
          and (select private.can_access_client(client_id))
        )
        or (
          subject_type = 'Lead'
          and (select private.has_module_permission('leads', 'edit'))
          and (select private.can_access_lead(lead_id))
        )
      )
    )
  );

drop policy if exists "follow_ups_update_policy" on public.follow_ups;
create policy "follow_ups_update_policy" on public.follow_ups
  for update to authenticated
  using (
    (select private.is_admin())
    or (
      subject_type = 'Customer'
      and (select private.has_module_permission('clients', 'edit'))
      and (select private.can_access_client(client_id))
    )
    or (
      subject_type = 'Lead'
      and (select private.has_module_permission('leads', 'edit'))
      and (select private.can_access_lead(lead_id))
    )
  )
  with check (
    (select private.is_admin())
    or (
      subject_type = 'Customer'
      and (select private.has_module_permission('clients', 'edit'))
      and (select private.can_access_client(client_id))
    )
    or (
      subject_type = 'Lead'
      and (select private.has_module_permission('leads', 'edit'))
      and (select private.can_access_lead(lead_id))
    )
  );

drop policy if exists "follow_ups_delete_policy" on public.follow_ups;
create policy "follow_ups_delete_policy" on public.follow_ups
  for delete to authenticated
  using (
    (select private.is_admin())
    or (
      subject_type = 'Customer'
      and (select private.has_module_permission('clients', 'edit'))
      and (select private.can_access_client(client_id))
    )
    or (
      subject_type = 'Lead'
      and (select private.has_module_permission('leads', 'edit'))
      and (select private.can_access_lead(lead_id))
    )
  );

-- APPOINTMENTS
drop policy if exists "appointments_select_policy" on public.appointments;
create policy "appointments_select_policy" on public.appointments
  for select to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.has_module_permission('appointments', 'view'))
      and (select private.can_access_client(client_id))
    )
  );

drop policy if exists "appointments_insert_policy" on public.appointments;
create policy "appointments_insert_policy" on public.appointments
  for insert to authenticated
  with check (
    (select private.is_admin())
    or (
      (select private.has_module_permission('appointments', 'create'))
      and counsellor_id = (select private.current_counsellor_id())
      and (select private.can_access_client(client_id))
    )
  );

drop policy if exists "appointments_update_policy" on public.appointments;
create policy "appointments_update_policy" on public.appointments
  for update to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.has_module_permission('appointments', 'edit'))
      and (select private.can_access_client(client_id))
    )
  )
  with check (
    (select private.is_admin())
    or (
      (select private.has_module_permission('appointments', 'edit'))
      and counsellor_id = (select private.current_counsellor_id())
      and (select private.can_access_client(client_id))
    )
  );

drop policy if exists "appointments_delete_policy" on public.appointments;
create policy "appointments_delete_policy" on public.appointments
  for delete to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.has_module_permission('appointments', 'delete'))
      and (select private.can_access_client(client_id))
    )
  );

-- QUOTATIONS
drop policy if exists "quotations_select_policy" on public.quotations;
create policy "quotations_select_policy" on public.quotations
  for select to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.has_module_permission('quotations', 'view'))
      and (select private.can_access_quotation(lead_id, client_id))
    )
  );

drop policy if exists "quotations_insert_policy" on public.quotations;
create policy "quotations_insert_policy" on public.quotations
  for insert to authenticated
  with check (
    (select private.is_admin())
    or (
      (select private.has_module_permission('quotations', 'create'))
      and (select private.can_access_quotation(lead_id, client_id))
    )
  );

drop policy if exists "quotations_update_policy" on public.quotations;
create policy "quotations_update_policy" on public.quotations
  for update to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.has_module_permission('quotations', 'edit'))
      and (select private.can_access_quotation(lead_id, client_id))
    )
  )
  with check (
    (select private.is_admin())
    or (
      (select private.has_module_permission('quotations', 'edit'))
      and (select private.can_access_quotation(lead_id, client_id))
    )
  );

drop policy if exists "quotations_delete_policy" on public.quotations;
create policy "quotations_delete_policy" on public.quotations
  for delete to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.has_module_permission('quotations', 'delete'))
      and (select private.can_access_quotation(lead_id, client_id))
    )
  );

-- INVOICES & INVOICE PAYMENTS
drop policy if exists "invoices_select_policy" on public.invoices;
create policy "invoices_select_policy" on public.invoices
  for select to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.has_module_permission('invoices', 'view'))
      and (select private.can_access_client(client_id))
    )
  );

drop policy if exists "invoices_insert_policy" on public.invoices;
create policy "invoices_insert_policy" on public.invoices
  for insert to authenticated
  with check (
    (select private.is_admin())
    or (
      (select private.has_module_permission('invoices', 'create'))
      and (select private.can_access_client(client_id))
    )
  );

drop policy if exists "invoices_update_policy" on public.invoices;
create policy "invoices_update_policy" on public.invoices
  for update to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.has_module_permission('invoices', 'edit'))
      and (select private.can_access_client(client_id))
    )
  )
  with check (
    (select private.is_admin())
    or (
      (select private.has_module_permission('invoices', 'edit'))
      and (select private.can_access_client(client_id))
    )
  );

drop policy if exists "invoices_delete_policy" on public.invoices;
create policy "invoices_delete_policy" on public.invoices
  for delete to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.has_module_permission('invoices', 'delete'))
      and (select private.can_access_client(client_id))
    )
  );

drop policy if exists "invoice_payments_select_policy" on public.invoice_payments;
create policy "invoice_payments_select_policy" on public.invoice_payments
  for select to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.has_module_permission('invoices', 'view'))
      and exists (
        select 1
        from public.invoices i
        where i.id = invoice_id
          and (select private.can_access_client(i.client_id))
      )
    )
  );

drop policy if exists "invoice_payments_insert_policy" on public.invoice_payments;
create policy "invoice_payments_insert_policy" on public.invoice_payments
  for insert to authenticated
  with check (
    (select private.is_admin())
    or (
      (select private.has_module_permission('invoices', 'edit'))
      and exists (
        select 1
        from public.invoices i
        where i.id = invoice_id
          and (select private.can_access_client(i.client_id))
      )
    )
  );

drop policy if exists "invoice_payments_update_policy" on public.invoice_payments;
create policy "invoice_payments_update_policy" on public.invoice_payments
  for update to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.has_module_permission('invoices', 'edit'))
      and exists (
        select 1
        from public.invoices i
        where i.id = invoice_id
          and (select private.can_access_client(i.client_id))
      )
    )
  )
  with check (
    (select private.is_admin())
    or (
      (select private.has_module_permission('invoices', 'edit'))
      and exists (
        select 1
        from public.invoices i
        where i.id = invoice_id
          and (select private.can_access_client(i.client_id))
      )
    )
  );

drop policy if exists "invoice_payments_delete_policy" on public.invoice_payments;
create policy "invoice_payments_delete_policy" on public.invoice_payments
  for delete to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.has_module_permission('invoices', 'delete'))
      and exists (
        select 1
        from public.invoices i
        where i.id = invoice_id
          and (select private.can_access_client(i.client_id))
      )
    )
  );
