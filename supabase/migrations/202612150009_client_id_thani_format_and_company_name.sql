-- Thani Immigrations CRM: Sequential Thani-YYYY-NNN Client IDs & Company Display Name
-- Additive, non-destructive migration preserving all existing client records.

-- 1. Atomic sequential counter table for Client IDs (per year)
create table if not exists public.client_sequence_counters (
  scope_key text primary key,
  next_seq integer not null default 1 check (next_seq >= 1),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_client_sequence_counters_updated_at on public.client_sequence_counters;
create trigger trg_client_sequence_counters_updated_at
  before update on public.client_sequence_counters
  for each row execute function private.set_updated_at();

revoke all on public.client_sequence_counters from anon, public, authenticated;
alter table public.client_sequence_counters enable row level security;

-- Seed current year counter past any existing Thani-YYYY-NNN client_code values
insert into public.client_sequence_counters (scope_key, next_seq)
values (
  to_char(current_date, 'YYYY'),
  coalesce(
    (
      select max((regexp_match(client_code, '^Thani-' || to_char(current_date, 'YYYY') || '-([0-9]+)$'))[1]::integer) + 1
      from public.clients
    ),
    1
  )
)
on conflict (scope_key) do nothing;

-- 2. Atomic allocator for unique sequential Client IDs: Thani-YYYY-001
create or replace function private.allocate_next_client_code(
  p_joined_date date default current_date
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year text := to_char(coalesce(p_joined_date, current_date), 'YYYY');
  v_seq integer;
  v_candidate text;
  v_exists boolean;
  v_attempts integer := 0;
begin
  insert into public.client_sequence_counters (scope_key, next_seq)
  values (
    v_year,
    coalesce(
      (
        select max((regexp_match(client_code, '^Thani-' || v_year || '-([0-9]+)$'))[1]::integer) + 1
        from public.clients
      ),
      1
    )
  )
  on conflict (scope_key) do nothing;

  select next_seq
  into v_seq
  from public.client_sequence_counters
  where scope_key = v_year
  for update;

  loop
    v_attempts := v_attempts + 1;
    if v_attempts > 10000 then
      raise exception 'Unable to allocate unique client ID for year %.', v_year;
    end if;

    v_candidate := 'Thani-' || v_year || '-' || lpad(greatest(1, v_seq)::text, 3, '0');

    select exists (
      select 1 from public.clients c where c.client_code = v_candidate
    ) into v_exists;

    exit when not v_exists;
    v_seq := v_seq + 1;
  end loop;

  update public.client_sequence_counters
  set next_seq = v_seq + 1
  where scope_key = v_year;

  return v_candidate;
end;
$$;

-- 3. Auto-assign Client ID on direct inserts when client_code is omitted/blank
create or replace function private.assign_client_code_on_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.client_code is null or trim(new.client_code) = '' or upper(trim(new.client_code)) = 'AUTO' then
    new.client_code := private.allocate_next_client_code(coalesce(new.joined_date, current_date));
  end if;
  return new;
end;
$$;

drop trigger if exists trg_clients_assign_code on public.clients;
create trigger trg_clients_assign_code
  before insert on public.clients
  for each row execute function private.assign_client_code_on_insert();

-- 4. Update convert_lead_to_client to allocate Thani-YYYY-NNN sequentially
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

  v_client_code := private.allocate_next_client_code(current_date);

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

-- 5. Display company name as Thani Immigrations in workspace settings if using the old default
update public.workspace_settings
set settings = jsonb_set(settings, '{company,companyName}', '"Thani Immigrations"'::jsonb, true)
where id = 1
  and (
    coalesce(settings->'company'->>'companyName', '') = ''
    or settings->'company'->>'companyName' = 'Thani Visas and Immigrations Services Pvt Ltd'
  );
