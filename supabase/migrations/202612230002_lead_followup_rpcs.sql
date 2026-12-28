-- Part 2: Lead Follow-up Tracking RPCs (convert, lost, mandatory follow-up activity, reassign)

create or replace function public.convert_lead_to_client(
  p_lead_id uuid,
  p_link_client_id uuid default null,
  p_force boolean default false
)
returns uuid
language plpgsql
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
      stage = 'Converted',
      status = 'Converted',
      converted_client_id = v_client_id,
      converted_at = coalesce(converted_at, current_date),
      last_follow_up_at = now()
    where id = p_lead_id;
    return v_client_id;
  end if;

  if not p_force and v_lead.stage = 'Lost' then
    raise exception 'Lost leads must be reopened to an active stage before converting.';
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
        stage = 'Converted',
        status = 'Converted',
        converted_client_id = v_client_id,
        converted_at = current_date,
        last_follow_up_at = now()
      where id = p_lead_id;

      insert into public.activity_logs (
        entity_type, entity_id, lead_id, client_id, title, description,
        actor_id, actor_name, activity_type, previous_value, new_value
      )
      values (
        'lead', p_lead_id, p_lead_id, v_client_id,
        'Lead Converted (Linked)',
        v_lead.full_name || ' linked to existing client.',
        v_actor_id, v_actor_name, 'Converted', v_lead.stage, 'Converted'
      );

      return v_client_id;
    end if;
  end if;

  v_client_code := private.allocate_next_client_code(current_date);

  perform set_config('app.assignment_note', 'Inherited from converted lead ' || v_lead.full_name, true);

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
      nullif(v_lead.last_remark, ''),
      nullif(v_lead.negotiation_notes, ''),
      nullif(v_lead.notes, ''),
      'Converted from lead (' || coalesce(v_lead.source, 'Direct') || ').'
    ),
    v_actor_id
  )
  returning id into v_client_id;

  update public.leads
  set
    stage = 'Converted',
    status = 'Converted',
    converted_client_id = v_client_id,
    converted_at = current_date,
    last_follow_up_at = now()
  where id = p_lead_id;

  update public.follow_ups
  set status = 'Completed', completed_at = coalesce(completed_at, current_date)
  where lead_id = p_lead_id and status in ('Pending', 'Overdue');

  insert into public.activity_logs (
    entity_type, entity_id, lead_id, client_id, title, description,
    actor_id, actor_name, activity_type, previous_value, new_value
  )
  values
    (
      'lead', p_lead_id, p_lead_id, v_client_id,
      'Lead Converted',
      v_lead.full_name || ' converted to client ' || v_client_code || '.',
      v_actor_id, v_actor_name, 'Converted', v_lead.stage, 'Converted'
    ),
    (
      'customer', v_client_id, p_lead_id, v_client_id,
      'Client Created from Converted Lead',
      'Created client ' || v_client_code || ' from lead ' || v_lead.full_name || '.',
      v_actor_id, v_actor_name, 'Converted', v_lead.stage, v_client_code
    );

  return v_client_id;
end;
$$;

create or replace function public.mark_lead_as_lost(
  p_lead_id uuid,
  p_reason text,
  p_notes text default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_lead public.leads%rowtype;
  v_actor_id uuid := (select auth.uid());
  v_actor_name text := 'System';
  v_clean_reason text := trim(coalesce(p_reason, ''));
  v_clean_notes text := nullif(trim(coalesce(p_notes, '')), '');
begin
  if v_clean_reason = '' then
    raise exception 'Lost reason is required.';
  end if;
  if v_clean_reason = 'Other' and v_clean_notes is null then
    raise exception 'Explanation is required when Lost reason is Other.';
  end if;

  select * into v_lead
  from public.leads
  where id = p_lead_id
  for update;

  if not found then
    raise exception 'Lead not found or access denied.';
  end if;

  if v_lead.stage = 'Converted' then
    raise exception 'Converted leads cannot be marked as Lost.';
  end if;

  if v_actor_id is not null then
    select coalesce(nullif(trim(p.full_name), ''), p.email, 'User') into v_actor_name
    from public.profiles p where p.id = v_actor_id;
  end if;

  update public.leads
  set
    stage = 'Lost',
    status = 'Lost',
    lost_reason = v_clean_reason,
    lost_reason_notes = v_clean_notes,
    lost_at = current_date,
    last_follow_up_at = now(),
    last_remark = v_clean_reason || coalesce(' — ' || v_clean_notes, '')
  where id = p_lead_id;

  update public.follow_ups
  set status = 'Completed', completed_at = coalesce(completed_at, current_date)
  where lead_id = p_lead_id and status in ('Pending', 'Overdue');

  insert into public.activity_logs (
    entity_type, entity_id, lead_id, title, description,
    actor_id, actor_name, activity_type, previous_value, new_value
  )
  values (
    'lead',
    p_lead_id,
    p_lead_id,
    'Lead Marked as Lost',
    'Reason: ' || v_clean_reason || coalesce(' — ' || v_clean_notes, '') || '.',
    v_actor_id,
    v_actor_name,
    'Lost',
    v_lead.stage,
    'Lost'
  );
end;
$$;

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
  p_lost_notes text default null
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
  v_is_terminal boolean := p_new_stage in ('Converted', 'Lost');
  v_completed_row public.follow_ups%rowtype;
  v_next_status text;
begin
  if v_actor_id is null or not (select private.has_module_permission('leads', 'edit')) then
    raise exception 'Permission denied: you do not have access to record lead follow-ups.';
  end if;

  if v_clean_remarks = '' then
    raise exception 'Remarks (What Happened) are required.';
  end if;
  if v_clean_outcome = '' then
    raise exception 'Result / Outcome is required.';
  end if;
  if v_clean_time = '' then
    raise exception 'Activity time is required.';
  end if;
  if not v_is_terminal and (p_next_follow_up_date is null or v_clean_next_time is null) then
    raise exception 'Next follow-up date and time are required before completing an activity.';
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

  update public.follow_ups
  set status = 'Completed', completed_at = coalesce(completed_at, p_activity_date)
  where lead_id = p_lead_id and status in ('Pending', 'Overdue');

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
    'Completed',
    p_activity_date,
    v_actor_id
  )
  returning * into v_completed_row;

  if not v_is_terminal then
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
    p_type || ' Follow-up Completed',
    v_clean_remarks || ' (Outcome: ' || v_clean_outcome || ')',
    v_actor_id,
    v_actor_name,
    p_type,
    null,
    v_clean_outcome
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

create or replace function public.reassign_lead_with_reason(
  p_lead_id uuid,
  p_new_counsellor_id uuid,
  p_reason text
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_lead public.leads%rowtype;
  v_prev_name text := 'Unassigned';
  v_new_name text := 'Unassigned';
  v_actor_id uuid := (select auth.uid());
  v_actor_name text := 'Admin';
  v_clean_reason text := trim(coalesce(p_reason, ''));
begin
  if not (select private.is_admin()) and not (select private.can_manage_all_leads()) then
    raise exception 'Forbidden: you do not have permission to reassign leads between employees.';
  end if;
  if p_new_counsellor_id is null then
    raise exception 'New assigned employee is required.';
  end if;
  if v_clean_reason = '' then
    raise exception 'Reason for reassignment is required.';
  end if;

  select * into v_lead
  from public.leads
  where id = p_lead_id
  for update;

  if not found then
    raise exception 'Lead not found.';
  end if;

  if v_lead.assigned_counsellor_id = p_new_counsellor_id then
    raise exception 'Please select a different employee to reassign this lead.';
  end if;

  if v_lead.assigned_counsellor_id is not null then
    select coalesce(c.name, 'Unassigned') into v_prev_name
    from public.counsellors c where c.id = v_lead.assigned_counsellor_id;
  end if;

  select c.name into v_new_name
  from public.counsellors c where c.id = p_new_counsellor_id;

  if v_new_name is null then
    raise exception 'Selected employee does not exist.';
  end if;

  if v_actor_id is not null then
    select coalesce(nullif(trim(p.full_name), ''), p.email, 'Admin') into v_actor_name
    from public.profiles p where p.id = v_actor_id;
  end if;

  perform set_config('app.assignment_note', v_clean_reason, true);

  update public.leads
  set assigned_counsellor_id = p_new_counsellor_id
  where id = p_lead_id;

  update public.follow_ups
  set assigned_counsellor_id = p_new_counsellor_id
  where lead_id = p_lead_id and status in ('Pending', 'Overdue');

  insert into public.activity_logs (
    entity_type, entity_id, lead_id, title, description,
    actor_id, actor_name, activity_type, previous_value, new_value
  )
  values (
    'lead',
    p_lead_id,
    p_lead_id,
    'Employee Reassigned',
    v_lead.full_name || ' reassigned from ' || v_prev_name || ' to ' || v_new_name || '. Reason: ' || v_clean_reason,
    v_actor_id,
    v_actor_name,
    'Reassigned',
    v_prev_name,
    v_new_name
  );
end;
$$;
