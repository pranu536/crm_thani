-- Standardize international E.164 phone support across Leads, Clients, and Employees:
-- 1. Preserve international country codes during phone normalization so numbers from
--    different countries never collide while legacy 10-digit Indian numbers map to +91.
-- 2. Replace conflicting 10-digit Lead-only and Indian-only Employee restrictions with
--    unified international E.164 validation (7-15 digits, optional leading +, non-zero).
-- 3. Preserve all existing records untouched (validation runs on new inserts and phone edits only).

create or replace function private.normalize_contact_phone(p_phone text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_trimmed text := trim(coalesce(p_phone, ''));
  v_has_plus boolean := false;
  v_digits text;
begin
  if v_trimmed = '' then
    return null;
  end if;

  v_has_plus := left(v_trimmed, 1) = '+';
  v_digits := regexp_replace(v_trimmed, '\D', '', 'g');

  if length(v_digits) < 6 then
    return null;
  end if;

  if v_has_plus then
    return '+' || v_digits;
  end if;

  if left(v_digits, 2) = '00' and length(v_digits) > 10 then
    return '+' || substr(v_digits, 3);
  end if;

  if length(v_digits) = 11 and left(v_digits, 1) = '0' then
    return '+91' || substr(v_digits, 2);
  end if;

  if length(v_digits) = 10 then
    return '+91' || v_digits;
  end if;

  if length(v_digits) > 10 then
    return '+' || v_digits;
  end if;

  return v_digits;
end;
$$;

create or replace function private.is_valid_contact_phone(p_phone text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_trimmed text := trim(coalesce(p_phone, ''));
  v_raw_digits text;
  v_norm text;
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
  if v_raw_digits ~ '^910+$' then
    return false;
  end if;
  v_norm := private.normalize_contact_phone(v_trimmed);
  if v_norm is null then
    return false;
  end if;
  return true;
end;
$$;

create or replace function private.is_valid_client_international_phone(p_phone text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select private.is_valid_contact_phone(p_phone);
$$;

create or replace function private.validate_employee_phone_error(p_phone text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
begin
  if not private.is_valid_contact_phone(p_phone) then
    return 'Enter a valid international phone number (7-15 digits).';
  end if;
  return null;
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
      raise exception 'Enter a valid international phone number (7-15 digits).';
    end if;

    if not private.is_valid_contact_email(new.email) then
      raise exception 'Enter a valid email address.';
    end if;
    v_check_email := v_norm_email is not null;
    v_check_phone := v_norm_phone is not null;
  elsif tg_op = 'UPDATE' then
    if new.phone is distinct from old.phone then
      if not private.is_valid_contact_phone(new.phone) then
        raise exception 'Enter a valid international phone number (7-15 digits).';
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

notify pgrst, 'reload schema';
