-- Improve international phone number normalization consistency (matching frontend logic)
-- and force PostgREST schema cache reload so check_contact_duplicate RPC is immediately callable.

create or replace function private.normalize_contact_phone(p_phone text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_cc3 text[] := array['971','966','974','965','968','973','880','977','975','960','353','351','358'];
  v_cc2 text[] := array['91','92','94','44','60','61','64','65','49','33','39','34','31','41','43','46','47','48','81','82','86','27','20'];
  v_cc text;
  v_matched boolean := false;
begin
  if length(v_digits) < 6 then
    return null;
  end if;

  if left(v_digits, 2) = '00' and length(v_digits) > 10 then
    v_digits := substr(v_digits, 3);
  end if;

  if length(v_digits) > 10 then
    foreach v_cc in array v_cc3 loop
      if left(v_digits, 3) = v_cc and (length(v_digits) - 3) >= 7 then
        v_digits := substr(v_digits, 4);
        v_matched := true;
        exit;
      end if;
    end loop;

    if not v_matched then
      if length(v_digits) = 11 and left(v_digits, 1) = '1' then
        v_digits := substr(v_digits, 2);
        v_matched := true;
      else
        foreach v_cc in array v_cc2 loop
          if left(v_digits, 2) = v_cc and (length(v_digits) - 2) >= 7 then
            v_digits := substr(v_digits, 3);
            v_matched := true;
            exit;
          end if;
        end loop;
      end if;
    end if;

    if not v_matched then
      v_digits := right(v_digits, 10);
    end if;
  end if;

  v_digits := coalesce(nullif(ltrim(v_digits, '0'), ''), v_digits);
  if length(v_digits) > 10 then
    v_digits := right(v_digits, 10);
  end if;

  if length(v_digits) < 6 then
    return null;
  end if;

  return v_digits;
end;
$$;

notify pgrst, 'reload schema';
