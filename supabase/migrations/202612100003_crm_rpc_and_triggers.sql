-- Thani Immigrations CRM: Database Triggers, Auth Bootstrap & Atomic RPCs

-- 1. Auto-create profile when a new Supabase Auth user is created
-- IMPORTANT: Role comes strictly from raw_app_meta_data (server/admin only), never user_metadata!
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_name text;
begin
  v_role := case
    when (new.raw_app_meta_data ->> 'role') = 'Admin' then 'Admin'
    else 'Counsellor'
  end;
  v_name := coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1));

  insert into public.profiles (id, full_name, email, role, is_active, theme_preference)
  values (new.id, v_name, coalesce(new.email, new.id::text || '@user.local'), v_role, true, 'light')
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- 2. Prevent non-Admin users from changing their own role or active flag
create or replace function private.guard_profile_role_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Allow postgres / service_role direct migrations & admin jobs where auth.uid() is null
  if (select auth.uid()) is not null and not (select private.is_admin()) then
    if new.role is distinct from old.role or new.is_active is distinct from old.is_active then
      raise exception 'Unauthorized: only Administrators can modify user roles or activation status.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_guard_role on public.profiles;
create trigger trg_profiles_guard_role
  before update on public.profiles
  for each row execute function private.guard_profile_role_update();

-- 3. Secure Initial Admin Setup check & atomic single-time claim
create or replace function public.has_admin_account()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where role = 'Admin');
$$;

grant execute on function public.has_admin_account() to anon, authenticated;

create or replace function public.claim_initial_admin(p_full_name text default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Authentication required to claim initial Admin setup.';
  end if;

  -- Serialize concurrent setup attempts
  perform pg_advisory_xact_lock(9201441);

  if exists (select 1 from public.profiles where role = 'Admin') then
    return false;
  end if;

  update public.profiles
  set
    role = 'Admin',
    is_active = true,
    full_name = coalesce(nullif(trim(p_full_name), ''), full_name)
  where id = v_uid;

  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', 'Admin')
  where id = v_uid;

  return true;
end;
$$;

grant execute on function public.claim_initial_admin(text) to authenticated;

-- 4. Automatic assignment history trigger for Leads and Clients
create or replace function private.log_assignment_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prev_name text := 'Unassigned';
  v_new_name text := 'Unassigned';
  v_actor_id uuid := (select auth.uid());
  v_actor_name text := 'System';
  v_note text;
begin
  if tg_op = 'INSERT' and new.assigned_counsellor_id is null then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.assigned_counsellor_id is not distinct from new.assigned_counsellor_id then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.assigned_counsellor_id is not null then
    select coalesce(c.name, 'Unassigned') into v_prev_name
    from public.counsellors c where c.id = old.assigned_counsellor_id;
  end if;

  if new.assigned_counsellor_id is not null then
    select coalesce(c.name, 'Unassigned') into v_new_name
    from public.counsellors c where c.id = new.assigned_counsellor_id;
  end if;

  if v_actor_id is not null then
    select coalesce(nullif(trim(p.full_name), ''), p.email, 'User') into v_actor_name
    from public.profiles p where p.id = v_actor_id;
  end if;

  v_note := nullif(current_setting('app.assignment_note', true), '');
  if v_note is null and tg_op = 'INSERT' then
    v_note := 'Initial assignment on creation';
  end if;

  if tg_table_name = 'leads' then
    insert into public.assignment_history (
      entity_type, lead_id, previous_counsellor_id, previous_counsellor_name,
      new_counsellor_id, new_counsellor_name, assigned_by, assigned_by_name, note
    ) values (
      'lead',
      new.id,
      case when tg_op = 'UPDATE' then old.assigned_counsellor_id else null end,
      v_prev_name,
      new.assigned_counsellor_id,
      v_new_name,
      v_actor_id,
      v_actor_name,
      v_note
    );
  elsif tg_table_name = 'clients' then
    insert into public.assignment_history (
      entity_type, client_id, previous_counsellor_id, previous_counsellor_name,
      new_counsellor_id, new_counsellor_name, assigned_by, assigned_by_name, note
    ) values (
      'client',
      new.id,
      case when tg_op = 'UPDATE' then old.assigned_counsellor_id else null end,
      v_prev_name,
      new.assigned_counsellor_id,
      v_new_name,
      v_actor_id,
      v_actor_name,
      v_note
    );
  end if;

  return new;
end;
$$;

drop trigger if exists trg_leads_assignment_history on public.leads;
create trigger trg_leads_assignment_history
  after insert or update of assigned_counsellor_id on public.leads
  for each row execute function private.log_assignment_history();

drop trigger if exists trg_clients_assignment_history on public.clients;
create trigger trg_clients_assignment_history
  after insert or update of assigned_counsellor_id on public.clients
  for each row execute function private.log_assignment_history();

-- 5. Transactional Lead Conversion to Client (SECURITY INVOKER — RLS remains active)
create or replace function public.convert_lead_to_client(
  p_lead_id uuid,
  p_link_client_id uuid default null,
  p_force boolean default false
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_lead public.leads%rowtype;
  v_client_id uuid;
  v_client_code text;
  v_actor_id uuid := (select auth.uid());
  v_actor_name text := 'System';
  v_seq integer;
  v_year text := to_char(current_date, 'YYYY');
begin
  -- Lock lead row; RLS blocks unauthorized users
  select * into v_lead
  from public.leads
  where id = p_lead_id
  for update;

  if not found then
    raise exception 'Lead not found or access denied.';
  end if;

  -- Prevent duplicate conversion
  if v_lead.converted_client_id is not null then
    return v_lead.converted_client_id;
  end if;

  select id into v_client_id
  from public.clients
  where source_lead_id = p_lead_id
  limit 1;

  if v_client_id is not null then
    update public.leads
    set
      stage = 'Won',
      status = 'Converted',
      converted_client_id = v_client_id,
      converted_at = coalesce(converted_at, current_date)
    where id = p_lead_id;
    return v_client_id;
  end if;

  -- Enforce Kanban forward transition unless forced (e.g. accepted quotation conversion)
  if not p_force and v_lead.stage <> 'Negotiation' then
    raise exception 'Invalid stage transition: lead must reach Negotiation before moving to Won.';
  end if;

  if v_actor_id is not null then
    select coalesce(nullif(trim(p.full_name), ''), p.email, 'User') into v_actor_name
    from public.profiles p where p.id = v_actor_id;
  end if;

  -- Link to existing client if requested
  if p_link_client_id is not null then
    update public.clients
    set source_lead_id = coalesce(source_lead_id, p_lead_id)
    where id = p_link_client_id
    returning id into v_client_id;

    if v_client_id is not null then
      update public.leads
      set
        stage = 'Won',
        status = 'Converted',
        converted_client_id = v_client_id,
        converted_at = current_date
      where id = p_lead_id;

      insert into public.activity_logs (entity_type, entity_id, lead_id, client_id, title, description, actor_id, actor_name)
      values ('lead', p_lead_id, p_lead_id, v_client_id, 'Lead Marked as Won (Linked)', v_lead.full_name || ' linked to existing client.', v_actor_id, v_actor_name);

      return v_client_id;
    end if;
  end if;

  select count(*) + 1 into v_seq from public.clients;
  v_client_code := 'CLT-' || v_year || '-' || lpad(v_seq::text, 3, '0') || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4);

  perform set_config('app.assignment_note', 'Inherited from won lead ' || v_lead.full_name, true);

  insert into public.clients (
    client_code,
    source_lead_id,
    full_name,
    email,
    phone,
    nationality,
    current_country,
    interested_destination,
    visa_category,
    service_category,
    journey_step,
    assigned_counsellor_id,
    status,
    joined_date,
    notes,
    created_by
  ) values (
    v_client_code,
    v_lead.id,
    v_lead.full_name,
    v_lead.email,
    v_lead.phone,
    v_lead.country,
    v_lead.country,
    v_lead.interested_destination,
    v_lead.interested_visa_type,
    v_lead.service_category,
    'Counselling and Consultation',
    v_lead.assigned_counsellor_id,
    'Active',
    current_date,
    coalesce(nullif(v_lead.negotiation_notes, ''), nullif(v_lead.notes, ''), 'Converted from lead (' || v_lead.source || ').'),
    v_actor_id
  )
  returning id into v_client_id;

  update public.leads
  set
    stage = 'Won',
    status = 'Converted',
    converted_client_id = v_client_id,
    converted_at = current_date
  where id = p_lead_id;

  insert into public.activity_logs (entity_type, entity_id, lead_id, client_id, title, description, actor_id, actor_name)
  values
    ('lead', p_lead_id, p_lead_id, v_client_id, 'Lead Marked as Won', v_lead.full_name || ' converted to client ' || v_client_code || '.', v_actor_id, v_actor_name),
    ('customer', v_client_id, p_lead_id, v_client_id, 'Client Created from Won Lead', 'Created client ' || v_client_code || ' from lead ' || v_lead.full_name || '.', v_actor_id, v_actor_name);

  return v_client_id;
end;
$$;

grant execute on function public.convert_lead_to_client(uuid, uuid, boolean) to authenticated;

-- 6. Mark Lead as Lost with mandatory reason
create or replace function public.mark_lead_as_lost(
  p_lead_id uuid,
  p_reason text,
  p_notes text default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_lead public.leads%rowtype;
  v_actor_id uuid := (select auth.uid());
  v_actor_name text := 'System';
  v_clean_reason text := trim(coalesce(p_reason, ''));
  v_clean_notes text := nullif(trim(coalesce(p_notes, '')), '');
begin
  if v_clean_reason = '' then
    raise exception 'Lost reason is required.';
  end if;
  if v_clean_reason = 'Other' and v_clean_notes is null then
    raise exception 'Explanation is required when Lost reason is Other.';
  end if;

  select * into v_lead
  from public.leads
  where id = p_lead_id
  for update;

  if not found then
    raise exception 'Lead not found or access denied.';
  end if;

  if v_lead.stage <> 'Negotiation' then
    raise exception 'Lead must be in Negotiation stage before marking as Lost.';
  end if;

  if v_actor_id is not null then
    select coalesce(nullif(trim(p.full_name), ''), p.email, 'User') into v_actor_name
    from public.profiles p where p.id = v_actor_id;
  end if;

  update public.leads
  set
    stage = 'Lost',
    status = 'Lost',
    lost_reason = v_clean_reason,
    lost_reason_notes = v_clean_notes,
    lost_at = current_date
  where id = p_lead_id;

  insert into public.activity_logs (entity_type, entity_id, lead_id, title, description, actor_id, actor_name)
  values (
    'lead',
    p_lead_id,
    p_lead_id,
    'Lead Marked as Lost',
    'Reason: ' || v_clean_reason || coalesce(' — ' || v_clean_notes, '') || '.',
    v_actor_id,
    v_actor_name
  );
end;
$$;

grant execute on function public.mark_lead_as_lost(uuid, text, text) to authenticated;

-- 7. Atomic Invoice Payment Recording (Admin enforced via RLS + security invoker)
create or replace function public.record_invoice_payment(
  p_invoice_id uuid,
  p_amount numeric,
  p_payment_date date,
  p_method text,
  p_reference text default null,
  p_notes text default null
)
returns public.invoices
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_inv public.invoices%rowtype;
  v_next_paid numeric(12,2);
  v_next_balance numeric(12,2);
  v_next_status text;
  v_actor_id uuid := (select auth.uid());
  v_actor_name text := 'Workspace Admin';
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be greater than zero.';
  end if;

  select * into v_inv
  from public.invoices
  where id = p_invoice_id
  for update;

  if not found then
    raise exception 'Invoice not found or access denied.';
  end if;

  if p_amount > v_inv.balance_due then
    raise exception 'Payment exceeds remaining balance due.';
  end if;

  if v_actor_id is not null then
    select coalesce(nullif(trim(p.full_name), ''), p.email, 'Workspace Admin') into v_actor_name
    from public.profiles p where p.id = v_actor_id;
  end if;

  insert into public.invoice_payments (
    invoice_id, amount, payment_date, method, reference, notes, recorded_by
  ) values (
    p_invoice_id, round(p_amount, 2), coalesce(p_payment_date, current_date), p_method, nullif(trim(coalesce(p_reference, '')), ''), nullif(trim(coalesce(p_notes, '')), ''), v_actor_id
  );

  v_next_paid := least(v_inv.total_amount, round(v_inv.amount_paid + round(p_amount, 2), 2));
  v_next_balance := greatest(0, round(v_inv.total_amount - v_next_paid, 2));
  v_next_status := case
    when v_next_paid >= v_inv.total_amount and v_inv.total_amount > 0 then 'Paid'
    when v_next_paid > 0 then 'Partially Paid'
    when v_inv.due_date < current_date then 'Overdue'
    else 'Pending'
  end;

  update public.invoices
  set
    amount_paid = v_next_paid,
    balance_due = v_next_balance,
    status = v_next_status
  where id = p_invoice_id
  returning * into v_inv;

  insert into public.activity_logs (entity_type, entity_id, client_id, title, description, actor_id, actor_name)
  values (
    'invoice',
    p_invoice_id,
    v_inv.client_id,
    'Invoice Payment Recorded',
    'Recorded payment of ' || round(p_amount, 2)::text || ' (' || p_method || ') on ' || v_inv.invoice_number || '. Status: ' || v_next_status || '.',
    v_actor_id,
    v_actor_name
  );

  return v_inv;
end;
$$;

grant execute on function public.record_invoice_payment(uuid, numeric, date, text, text, text) to authenticated;

-- 8. Admin-only Bulk Caseload Reassignment
create or replace function public.reassign_counsellor_caseload(
  p_from_counsellor_id uuid,
  p_to_counsellor_id uuid,
  p_include_leads boolean default true,
  p_include_clients boolean default true,
  p_note text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_moved_leads integer := 0;
  v_moved_clients integer := 0;
  v_from_name text;
  v_to_name text;
  v_note text;
  v_actor_id uuid := (select auth.uid());
  v_actor_name text := 'Workspace Admin';
begin
  if p_from_counsellor_id = p_to_counsellor_id then
    return jsonb_build_object('movedLeads', 0, 'movedCustomers', 0);
  end if;

  select name into v_from_name from public.counsellors where id = p_from_counsellor_id;
  select name into v_to_name from public.counsellors where id = p_to_counsellor_id;

  if v_to_name is null then
    raise exception 'Target counsellor not found or access denied.';
  end if;

  v_note := coalesce(
    nullif(trim(coalesce(p_note, '')), ''),
    'Bulk caseload reassignment from ' || coalesce(v_from_name, 'Previous Counsellor') || ' to ' || v_to_name
  );
  perform set_config('app.assignment_note', v_note, true);

  if p_include_leads then
    with updated_leads as (
      update public.leads
      set assigned_counsellor_id = p_to_counsellor_id
      where assigned_counsellor_id = p_from_counsellor_id
      returning id
    )
    select count(*) into v_moved_leads from updated_leads;
  end if;

  if p_include_clients then
    with updated_clients as (
      update public.clients
      set assigned_counsellor_id = p_to_counsellor_id
      where assigned_counsellor_id = p_from_counsellor_id
      returning id
    )
    select count(*) into v_moved_clients from updated_clients;
  end if;

  if v_actor_id is not null then
    select coalesce(nullif(trim(p.full_name), ''), p.email, 'Workspace Admin') into v_actor_name
    from public.profiles p where p.id = v_actor_id;
  end if;

  insert into public.activity_logs (entity_type, entity_id, title, description, actor_id, actor_name)
  values (
    'counsellor',
    p_to_counsellor_id,
    'Caseload Reassigned',
    'Reassigned ' || v_moved_leads || ' lead(s) and ' || v_moved_clients || ' client(s) from ' || coalesce(v_from_name, 'Previous Counsellor') || ' to ' || v_to_name || '.',
    v_actor_id,
    v_actor_name
  );

  return jsonb_build_object('movedLeads', v_moved_leads, 'movedCustomers', v_moved_clients);
end;
$$;

grant execute on function public.reassign_counsellor_caseload(uuid, uuid, boolean, boolean, text) to authenticated;
