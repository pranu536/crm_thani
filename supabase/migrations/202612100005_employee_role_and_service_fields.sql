-- Thani Immigrations CRM: Migrate Counsellor Role -> Employee & Add Business-Specific Intake Fields
-- Additive, non-destructive migration preserving existing tables, foreign keys, and user data.

-- 1. Migrate non-Admin profile role from 'Counsellor' to 'Employee'
do $$
declare
  r record;
begin
  for r in
    select conname
    from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%role%'
  loop
    execute format('alter table public.profiles drop constraint %I', r.conname);
  end loop;
end $$;

update public.profiles
set role = 'Employee'
where role = 'Counsellor';

alter table public.profiles
  alter column role set default 'Employee';

alter table public.profiles
  add constraint profiles_role_check check (role in ('Admin', 'Employee'));

-- 2. Update private auth/RLS helpers to recognize 'Employee'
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
    and p.role = 'Employee'
    and p.is_active = true
    and c.status <> 'Inactive'
    and c.account_enabled = true
  limit 1;
$$;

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
    else 'Employee'
  end;
  v_name := coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1));

  insert into public.profiles (id, full_name, email, role, is_active, theme_preference)
  values (new.id, v_name, coalesce(new.email, new.id::text || '@user.local'), v_role, true, 'light')
  on conflict (id) do nothing;

  return new;
end;
$$;

-- 3. Add Thani Immigrations intake & service-specific fields on leads and clients
alter table public.leads
  add column if not exists age integer,
  add column if not exists experience_level text,
  add column if not exists highest_qualification text,
  add column if not exists service_subcategory text,
  add column if not exists service_details jsonb not null default '{}'::jsonb;

alter table public.leads
  drop constraint if exists leads_age_check;
alter table public.leads
  add constraint leads_age_check check (age is null or (age >= 16 and age <= 100));

alter table public.clients
  add column if not exists age integer,
  add column if not exists experience_level text,
  add column if not exists highest_qualification text,
  add column if not exists service_subcategory text,
  add column if not exists service_details jsonb not null default '{}'::jsonb;

alter table public.clients
  drop constraint if exists clients_age_check;
alter table public.clients
  add constraint clients_age_check check (age is null or (age >= 16 and age <= 100));

-- 4. Preserve intake & service-specific fields during Lead -> Client conversion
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
  select * into v_lead
  from public.leads
  where id = p_lead_id
  for update;

  if not found then
    raise exception 'Lead not found or access denied.';
  end if;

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

  if not p_force and v_lead.stage <> 'Negotiation' then
    raise exception 'Invalid stage transition: lead must reach Negotiation before moving to Won.';
  end if;

  if v_actor_id is not null then
    select coalesce(nullif(trim(p.full_name), ''), p.email, 'User') into v_actor_name
    from public.profiles p where p.id = v_actor_id;
  end if;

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
    age,
    experience_level,
    highest_qualification,
    nationality,
    current_country,
    interested_destination,
    visa_category,
    service_category,
    service_subcategory,
    service_details,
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
    v_lead.age,
    v_lead.experience_level,
    v_lead.highest_qualification,
    v_lead.country,
    v_lead.country,
    v_lead.interested_destination,
    v_lead.interested_visa_type,
    v_lead.service_category,
    v_lead.service_subcategory,
    coalesce(v_lead.service_details, '{}'::jsonb),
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

-- 5. Update bulk reassignment log wording to Employee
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
    raise exception 'Target employee not found or access denied.';
  end if;

  v_note := coalesce(
    nullif(trim(coalesce(p_note, '')), ''),
    'Bulk caseload reassignment from ' || coalesce(v_from_name, 'Previous Employee') || ' to ' || v_to_name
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
    'Reassigned ' || v_moved_leads || ' lead(s) and ' || v_moved_clients || ' client(s) from ' || coalesce(v_from_name, 'Previous Employee') || ' to ' || v_to_name || '.',
    v_actor_id,
    v_actor_name
  );

  return jsonb_build_object('movedLeads', v_moved_leads, 'movedCustomers', v_moved_clients);
end;
$$;
