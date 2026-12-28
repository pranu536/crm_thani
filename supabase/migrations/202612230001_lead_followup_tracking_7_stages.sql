-- Part 1: Follow-up tracking columns, 7-stage lead pipeline migration, and immutable history RLS

alter table public.leads
  add column if not exists next_follow_up_time text,
  add column if not exists last_follow_up_at timestamptz,
  add column if not exists last_remark text;

alter table public.follow_ups
  add column if not exists outcome text,
  add column if not exists previous_stage text,
  add column if not exists new_stage text,
  add column if not exists next_follow_up_date date,
  add column if not exists next_follow_up_time text;

alter table public.activity_logs
  add column if not exists activity_type text,
  add column if not exists previous_value text,
  add column if not exists new_value text;

alter table public.leads drop constraint if exists leads_stage_check;
alter table public.leads drop constraint if exists leads_status_check;

update public.leads
set
  stage = case
    when stage = 'Won' or status = 'Converted' then 'Converted'
    when stage = 'Lost' or status = 'Lost' then 'Lost'
    when stage = 'Negotiation' then 'Interested'
    when stage = 'Follow-up' then 'Contacted'
    else 'New'
  end,
  status = case
    when stage = 'Won' or status = 'Converted' then 'Converted'
    when stage = 'Lost' or status = 'Lost' then 'Lost'
    when stage = 'Negotiation' then coalesce(nullif(status, 'Qualified'), 'Interested')
    when stage = 'Follow-up' then 'Contacted'
    else coalesce(status, 'New')
  end,
  last_follow_up_at = coalesce(last_follow_up_at, last_contact_date::timestamptz, updated_at, created_at),
  last_remark = coalesce(last_remark, nullif(trim(negotiation_notes), ''), nullif(trim(notes), ''));

alter table public.leads
  add constraint leads_stage_check
  check (stage in ('New', 'Contacted', 'Interested', 'Documents Pending', 'Payment Pending', 'Converted', 'Lost'));

alter table public.leads
  add constraint leads_status_check
  check (
    status is null or status in (
      'New',
      'Contacted',
      'Interested',
      'Documents Pending',
      'Payment Pending',
      'Qualified',
      'Converted',
      'Not Interested',
      'Unreachable',
      'Lost'
    )
  );

drop policy if exists follow_ups_update_policy on public.follow_ups;
create policy follow_ups_update_policy
on public.follow_ups
for update
to authenticated
using (
  (select private.is_admin())
  or (
    status <> 'Completed'
    and (
      (
        subject_type = 'Customer'
        and (select private.has_module_permission('clients', 'edit'))
        and (select private.can_access_client(follow_ups.client_id))
      )
      or (
        subject_type = 'Lead'
        and (select private.has_module_permission('leads', 'edit'))
        and (select private.can_access_lead(follow_ups.lead_id))
      )
    )
  )
)
with check (
  (select private.is_admin())
  or (
    (
      subject_type = 'Customer'
      and (select private.has_module_permission('clients', 'edit'))
      and (select private.can_access_client(follow_ups.client_id))
    )
    or (
      subject_type = 'Lead'
      and (select private.has_module_permission('leads', 'edit'))
      and (select private.can_access_lead(follow_ups.lead_id))
    )
  )
);

drop policy if exists follow_ups_delete_policy on public.follow_ups;
create policy follow_ups_delete_policy
on public.follow_ups
for delete
to authenticated
using ((select private.is_admin()));
