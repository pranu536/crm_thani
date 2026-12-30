-- Fix Lead-to-Client conversion RPC:
-- 1. Run convert_lead_to_client as SECURITY DEFINER with explicit RBAC checks (leads.edit + can_access_lead)
--    so authorized Admins and Employees can convert leads without failing clients_insert_policy when clients.create is disabled or lead is unassigned.
-- 2. Validate required lead fields cleanly and prevent duplicate conversions atomically.
-- 3. Transfer all lead details on creation and backfill missing details on safe linking.
-- 4. Automatically trigger conversion inside record_lead_followup_activity when stage moves to Converted.

create or replace function public.convert_lead_to_client(
  p_lead_id uuid,
  p_link_client_id uuid default null,
  p_force boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead public.leads%rowtype;
  v_existing_client public.clients%rowtype;
  v_client_id uuid;
  v_client_code text;
  v_actor_id uuid := (select auth.uid());
  v_actor_name text := 'System';
begin
  if v_actor_id is null then
    raise exception 'Authentication required to convert a lead.';
  end if;

  if not (select private.is_admin()) then
    if not (select private.has_module_permission('leads', 'edit'))
      or not (select private.can_access_lead(p_lead_id))
    then
      raise exception 'Permission denied: you do not have access to convert this lead.';
    end if;
  end if;

  select * into v_lead
  from public.leads
  where id = p_lead_id
  for update;

  if not found then
    raise exception 'Lead not found or access denied.';
  end if;

  -- Idempotent guard 1: lead already points to a valid client
  if v_lead.converted_client_id is not null then
    select id into v_client_id
    from public.clients
    where id = v_lead.converted_client_id;

    if v_client_id is not null then
      update public.leads
      set
        stage = 'Converted',
        status = 'Converted',
        converted_at = coalesce(converted_at, current_date)
      where id = p_lead_id and (stage <> 'Converted' or status <> 'Converted' or converted_at is null);
      return v_client_id;
    end if;
  end if;

  -- Idempotent guard 2: a client record already references this lead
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

  if nullif(trim(coalesce(v_lead.full_name, '')), '') is null
    or nullif(trim(coalesce(v_lead.phone, '')), '') is null
    or nullif(trim(coalesce(v_lead.interested_destination, '')), '') is null
    or nullif(trim(coalesce(v_lead.interested_visa_type, '')), '') is null
  then
    raise exception 'Lead is missing required fields (Full Name, Phone, Destination, or Visa Category) and cannot be converted.';
  end if;

  select coalesce(nullif(trim(p.full_name), ''), p.email, 'User') into v_actor_name
  from public.profiles p where p.id = v_actor_id;

  -- Safe linking when an unlinked existing client with the same contact exists
  if p_link_client_id is not null then
    select * into v_existing_client
    from public.clients
    where id = p_link_client_id
    for update;

    if found and (v_existing_client.source_lead_id is null or v_existing_client.source_lead_id = p_lead_id) then
      update public.clients
      set
        source_lead_id = coalesce(source_lead_id, p_lead_id),
        email = coalesce(nullif(trim(email), ''), nullif(trim(v_lead.email), '')),
        age = coalesce(age, v_lead.age),
        experience_level = coalesce(nullif(trim(experience_level), ''), v_lead.experience_level),
        highest_qualification = coalesce(nullif(trim(highest_qualification), ''), v_lead.highest_qualification),
        current_city = coalesce(nullif(trim(current_city), ''), nullif(trim(v_lead.current_city), '')),
        service_category = coalesce(nullif(trim(service_category), ''), coalesce(v_lead.service_category, 'Study Abroad')),
        service_subcategory = coalesce(nullif(trim(service_subcategory), ''), v_lead.service_subcategory),
        service_details = case
          when service_details is null or service_details = '{}'::jsonb
            then coalesce(v_lead.service_details, '{}'::jsonb)
          else service_details
        end,
        assigned_counsellor_id = coalesce(assigned_counsellor_id, v_lead.assigned_counsellor_id),
        notes = coalesce(
          nullif(trim(notes), ''),
          nullif(trim(v_lead.last_remark), ''),
          nullif(trim(v_lead.negotiation_notes), ''),
          nullif(trim(v_lead.notes), '')
        )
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

        update public.follow_ups
        set status = 'Completed', completed_at = coalesce(completed_at, current_date)
        where lead_id = p_lead_id and status in ('Pending', 'Overdue');

        insert into public.activity_logs (
          entity_type, entity_id, lead_id, client_id, title, description,
          actor_id, actor_name, activity_type, previous_value, new_value
        )
        values (
          'lead', p_lead_id, p_lead_id, v_client_id,
          'Lead Converted (Linked)',
          v_lead.full_name || ' converted and linked to existing client ' || v_existing_client.client_code || '.',
          v_actor_id, v_actor_name, 'Converted', v_lead.stage, 'Converted'
        );

        return v_client_id;
      end if;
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
    nullif(trim(coalesce(v_lead.email, '')), ''),
    v_lead.phone,
    v_lead.age,
    v_lead.experience_level,
    v_lead.highest_qualification,
    null,
    nullif(trim(coalesce(v_lead.current_city, '')), ''),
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
      nullif(trim(v_lead.last_remark), ''),
      nullif(trim(v_lead.negotiation_notes), ''),
      nullif(trim(v_lead.notes), ''),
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

revoke all on function public.convert_lead_to_client(uuid, uuid, boolean) from public, anon;
grant execute on function public.convert_lead_to_client(uuid, uuid, boolean) to authenticated;

-- Also allow Employees who converted a lead (even if they don't have clients.create)
-- and Employees with leads_manage_all to convert atomically without partial state.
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

  if p_new_stage = 'Converted' then
    perform public.convert_lead_to_client(p_lead_id, null, true);
  end if;

  return v_completed_row;
end;
$$;
