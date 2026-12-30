-- Enforce strict 10-digit numeric-only phone validation at the database level
-- across public.leads, public.clients, and public.counsellors on new inserts
-- and whenever phone is modified, while preserving existing historical records
-- and allowing legitimate conversion of legacy Leads with pre-existing phones.

create or replace function private.is_valid_contact_phone(p_phone text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_phone is null then
    return false;
  end if;
  if p_phone !~ '^\d{10}$' then
    return false;
  end if;
  if p_phone = '0000000000' then
    return false;
  end if;
  return true;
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
  v_is_legacy_conversion boolean := false;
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
    if tg_table_name = 'clients' and v_exclude_lead_id is not null then
      select exists (
        select 1 from public.leads l
        where l.id = v_exclude_lead_id and l.phone = new.phone
      ) into v_is_legacy_conversion;
    end if;

    if not v_is_legacy_conversion and not private.is_valid_contact_phone(new.phone) then
      raise exception 'Phone number must contain exactly 10 digits.';
    end if;
    if not private.is_valid_contact_email(new.email) then
      raise exception 'Enter a valid email address.';
    end if;
    v_check_email := v_norm_email is not null;
    v_check_phone := v_norm_phone is not null;
  elsif tg_op = 'UPDATE' then
    if new.phone is distinct from old.phone then
      if not private.is_valid_contact_phone(new.phone) then
        raise exception 'Phone number must contain exactly 10 digits.';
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
      raise exception 'Phone number must contain exactly 10 digits.';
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
        raise exception 'Phone number must contain exactly 10 digits.';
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
