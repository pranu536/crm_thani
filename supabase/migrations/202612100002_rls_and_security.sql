-- Thani Immigrations CRM: Row Level Security (RLS) & Database Access Policies
-- Enforces strict Admin vs. Counsellor isolation at the database layer.

-- Lock down default table privileges and grant explicit authenticated access
revoke all on all tables in schema public from anon;
revoke all on all routines in schema public from anon;

grant select, insert, update, delete on
  public.profiles,
  public.counsellors,
  public.leads,
  public.clients,
  public.follow_ups,
  public.appointments,
  public.quotations,
  public.invoices,
  public.invoice_payments,
  public.assignment_history,
  public.activity_logs,
  public.workspace_settings
to authenticated;

-- Private authorization helper functions (kept in unexposed schema `private`)
create or replace function private.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
  );
$$;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'Admin'
      and p.is_active = true
  );
$$;

create or replace function private.current_counsellor_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id
  from public.counsellors c
  join public.profiles p on p.id = c.user_id
  where c.user_id = (select auth.uid())
    and p.role = 'Counsellor'
    and p.is_active = true
    and c.status <> 'Inactive'
    and c.account_enabled = true
  limit 1;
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
        and l.assigned_counsellor_id = (select private.current_counsellor_id())
    );
$$;

create or replace function private.can_access_client(p_client_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.is_admin())
    or exists (
      select 1
      from public.clients c
      where c.id = p_client_id
        and c.assigned_counsellor_id = (select private.current_counsellor_id())
    );
$$;

create or replace function private.can_access_quotation(p_lead_id uuid, p_client_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select private.is_admin()) then true
    when p_client_id is not null then (select private.can_access_client(p_client_id))
    when p_lead_id is not null then coalesce(
      (
        select case
          when l.converted_client_id is not null then (select private.can_access_client(l.converted_client_id))
          else l.assigned_counsellor_id = (select private.current_counsellor_id())
        end
        from public.leads l
        where l.id = p_lead_id
      ),
      false
    )
    else false
  end;
$$;

revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
revoke all on all functions in schema private from public, anon;
grant execute on function
  private.is_active_user(),
  private.is_admin(),
  private.current_counsellor_id(),
  private.can_access_lead(uuid),
  private.can_access_client(uuid),
  private.can_access_quotation(uuid, uuid)
to authenticated;

-- Enable RLS on all CRM tables
alter table public.profiles enable row level security;
alter table public.counsellors enable row level security;
alter table public.leads enable row level security;
alter table public.clients enable row level security;
alter table public.follow_ups enable row level security;
alter table public.appointments enable row level security;
alter table public.quotations enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_payments enable row level security;
alter table public.assignment_history enable row level security;
alter table public.activity_logs enable row level security;
alter table public.workspace_settings enable row level security;

-- 1. PROFILES
drop policy if exists "profiles_select_policy" on public.profiles;
create policy "profiles_select_policy" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));

drop policy if exists "profiles_insert_policy" on public.profiles;
create policy "profiles_insert_policy" on public.profiles
  for insert to authenticated
  with check ((select private.is_admin()));

drop policy if exists "profiles_update_policy" on public.profiles;
create policy "profiles_update_policy" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()))
  with check (id = (select auth.uid()) or (select private.is_admin()));

drop policy if exists "profiles_delete_policy" on public.profiles;
create policy "profiles_delete_policy" on public.profiles
  for delete to authenticated
  using ((select private.is_admin()));

-- 2. COUNSELLORS
drop policy if exists "counsellors_select_policy" on public.counsellors;
create policy "counsellors_select_policy" on public.counsellors
  for select to authenticated
  using (
    (select private.is_admin())
    or (user_id = (select auth.uid()) and (select private.is_active_user()))
  );

drop policy if exists "counsellors_insert_policy" on public.counsellors;
create policy "counsellors_insert_policy" on public.counsellors
  for insert to authenticated
  with check ((select private.is_admin()));

drop policy if exists "counsellors_update_policy" on public.counsellors;
create policy "counsellors_update_policy" on public.counsellors
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists "counsellors_delete_policy" on public.counsellors;
create policy "counsellors_delete_policy" on public.counsellors
  for delete to authenticated
  using ((select private.is_admin()));

-- 3. LEADS
drop policy if exists "leads_select_policy" on public.leads;
create policy "leads_select_policy" on public.leads
  for select to authenticated
  using (
    (select private.is_admin())
    or assigned_counsellor_id = (select private.current_counsellor_id())
  );

drop policy if exists "leads_insert_policy" on public.leads;
create policy "leads_insert_policy" on public.leads
  for insert to authenticated
  with check (
    (select private.is_admin())
    or (
      assigned_counsellor_id is not null
      and assigned_counsellor_id = (select private.current_counsellor_id())
    )
  );

drop policy if exists "leads_update_policy" on public.leads;
create policy "leads_update_policy" on public.leads
  for update to authenticated
  using (
    (select private.is_admin())
    or assigned_counsellor_id = (select private.current_counsellor_id())
  )
  with check (
    (select private.is_admin())
    or assigned_counsellor_id = (select private.current_counsellor_id())
  );

drop policy if exists "leads_delete_policy" on public.leads;
create policy "leads_delete_policy" on public.leads
  for delete to authenticated
  using ((select private.is_admin()));

-- 4. CLIENTS
drop policy if exists "clients_select_policy" on public.clients;
create policy "clients_select_policy" on public.clients
  for select to authenticated
  using (
    (select private.is_admin())
    or assigned_counsellor_id = (select private.current_counsellor_id())
  );

drop policy if exists "clients_insert_policy" on public.clients;
create policy "clients_insert_policy" on public.clients
  for insert to authenticated
  with check (
    (select private.is_admin())
    or (
      assigned_counsellor_id is not null
      and assigned_counsellor_id = (select private.current_counsellor_id())
    )
  );

drop policy if exists "clients_update_policy" on public.clients;
create policy "clients_update_policy" on public.clients
  for update to authenticated
  using (
    (select private.is_admin())
    or assigned_counsellor_id = (select private.current_counsellor_id())
  )
  with check (
    (select private.is_admin())
    or assigned_counsellor_id = (select private.current_counsellor_id())
  );

drop policy if exists "clients_delete_policy" on public.clients;
create policy "clients_delete_policy" on public.clients
  for delete to authenticated
  using ((select private.is_admin()));

-- 5. FOLLOW-UPS
drop policy if exists "follow_ups_select_policy" on public.follow_ups;
create policy "follow_ups_select_policy" on public.follow_ups
  for select to authenticated
  using (
    (select private.is_admin())
    or (subject_type = 'Customer' and (select private.can_access_client(client_id)))
    or (subject_type = 'Lead' and (select private.can_access_lead(lead_id)))
  );

drop policy if exists "follow_ups_insert_policy" on public.follow_ups;
create policy "follow_ups_insert_policy" on public.follow_ups
  for insert to authenticated
  with check (
    (select private.is_admin())
    or (
      assigned_counsellor_id = (select private.current_counsellor_id())
      and (
        (subject_type = 'Customer' and (select private.can_access_client(client_id)))
        or (subject_type = 'Lead' and (select private.can_access_lead(lead_id)))
      )
    )
  );

drop policy if exists "follow_ups_update_policy" on public.follow_ups;
create policy "follow_ups_update_policy" on public.follow_ups
  for update to authenticated
  using (
    (select private.is_admin())
    or (subject_type = 'Customer' and (select private.can_access_client(client_id)))
    or (subject_type = 'Lead' and (select private.can_access_lead(lead_id)))
  )
  with check (
    (select private.is_admin())
    or (
      (subject_type = 'Customer' and (select private.can_access_client(client_id)))
      or (subject_type = 'Lead' and (select private.can_access_lead(lead_id)))
    )
  );

drop policy if exists "follow_ups_delete_policy" on public.follow_ups;
create policy "follow_ups_delete_policy" on public.follow_ups
  for delete to authenticated
  using (
    (select private.is_admin())
    or (subject_type = 'Customer' and (select private.can_access_client(client_id)))
    or (subject_type = 'Lead' and (select private.can_access_lead(lead_id)))
  );

-- 6. APPOINTMENTS
drop policy if exists "appointments_select_policy" on public.appointments;
create policy "appointments_select_policy" on public.appointments
  for select to authenticated
  using (
    (select private.is_admin())
    or (select private.can_access_client(client_id))
  );

drop policy if exists "appointments_insert_policy" on public.appointments;
create policy "appointments_insert_policy" on public.appointments
  for insert to authenticated
  with check (
    (select private.is_admin())
    or (
      counsellor_id = (select private.current_counsellor_id())
      and (select private.can_access_client(client_id))
    )
  );

drop policy if exists "appointments_update_policy" on public.appointments;
create policy "appointments_update_policy" on public.appointments
  for update to authenticated
  using (
    (select private.is_admin())
    or (select private.can_access_client(client_id))
  )
  with check (
    (select private.is_admin())
    or (
      counsellor_id = (select private.current_counsellor_id())
      and (select private.can_access_client(client_id))
    )
  );

drop policy if exists "appointments_delete_policy" on public.appointments;
create policy "appointments_delete_policy" on public.appointments
  for delete to authenticated
  using ((select private.is_admin()));

-- 7. QUOTATIONS
drop policy if exists "quotations_select_policy" on public.quotations;
create policy "quotations_select_policy" on public.quotations
  for select to authenticated
  using ((select private.can_access_quotation(lead_id, client_id)));

drop policy if exists "quotations_insert_policy" on public.quotations;
create policy "quotations_insert_policy" on public.quotations
  for insert to authenticated
  with check ((select private.can_access_quotation(lead_id, client_id)));

drop policy if exists "quotations_update_policy" on public.quotations;
create policy "quotations_update_policy" on public.quotations
  for update to authenticated
  using ((select private.can_access_quotation(lead_id, client_id)))
  with check ((select private.can_access_quotation(lead_id, client_id)));

drop policy if exists "quotations_delete_policy" on public.quotations;
create policy "quotations_delete_policy" on public.quotations
  for delete to authenticated
  using ((select private.is_admin()));

-- 8. INVOICES (Admin full management; Counsellors read-only for assigned clients)
drop policy if exists "invoices_select_policy" on public.invoices;
create policy "invoices_select_policy" on public.invoices
  for select to authenticated
  using (
    (select private.is_admin())
    or (select private.can_access_client(client_id))
  );

drop policy if exists "invoices_insert_policy" on public.invoices;
create policy "invoices_insert_policy" on public.invoices
  for insert to authenticated
  with check ((select private.is_admin()));

drop policy if exists "invoices_update_policy" on public.invoices;
create policy "invoices_update_policy" on public.invoices
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists "invoices_delete_policy" on public.invoices;
create policy "invoices_delete_policy" on public.invoices
  for delete to authenticated
  using ((select private.is_admin()));

-- 9. INVOICE PAYMENTS (Admin full management; Counsellors read-only for accessible invoices)
drop policy if exists "invoice_payments_select_policy" on public.invoice_payments;
create policy "invoice_payments_select_policy" on public.invoice_payments
  for select to authenticated
  using (
    (select private.is_admin())
    or exists (
      select 1
      from public.invoices i
      where i.id = invoice_id
        and (select private.can_access_client(i.client_id))
    )
  );

drop policy if exists "invoice_payments_insert_policy" on public.invoice_payments;
create policy "invoice_payments_insert_policy" on public.invoice_payments
  for insert to authenticated
  with check ((select private.is_admin()));

drop policy if exists "invoice_payments_update_policy" on public.invoice_payments;
create policy "invoice_payments_update_policy" on public.invoice_payments
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists "invoice_payments_delete_policy" on public.invoice_payments;
create policy "invoice_payments_delete_policy" on public.invoice_payments
  for delete to authenticated
  using ((select private.is_admin()));

-- 10. ASSIGNMENT HISTORY (Read scoped; written by server trigger / Admin)
drop policy if exists "assignment_history_select_policy" on public.assignment_history;
create policy "assignment_history_select_policy" on public.assignment_history
  for select to authenticated
  using (
    (select private.is_admin())
    or (entity_type = 'lead' and (select private.can_access_lead(lead_id)))
    or (entity_type = 'client' and (select private.can_access_client(client_id)))
  );

drop policy if exists "assignment_history_insert_policy" on public.assignment_history;
create policy "assignment_history_insert_policy" on public.assignment_history
  for insert to authenticated
  with check ((select private.is_admin()));

-- 11. ACTIVITY LOGS
drop policy if exists "activity_logs_select_policy" on public.activity_logs;
create policy "activity_logs_select_policy" on public.activity_logs
  for select to authenticated
  using (
    (select private.is_admin())
    or (lead_id is not null and (select private.can_access_lead(lead_id)))
    or (client_id is not null and (select private.can_access_client(client_id)))
    or actor_id = (select auth.uid())
  );

drop policy if exists "activity_logs_insert_policy" on public.activity_logs;
create policy "activity_logs_insert_policy" on public.activity_logs
  for insert to authenticated
  with check (
    (select private.is_admin())
    or (
      actor_id = (select auth.uid())
      and (select private.is_active_user())
    )
  );

drop policy if exists "activity_logs_delete_policy" on public.activity_logs;
create policy "activity_logs_delete_policy" on public.activity_logs
  for delete to authenticated
  using ((select private.is_admin()));

-- 12. WORKSPACE SETTINGS (Readable by active users; writable ONLY by Admin)
drop policy if exists "workspace_settings_select_policy" on public.workspace_settings;
create policy "workspace_settings_select_policy" on public.workspace_settings
  for select to authenticated
  using ((select private.is_active_user()));

drop policy if exists "workspace_settings_insert_policy" on public.workspace_settings;
create policy "workspace_settings_insert_policy" on public.workspace_settings
  for insert to authenticated
  with check ((select private.is_admin()));

drop policy if exists "workspace_settings_update_policy" on public.workspace_settings;
create policy "workspace_settings_update_policy" on public.workspace_settings
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
