-- Thani Immigrations CRM: Update Lead Sources, Rename Current Country -> Current City,
-- Add Referral / Partner Agency Name Fields, and Make Non-Mandatory Fields Nullable.
-- Additive, non-destructive migration preserving all existing lead and client records.

-- 1. Rename leads.country -> leads.current_city and clients.current_country -> clients.current_city
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'leads' and column_name = 'country'
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'leads' and column_name = 'current_city'
  ) then
    alter table public.leads rename column country to current_city;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'clients' and column_name = 'current_country'
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'clients' and column_name = 'current_city'
  ) then
    alter table public.clients rename column current_country to current_city;
  end if;
end $$;

-- 2. Add conditional lead source detail columns on public.leads
alter table public.leads
  add column if not exists referral_name text,
  add column if not exists partner_agency_name text;

-- 3. Make all optional fields on public.leads accept NULL
-- Mandatory fields remain NOT NULL: full_name, phone, interested_destination, interested_visa_type
alter table public.leads
  alter column email drop not null,
  alter column current_city drop not null,
  alter column service_category drop not null,
  alter column source drop not null,
  alter column status drop not null,
  alter column notes drop not null,
  alter column created_date drop not null;

alter table public.leads
  drop constraint if exists leads_status_check;
alter table public.leads
  add constraint leads_status_check check (
    status is null or status in ('New', 'Contacted', 'Qualified', 'Converted', 'Not Interested', 'Unreachable', 'Lost')
  );

-- 4. Make all optional fields on public.clients accept NULL
-- Mandatory fields remain NOT NULL: client_code, full_name, phone, interested_destination, visa_category
alter table public.clients
  alter column email drop not null,
  alter column nationality drop not null,
  alter column passport_number drop not null,
  alter column current_city drop not null,
  alter column service_category drop not null,
  alter column journey_step drop not null,
  alter column status drop not null,
  alter column notes drop not null;

alter table public.clients
  alter column nationality set default null,
  alter column passport_number set default null,
  alter column current_city set default null;

alter table public.clients
  drop constraint if exists clients_status_check;
alter table public.clients
  add constraint clients_status_check check (
    status is null or status in ('Active', 'On Hold', 'Completed', 'Inactive')
  );

-- 5. Update convert_lead_to_client to use current_city and preserve optional fields safely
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
    current_city,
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
    null,
    v_lead.current_city,
    v_lead.interested_destination,
    v_lead.interested_visa_type,
    coalesce(v_lead.service_category, 'Study Abroad'),
    v_lead.service_subcategory,
    coalesce(v_lead.service_details, '{}'::jsonb),
    'Counselling and Consultation',
    v_lead.assigned_counsellor_id,
    'Active',
    current_date,
    coalesce(
      nullif(v_lead.negotiation_notes, ''),
      nullif(v_lead.notes, ''),
      'Converted from lead (' || coalesce(v_lead.source, 'Direct') || ').'
    ),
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
