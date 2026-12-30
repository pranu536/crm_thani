-- Add per-user read notification persistence and follow-up status support in record_lead_followup_activity

alter table public.profiles
  add column if not exists read_notification_ids jsonb not null default '[]'::jsonb;

drop function if exists public.record_lead_followup_activity(
  uuid, date, text, text, text, text, text, date, text, text, text
);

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

  update public.leads
  set
    stage = p_new_stage,
    status = v_next_status,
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

  return v_completed_row;
end;
$$;

revoke all on function public.record_lead_followup_activity(
  uuid, date, text, text, text, text, text, date, text, text, text, text, uuid
) from public, anon;

grant execute on function public.record_lead_followup_activity(
  uuid, date, text, text, text, text, text, date, text, text, text, text, uuid
) to authenticated;
