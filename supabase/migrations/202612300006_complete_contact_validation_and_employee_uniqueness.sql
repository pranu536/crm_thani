-- Complete DB-level contact validation (7-15 digits phone, valid email format)
-- and cross-entity/employee duplicate protection with advisory transaction locks.
-- Preserves all existing historical records untouched on unrelated edits.

create or replace function private.is_valid_contact_phone(p_phone text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_trimmed text := trim(coalesce(p_phone, ''));
  v_raw_digits text;
  v_norm_digits text;
begin
  if v_trimmed = '' then
    return false;
  end if;
  if v_trimmed !~ '^(?:\+\s*)?[\d\s().-]+$' then
    return false;
  end if;
  v_raw_digits := regexp_replace(v_trimmed, '\D', '', 'g');
  if length(v_raw_digits) < 7 or length(v_raw_digits) > 15 then
    return false;
  end if;
  if v_raw_digits ~ '^0+$' then
    return false;
  end if;
  v_norm_digits := private.normalize_contact_phone(v_trimmed);
  if v_norm_digits is null or length(v_norm_digits) < 7 or length(v_norm_digits) > 15 then
    return false;
  end if;
  return true;
end;
$$;

create or replace function private.is_valid_contact_email(p_email text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_trimmed text := trim(coalesce(p_email, ''));
begin
  if v_trimmed = '' then
    return true;
  end if;
  return v_trimmed ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$';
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
  v_ref_id text;
begin
  if tg_table_name = 'leads' then
    v_exclude_lead_id := new.id;
    v_exclude_client_id := new.converted_client_id;
  elsif tg_table_name = 'clients' then
    v_exclude_client_id := new.id;
    v_exclude_lead_id := new.source_lead_id;
  end if;

  if tg_op = 'INSERT' then
    if not private.is_valid_contact_phone(new.phone) then
      raise exception 'Enter a valid phone number (7-15 digits; numbers, optional leading +, spaces, hyphens, parentheses only).';
    end if;
    if not private.is_valid_contact_email(new.email) then
      raise exception 'Enter a valid email address.';
    end if;
    v_check_email := v_norm_email is not null;
    v_check_phone := v_norm_phone is not null;
  elsif tg_op = 'UPDATE' then
    if new.phone is distinct from old.phone then
      if not private.is_valid_contact_phone(new.phone) then
        raise exception 'Enter a valid phone number (7-15 digits; numbers, optional leading +, spaces, hyphens, parentheses only).';
      end if;
      v_check_phone := v_norm_phone is not null
        and v_norm_phone is distinct from private.normalize_contact_phone(old.phone);
    end if;

    if new.email is distinct from old.email then
      if not private.is_valid_contact_email(new.email) then
        raise exception 'Enter a valid email address.';
      end if;
      v_check_email := v_norm_email is not null
        and v_norm_email is distinct from private.normalize_contact_email(old.email);
    end if;
  end if;

  -- Deterministic transaction advisory locks prevent concurrent duplicate race conditions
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
    v_ref_id := coalesce(v_dup.client_code, v_dup.record_id::text);
    if v_dup.match_field = 'email' then
      raise exception 'This email address already exists in % (% · % ID: %).',
        v_collection, v_dup.full_name, v_dup.entity_type, v_ref_id;
    elsif v_dup.match_field = 'phone' then
      raise exception 'This phone number already exists in % (% · % ID: %).',
        v_collection, v_dup.full_name, v_dup.entity_type, v_ref_id;
    end if;
  end loop;

  return new;
end;
$$;

create or replace function private.find_employee_duplicate(
  p_email text default null,
  p_login_email text default null,
  p_phone text default null,
  p_exclude_counsellor_id uuid default null
)
returns table (
  match_field text,
  record_id uuid,
  full_name text,
  account_code text,
  specialization text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_norm_email text := private.normalize_contact_email(p_email);
  v_norm_login text := private.normalize_contact_email(p_login_email);
  v_norm_phone text := private.normalize_contact_phone(p_phone);
begin
  if v_norm_email is not null then
    return query
    select
      'email'::text,
      c.id,
      c.name,
      c.account_id,
      c.specialization
    from public.counsellors c
    where (p_exclude_counsellor_id is null or c.id <> p_exclude_counsellor_id)
      and (
        private.normalize_contact_email(c.email) = v_norm_email
        or private.normalize_contact_email(c.login_email) = v_norm_email
      )
    order by c.created_at asc
    limit 1;
  end if;

  if v_norm_login is not null then
    return query
    select
      'loginEmail'::text,
      c.id,
      c.name,
      c.account_id,
      c.specialization
    from public.counsellors c
    where (p_exclude_counsellor_id is null or c.id <> p_exclude_counsellor_id)
      and (
        private.normalize_contact_email(c.email) = v_norm_login
        or private.normalize_contact_email(c.login_email) = v_norm_login
      )
    order by c.created_at asc
    limit 1;
  end if;

  if v_norm_phone is not null then
    return query
    select
      'phone'::text,
      c.id,
      c.name,
      c.account_id,
      c.specialization
    from public.counsellors c
    where (p_exclude_counsellor_id is null or c.id <> p_exclude_counsellor_id)
      and private.normalize_contact_phone(c.phone) = v_norm_phone
    order by c.created_at asc
    limit 1;
  end if;
end;
$$;

create or replace function private.enforce_unique_counsellor_contact()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_norm_email text := private.normalize_contact_email(new.email);
  v_norm_login text := private.normalize_contact_email(new.login_email);
  v_norm_phone text := private.normalize_contact_phone(new.phone);
  v_check_email boolean := false;
  v_check_login boolean := false;
  v_check_phone boolean := false;
  v_dup record;
  v_ref_id text;
begin
  if tg_op = 'INSERT' then
    if length(trim(coalesce(new.name, ''))) < 2 then
      raise exception 'Employee name is required.';
    end if;
    if v_norm_email is null or not private.is_valid_contact_email(new.email) then
      raise exception 'Enter a valid employee email address.';
    end if;
    if new.login_email is not null and not private.is_valid_contact_email(new.login_email) then
      raise exception 'Enter a valid employee login email address.';
    end if;
    if not private.is_valid_contact_phone(new.phone) then
      raise exception 'Enter a valid phone number (7-15 digits; numbers, optional leading +, spaces, hyphens, parentheses only).';
    end if;
    v_check_email := true;
    v_check_login := v_norm_login is not null;
    v_check_phone := v_norm_phone is not null;
  elsif tg_op = 'UPDATE' then
    if new.email is distinct from old.email then
      if v_norm_email is null or not private.is_valid_contact_email(new.email) then
        raise exception 'Enter a valid employee email address.';
      end if;
      v_check_email := v_norm_email is distinct from private.normalize_contact_email(old.email);
    end if;

    if new.login_email is distinct from old.login_email then
      if new.login_email is not null and not private.is_valid_contact_email(new.login_email) then
        raise exception 'Enter a valid employee login email address.';
      end if;
      v_check_login := v_norm_login is not null
        and v_norm_login is distinct from private.normalize_contact_email(old.login_email);
    end if;

    if new.phone is distinct from old.phone then
      if not private.is_valid_contact_phone(new.phone) then
        raise exception 'Enter a valid phone number (7-15 digits; numbers, optional leading +, spaces, hyphens, parentheses only).';
      end if;
      v_check_phone := v_norm_phone is not null
        and v_norm_phone is distinct from private.normalize_contact_phone(old.phone);
    end if;
  end if;

  if v_check_email then
    perform pg_advisory_xact_lock(hashtext('emp_email:' || v_norm_email));
  end if;
  if v_check_login then
    perform pg_advisory_xact_lock(hashtext('emp_email:' || v_norm_login));
  end if;
  if v_check_phone then
    perform pg_advisory_xact_lock(hashtext('emp_phone:' || v_norm_phone));
  end if;

  for v_dup in
    select * from private.find_employee_duplicate(
      case when v_check_email then v_norm_email else null end,
      case when v_check_login then v_norm_login else null end,
      case when v_check_phone then v_norm_phone else null end,
      new.id
    )
  loop
    v_ref_id := coalesce(v_dup.account_code, v_dup.record_id::text);
    if v_dup.match_field = 'email' then
      raise exception 'This email address already exists in Employees (% · Employee ID: %).',
        v_dup.full_name, v_ref_id;
    elsif v_dup.match_field = 'loginEmail' then
      raise exception 'This login email address already exists in Employees (% · Employee ID: %).',
        v_dup.full_name, v_ref_id;
    elsif v_dup.match_field = 'phone' then
      raise exception 'This phone number already exists in Employees (% · Employee ID: %).',
        v_dup.full_name, v_ref_id;
    end if;
  end loop;

  return new;
end;
$$;

drop trigger if exists trg_counsellors_prevent_duplicate_contact on public.counsellors;
create trigger trg_counsellors_prevent_duplicate_contact
before insert or update on public.counsellors
for each row
execute function private.enforce_unique_counsellor_contact();

create or replace function public.check_employee_duplicate(
  p_email text default null,
  p_login_email text default null,
  p_phone text default null,
  p_exclude_counsellor_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_dup record;
  v_email_match jsonb := null;
  v_login_match jsonb := null;
  v_phone_match jsonb := null;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  for v_dup in
    select * from private.find_employee_duplicate(p_email, p_login_email, p_phone, p_exclude_counsellor_id)
  loop
    if v_dup.match_field = 'email' and v_email_match is null then
      v_email_match := jsonb_build_object(
        'entityType', 'Employee',
        'matchField', 'email',
        'id', v_dup.record_id,
        'fullName', v_dup.full_name,
        'accountCode', v_dup.account_code,
        'specialization', v_dup.specialization
      );
    elsif v_dup.match_field = 'loginEmail' and v_login_match is null then
      v_login_match := jsonb_build_object(
        'entityType', 'Employee',
        'matchField', 'loginEmail',
        'id', v_dup.record_id,
        'fullName', v_dup.full_name,
        'accountCode', v_dup.account_code,
        'specialization', v_dup.specialization
      );
    elsif v_dup.match_field = 'phone' and v_phone_match is null then
      v_phone_match := jsonb_build_object(
        'entityType', 'Employee',
        'matchField', 'phone',
        'id', v_dup.record_id,
        'fullName', v_dup.full_name,
        'accountCode', v_dup.account_code,
        'specialization', v_dup.specialization
      );
    end if;
  end loop;

  return jsonb_build_object(
    'emailMatch', v_email_match,
    'loginEmailMatch', v_login_match,
    'phoneMatch', v_phone_match
  );
end;
$$;

revoke all on function public.check_employee_duplicate(text, text, text, uuid) from public, anon;
grant execute on function public.check_employee_duplicate(text, text, text, uuid) to authenticated;

notify pgrst, 'reload schema';
