-- Enforce atomic Lead-to-Client conversion invariants at database level:
-- 1. Guarantee 1:1 uniqueness between clients.source_lead_id and converted leads.
-- 2. Block new INSERTs or transitions to Converted stage/status unless converted_client_id references a real client.
--    (Existing legacy rows with converted_client_id IS NULL are left intact until reviewed/reconciled.)
-- 3. Update record_lead_followup_activity so when p_new_stage = 'Converted', Client creation/linking
--    runs first inside the transaction before leads.stage/status become 'Converted'.

create unique index if not exists idx_clients_unique_source_lead_id
  on public.clients (source_lead_id)
  where source_lead_id is not null;

create or replace function private.enforce_converted_lead_has_client()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client_exists boolean := false;
begin
  if tg_op = 'INSERT' then
    if new.stage = 'Converted' or coalesce(new.status, '') = 'Converted' then
      if new.converted_client_id is null then
        raise exception 'Cannot save Lead as Converted without a linked Client record.';
      end if;
      select exists (
        select 1 from public.clients c where c.id = new.converted_client_id
      ) into v_client_exists;
      if not v_client_exists then
        raise exception 'Linked Client record (%) does not exist for Converted Lead.', new.converted_client_id;
      end if;
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if (
      (new.stage = 'Converted' and old.stage is distinct from 'Converted')
      or (coalesce(new.status, '') = 'Converted' and coalesce(old.status, '') is distinct from 'Converted')
      or (old.converted_client_id is not null and new.converted_client_id is null)
    ) then
      if new.converted_client_id is null then
        raise exception 'Cannot transition Lead to Converted or unlink Client without a valid converted_client_id.';
      end if;
      select exists (
        select 1 from public.clients c where c.id = new.converted_client_id
      ) into v_client_exists;
      if not v_client_exists then
        raise exception 'Linked Client record (%) does not exist for Converted Lead.', new.converted_client_id;
      end if;
    end if;
    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_leads_enforce_converted_client on public.leads;
create trigger trg_leads_enforce_converted_client
before insert or update on public.leads
for each row
execute function private.enforce_converted_lead_has_client();

create or replace function public.record_lead_followup_activity(
  p_lead_id uuid,
  p_activity_date date,
  p_activity_time text,
  p_type text,
  p_remarks text,
  p_outcome text,
  p_new_stage text,
  p_next_follow_up_date date default null,
  p_next_follow_up_time text default null,
  p_lost_reason text default null,
  p_lost_notes text default null,
  p_status text default 'Completed',
  p_follow_up_id uuid default null
)
returns public.follow_ups
language plpgsql
set search_path = ''
as $$
declare
  v_lead public.leads%rowtype;
  v_actor_id uuid := (select auth.uid());
  v_actor_name text := 'User';
  v_clean_remarks text := trim(coalesce(p_remarks, ''));
  v_clean_outcome text := trim(coalesce(p_outcome, ''));
  v_clean_time text := trim(coalesce(p_activity_time, ''));
  v_clean_next_time text := nullif(trim(coalesce(p_next_follow_up_time, '')), '');
  v_clean_lost_reason text := nullif(trim(coalesce(p_lost_reason, '')), '');
  v_clean_lost_notes text := nullif(trim(coalesce(p_lost_notes, '')), '');
  v_clean_status text := coalesce(nullif(trim(p_status), ''), 'Completed');
  v_is_terminal boolean := p_new_stage in ('Converted', 'Lost');
  v_completed_row public.follow_ups%rowtype;
  v_next_status text;
begin
  if v_actor_id is null or not (select private.has_module_permission('leads', 'edit')) then
    raise exception 'Permission denied: you do not have access to record lead follow-ups.';
  end if;

  if v_clean_status not in ('Pending', 'Completed', 'Overdue') then
    raise exception 'Invalid follow-up status.';
  end if;
  if v_clean_remarks = '' then
    raise exception 'Remarks (What Happened) are required.';
  end if;
  if v_clean_outcome = '' then
    raise exception 'Result / Outcome is required.';
  end if;
  if v_clean_time = '' or v_clean_time in ('00:00', '00.00') then
    raise exception 'A valid non-zero activity time is required.';
  end if;
  if not v_is_terminal and (p_next_follow_up_date is null or v_clean_next_time is null or v_clean_next_time in ('00:00', '00.00')) then
    raise exception 'Next follow-up date and a valid non-zero time are required.';
  end if;
  if p_new_stage = 'Lost' and v_clean_lost_reason is null then
    raise exception 'Lost reason is required when marking a lead as Lost.';
  end if;

  select * into v_lead
  from public.leads
  where id = p_lead_id
  for update;

  if not found then
    raise exception 'Lead not found or access denied.';
  end if;

  select coalesce(nullif(trim(p.full_name), ''), p.email, 'User') into v_actor_name
  from public.profiles p where p.id = v_actor_id;

  if p_follow_up_id is not null then
    update public.follow_ups
    set
      follow_up_date = p_activity_date,
      follow_up_time = v_clean_time,
      type = p_type,
      notes = v_clean_remarks,
      outcome = v_clean_outcome,
      previous_stage = coalesce(previous_stage, v_lead.stage),
      new_stage = p_new_stage,
      next_follow_up_date = case when v_is_terminal then null else p_next_follow_up_date end,
      next_follow_up_time = case when v_is_terminal then null else v_clean_next_time end,
      status = v_clean_status,
      completed_at = case
        when v_clean_status = 'Completed' then coalesce(completed_at, p_activity_date)
        else null
      end
    where id = p_follow_up_id
      and lead_id = p_lead_id
    returning * into v_completed_row;

    if not found then
      raise exception 'Follow-up record not found or you do not have permission to edit it.';
    end if;
  else
    if v_clean_status = 'Completed' then
      update public.follow_ups
      set status = 'Completed', completed_at = coalesce(completed_at, p_activity_date)
      where lead_id = p_lead_id and status in ('Pending', 'Overdue');
    end if;

    insert into public.follow_ups (
      subject_type,
      lead_id,
      client_id,
      subject_name,
      assigned_counsellor_id,
      follow_up_date,
      follow_up_time,
      type,
      notes,
      outcome,
      previous_stage,
      new_stage,
      next_follow_up_date,
      next_follow_up_time,
      status,
      completed_at,
      created_by
    )
    values (
      'Lead',
      p_lead_id,
      null,
      v_lead.full_name,
      v_lead.assigned_counsellor_id,
      p_activity_date,
      v_clean_time,
      p_type,
      v_clean_remarks,
      v_clean_outcome,
      v_lead.stage,
      p_new_stage,
      case when v_is_terminal then null else p_next_follow_up_date end,
      case when v_is_terminal then null else v_clean_next_time end,
      v_clean_status,
      case when v_clean_status = 'Completed' then p_activity_date else null end,
      v_actor_id
    )
    returning * into v_completed_row;

    if v_clean_status = 'Completed' and not v_is_terminal then
      insert into public.follow_ups (
        subject_type,
        lead_id,
        client_id,
        subject_name,
        assigned_counsellor_id,
        follow_up_date,
        follow_up_time,
        type,
        notes,
        status,
        created_by
      )
      values (
        'Lead',
        p_lead_id,
        null,
        v_lead.full_name,
        v_lead.assigned_counsellor_id,
        p_next_follow_up_date,
        v_clean_next_time,
        p_type,
        'Next follow-up scheduled (' || v_clean_outcome || '): ' || left(v_clean_remarks, 140),
        'Pending',
        v_actor_id
      );
    end if;
  end if;

  v_next_status := case p_new_stage
    when 'Converted' then 'Converted'
    when 'Lost' then 'Lost'
    when 'Payment Pending' then 'Payment Pending'
    when 'Documents Pending' then 'Documents Pending'
    when 'Interested' then 'Interested'
    when 'Contacted' then 'Contacted'
    else 'New'
  end;

  -- When p_new_stage = 'Converted', keep stage/status unchanged until convert_lead_to_client creates/links the Client
  -- and atomically sets stage='Converted', status='Converted', and converted_client_id.
  update public.leads
  set
    stage = case when p_new_stage = 'Converted' then stage else p_new_stage end,
    status = case when p_new_stage = 'Converted' then status else v_next_status end,
    next_follow_up_at = case when v_is_terminal then null else p_next_follow_up_date end,
    next_follow_up_time = case when v_is_terminal then null else v_clean_next_time end,
    last_contact_date = p_activity_date,
    last_follow_up_at = now(),
    last_remark = v_clean_remarks,
    lost_reason = case when p_new_stage = 'Lost' then v_clean_lost_reason else lost_reason end,
    lost_reason_notes = case when p_new_stage = 'Lost' then v_clean_lost_notes else lost_reason_notes end,
    lost_at = case when p_new_stage = 'Lost' then p_activity_date else lost_at end
  where id = p_lead_id;

  insert into public.activity_logs (
    entity_type, entity_id, lead_id, title, description,
    actor_id, actor_name, activity_type, previous_value, new_value
  )
  values (
    'lead',
    p_lead_id,
    p_lead_id,
    p_type || ' Follow-up (' || v_clean_status || ')',
    v_clean_remarks || ' (Outcome: ' || v_clean_outcome || ')',
    v_actor_id,
    v_actor_name,
    p_type,
    null,
    v_clean_outcome || ' · ' || v_clean_status
  );

  if p_new_stage <> v_lead.stage then
    insert into public.activity_logs (
      entity_type, entity_id, lead_id, title, description,
      actor_id, actor_name, activity_type, previous_value, new_value
    )
    values (
      'lead',
      p_lead_id,
      p_lead_id,
      'Lead Stage Updated',
      v_lead.full_name || ' moved from ' || v_lead.stage || ' to ' || p_new_stage || '.',
      v_actor_id,
      v_actor_name,
      'Stage Changed',
      v_lead.stage,
      p_new_stage
    );
  end if;

  if not v_is_terminal then
    insert into public.activity_logs (
      entity_type, entity_id, lead_id, title, description,
      actor_id, actor_name, activity_type, previous_value, new_value
    )
    values (
      'lead',
      p_lead_id,
      p_lead_id,
      'Next Follow-up Scheduled',
      'Scheduled ' || p_type || ' on ' || to_char(p_next_follow_up_date, 'YYYY-MM-DD') || ' at ' || v_clean_next_time || '.',
      v_actor_id,
      v_actor_name,
      'Follow-up Scheduled',
      coalesce(to_char(v_lead.next_follow_up_at, 'YYYY-MM-DD') || coalesce(' ' || v_lead.next_follow_up_time, ''), 'None'),
      to_char(p_next_follow_up_date, 'YYYY-MM-DD') || ' ' || v_clean_next_time
    );
  end if;

  if p_new_stage = 'Converted' then
    perform public.convert_lead_to_client(p_lead_id, null, true);
  end if;

  return v_completed_row;
end;
$$;
