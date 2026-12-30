-- Enforce cross-entity duplicate protection (email & normalized phone) across Leads and Clients.
-- 1. Normalizes email (trim + lowercase) and phone (digits, last 10 if > 10 digits) consistently with frontend helpers.
-- 2. Uses transaction-level advisory locks (pg_advisory_xact_lock) to eliminate race conditions under concurrent inserts/updates.
-- 3. Checks both public.clients and public.leads globally (bypassing RLS safely inside SECURITY DEFINER) while preserving
--    existing historical duplicates until edited and exempting 1:1 Lead <-> Client conversion pairs.
-- 4. Exposes check_contact_duplicate RPC for authenticated pre-submit checks across RLS boundaries.

create or replace function private.normalize_contact_email(p_email text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(lower(trim(coalesce(p_email, ''))), '');
$$;

create or replace function private.normalize_contact_phone(p_phone text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
begin
  if length(v_digits) < 6 then
    return null;
  end if;
  if length(v_digits) > 10 then
    return right(v_digits, 10);
  end if;
  return v_digits;
end;
$$;

create or replace function private.find_contact_duplicate(
  p_email text,
  p_phone text,
  p_exclude_lead_id uuid default null,
  p_exclude_client_id uuid default null
)
returns table (
  match_field text,
  entity_type text,
  record_id uuid,
  full_name text,
  client_code text,
  stage_or_status text,
  assigned_counsellor_id uuid
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_norm_email text := private.normalize_contact_email(p_email);
  v_norm_phone text := private.normalize_contact_phone(p_phone);
  v_linked_client_id uuid := p_exclude_client_id;
  v_linked_lead_id uuid := p_exclude_lead_id;
begin
  -- Exempt 1:1 linked Lead <-> Client pair so editing a converted record does not collide with its paired record
  if p_exclude_lead_id is not null and v_linked_client_id is null then
    select l.converted_client_id into v_linked_client_id
    from public.leads l
    where l.id = p_exclude_lead_id;
  end if;

  if p_exclude_client_id is not null and v_linked_lead_id is null then
    select c.source_lead_id into v_linked_lead_id
    from public.clients c
    where c.id = p_exclude_client_id;
  end if;

  if v_norm_email is not null then
    if exists (
      select 1 from public.clients c
      where private.normalize_contact_email(c.email) = v_norm_email
        and (v_linked_client_id is null or c.id <> v_linked_client_id)
        and (v_linked_lead_id is null or c.source_lead_id is distinct from v_linked_lead_id)
    ) then
      return query
      select
        'email'::text,
        'Client'::text,
        c.id,
        c.full_name,
        c.client_code,
        c.status,
        c.assigned_counsellor_id
      from public.clients c
      where private.normalize_contact_email(c.email) = v_norm_email
        and (v_linked_client_id is null or c.id <> v_linked_client_id)
        and (v_linked_lead_id is null or c.source_lead_id is distinct from v_linked_lead_id)
      order by c.created_at asc
      limit 1;
    else
      return query
      select
        'email'::text,
        'Lead'::text,
        l.id,
        l.full_name,
        null::text,
        l.stage,
        l.assigned_counsellor_id
      from public.leads l
      where private.normalize_contact_email(l.email) = v_norm_email
        and (v_linked_lead_id is null or l.id <> v_linked_lead_id)
        and (v_linked_client_id is null or l.converted_client_id is distinct from v_linked_client_id)
      order by l.created_at asc
      limit 1;
    end if;
  end if;

  if v_norm_phone is not null then
    if exists (
      select 1 from public.clients c
      where private.normalize_contact_phone(c.phone) = v_norm_phone
        and (v_linked_client_id is null or c.id <> v_linked_client_id)
        and (v_linked_lead_id is null or c.source_lead_id is distinct from v_linked_lead_id)
    ) then
      return query
      select
        'phone'::text,
        'Client'::text,
        c.id,
        c.full_name,
        c.client_code,
        c.status,
        c.assigned_counsellor_id
      from public.clients c
      where private.normalize_contact_phone(c.phone) = v_norm_phone
        and (v_linked_client_id is null or c.id <> v_linked_client_id)
        and (v_linked_lead_id is null or c.source_lead_id is distinct from v_linked_lead_id)
      order by c.created_at asc
      limit 1;
    else
      return query
      select
        'phone'::text,
        'Lead'::text,
        l.id,
        l.full_name,
        null::text,
        l.stage,
        l.assigned_counsellor_id
      from public.leads l
      where private.normalize_contact_phone(l.phone) = v_norm_phone
        and (v_linked_lead_id is null or l.id <> v_linked_lead_id)
        and (v_linked_client_id is null or l.converted_client_id is distinct from v_linked_client_id)
      order by l.created_at asc
      limit 1;
    end if;
  end if;
end;
$$;

create or replace function private.enforce_unique_lead_client_contact()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_norm_email text := private.normalize_contact_email(new.email);
  v_norm_phone text := private.normalize_contact_phone(new.phone);
  v_check_email boolean := false;
  v_check_phone boolean := false;
  v_exclude_lead_id uuid := null;
  v_exclude_client_id uuid := null;
  v_dup record;
  v_collection text;
begin
  if tg_table_name = 'leads' then
    v_exclude_lead_id := new.id;
    v_exclude_client_id := new.converted_client_id;
  elsif tg_table_name = 'clients' then
    v_exclude_client_id := new.id;
    v_exclude_lead_id := new.source_lead_id;
  end if;

  if tg_op = 'INSERT' then
    v_check_email := v_norm_email is not null;
    v_check_phone := v_norm_phone is not null;
  elsif tg_op = 'UPDATE' then
    v_check_email := v_norm_email is not null
      and v_norm_email is distinct from private.normalize_contact_email(old.email);
    v_check_phone := v_norm_phone is not null
      and v_norm_phone is distinct from private.normalize_contact_phone(old.phone);
  end if;

  -- Acquire transaction-level advisory locks on normalized email and phone in deterministic order
  if v_check_email then
    perform pg_advisory_xact_lock(hashtext('contact_email:' || v_norm_email));
  end if;
  if v_check_phone then
    perform pg_advisory_xact_lock(hashtext('contact_phone:' || v_norm_phone));
  end if;

  for v_dup in
    select * from private.find_contact_duplicate(
      case when v_check_email then v_norm_email else null end,
      case when v_check_phone then v_norm_phone else null end,
      v_exclude_lead_id,
      v_exclude_client_id
    )
  loop
    v_collection := case when v_dup.entity_type = 'Client' then 'Clients' else 'Leads' end;
    if v_dup.match_field = 'email' then
      raise exception 'This email address already exists. A record with these details already exists in % (%).',
        v_collection, v_dup.full_name;
    elsif v_dup.match_field = 'phone' then
      raise exception 'This phone number already exists. A record with these details already exists in % (%).',
        v_collection, v_dup.full_name;
    end if;
  end loop;

  return new;
end;
$$;

drop trigger if exists trg_leads_prevent_duplicate_contact on public.leads;
create trigger trg_leads_prevent_duplicate_contact
before insert or update on public.leads
for each row
execute function private.enforce_unique_lead_client_contact();

drop trigger if exists trg_clients_prevent_duplicate_contact on public.clients;
create trigger trg_clients_prevent_duplicate_contact
before insert or update on public.clients
for each row
execute function private.enforce_unique_lead_client_contact();

create or replace function public.check_contact_duplicate(
  p_email text default null,
  p_phone text default null,
  p_exclude_lead_id uuid default null,
  p_exclude_client_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_is_admin boolean := false;
  v_dup record;
  v_email_match jsonb := null;
  v_phone_match jsonb := null;
  v_can_view boolean := false;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  v_is_admin := (select private.is_admin());

  for v_dup in
    select * from private.find_contact_duplicate(p_email, p_phone, p_exclude_lead_id, p_exclude_client_id)
  loop
    if v_dup.entity_type = 'Lead' then
      v_can_view := v_is_admin or (select private.can_access_lead(v_dup.record_id));
    else
      v_can_view := v_is_admin or (
        (select private.has_module_permission('clients', 'view'))
        and (select private.can_access_client(v_dup.record_id))
      );
    end if;

    if v_dup.match_field = 'email' and v_email_match is null then
      v_email_match := jsonb_build_object(
        'entityType', v_dup.entity_type,
        'id', case when v_can_view then v_dup.record_id else null end,
        'fullName', v_dup.full_name,
        'clientCode', v_dup.client_code,
        'stageOrStatus', v_dup.stage_or_status,
        'canView', v_can_view
      );
    elsif v_dup.match_field = 'phone' and v_phone_match is null then
      v_phone_match := jsonb_build_object(
        'entityType', v_dup.entity_type,
        'id', case when v_can_view then v_dup.record_id else null end,
        'fullName', v_dup.full_name,
        'clientCode', v_dup.client_code,
        'stageOrStatus', v_dup.stage_or_status,
        'canView', v_can_view
      );
    end if;
  end loop;

  return jsonb_build_object(
    'emailMatch', v_email_match,
    'phoneMatch', v_phone_match
  );
end;
$$;

revoke all on function public.check_contact_duplicate(text, text, uuid, uuid) from public, anon;
grant execute on function public.check_contact_duplicate(text, text, uuid, uuid) to authenticated;
