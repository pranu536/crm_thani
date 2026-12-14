-- Thani Immigrations CRM: Custom Quotation & Invoice Document Numbering System
-- Preserves all existing quotation/invoice numbers and generates future numbers atomically.

-- 1. Admin-only configuration table for Quotation and Invoice numbering patterns
create table if not exists public.document_numbering_configs (
  doc_type text primary key check (doc_type in ('quotation', 'invoice')),
  prefix text not null check (length(trim(prefix)) >= 1 and length(trim(prefix)) <= 24),
  include_year boolean not null default true,
  include_month boolean not null default false,
  separator text not null default '-' check (separator in ('-', '/', '')),
  sequence_digits integer not null default 3 check (sequence_digits >= 2 and sequence_digits <= 8),
  sequence_placement text not null default 'after_date' check (sequence_placement in ('after_date', 'before_date')),
  suffix text not null default '' check (length(suffix) <= 24),
  starting_sequence integer not null default 1 check (starting_sequence >= 1),
  next_sequence integer not null default 1 check (next_sequence >= 1),
  reset_yearly boolean not null default true,
  last_sequence_year integer,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_document_numbering_configs_updated_at on public.document_numbering_configs;
create trigger trg_document_numbering_configs_updated_at
  before update on public.document_numbering_configs
  for each row execute function private.set_updated_at();

-- 2. Independent sequence counters (per year when reset_yearly=true, or GLOBAL otherwise)
create table if not exists public.document_sequence_counters (
  doc_type text not null references public.document_numbering_configs(doc_type) on delete cascade,
  scope_key text not null,
  next_seq integer not null default 1 check (next_seq >= 1),
  updated_at timestamptz not null default now(),
  primary key (doc_type, scope_key)
);

drop trigger if exists trg_document_sequence_counters_updated_at on public.document_sequence_counters;
create trigger trg_document_sequence_counters_updated_at
  before update on public.document_sequence_counters
  for each row execute function private.set_updated_at();

-- 3. Seed default configurations and advance current-year counter past any existing records
insert into public.document_numbering_configs (
  doc_type, prefix, include_year, include_month, separator,
  sequence_digits, sequence_placement, suffix, starting_sequence,
  next_sequence, reset_yearly, last_sequence_year
)
values
  (
    'quotation',
    'QTN',
    true,
    false,
    '-',
    3,
    'after_date',
    '',
    1,
    greatest(1, (select count(*)::integer + 1 from public.quotations)),
    true,
    extract(year from current_date)::integer
  ),
  (
    'invoice',
    'INV',
    true,
    false,
    '-',
    3,
    'after_date',
    '',
    1,
    greatest(1, (select count(*)::integer + 1 from public.invoices)),
    true,
    extract(year from current_date)::integer
  )
on conflict (doc_type) do nothing;

insert into public.document_sequence_counters (doc_type, scope_key, next_seq)
values
  (
    'quotation',
    to_char(current_date, 'YYYY'),
    greatest(1, (select count(*)::integer + 1 from public.quotations where extract(year from created_date) = extract(year from current_date)))
  ),
  (
    'invoice',
    to_char(current_date, 'YYYY'),
    greatest(1, (select count(*)::integer + 1 from public.invoices where extract(year from invoice_date) = extract(year from current_date)))
  )
on conflict (doc_type, scope_key) do nothing;

-- 4. Strictly Admin-only RLS on numbering configuration & counters
revoke all on public.document_numbering_configs, public.document_sequence_counters from anon, public;
grant select, insert, update, delete on public.document_numbering_configs, public.document_sequence_counters to authenticated;

alter table public.document_numbering_configs enable row level security;
alter table public.document_sequence_counters enable row level security;

drop policy if exists "document_numbering_configs_admin_only" on public.document_numbering_configs;
create policy "document_numbering_configs_admin_only" on public.document_numbering_configs
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists "document_sequence_counters_admin_only" on public.document_sequence_counters;
create policy "document_sequence_counters_admin_only" on public.document_sequence_counters
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- 5. Deterministic pattern formatter + atomic sequence allocator (private schema)
create or replace function private.format_document_number(
  p_prefix text,
  p_include_year boolean,
  p_include_month boolean,
  p_separator text,
  p_digits integer,
  p_placement text,
  p_suffix text,
  p_doc_date date,
  p_seq integer
)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_parts text[] := array[]::text[];
  v_date_parts text[] := array[]::text[];
  v_seq_str text;
  v_prefix text := trim(coalesce(p_prefix, ''));
  v_suffix text := trim(coalesce(p_suffix, ''));
  v_sep text := coalesce(p_separator, '-');
begin
  v_seq_str := lpad(greatest(1, p_seq)::text, greatest(2, least(8, p_digits)), '0');

  if p_include_year then
    v_date_parts := array_append(v_date_parts, to_char(p_doc_date, 'YYYY'));
  end if;
  if p_include_month then
    v_date_parts := array_append(v_date_parts, to_char(p_doc_date, 'MM'));
  end if;

  if v_prefix <> '' then
    v_parts := array_append(v_parts, v_prefix);
  end if;

  if p_placement = 'before_date' then
    v_parts := array_append(v_parts, v_seq_str);
    v_parts := v_parts || v_date_parts;
  else
    v_parts := v_parts || v_date_parts;
    v_parts := array_append(v_parts, v_seq_str);
  end if;

  if v_suffix <> '' then
    v_parts := array_append(v_parts, v_suffix);
  end if;

  return array_to_string(v_parts, v_sep);
end;
$$;

create or replace function private.allocate_next_document_number(
  p_doc_type text,
  p_doc_date date default current_date
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cfg public.document_numbering_configs%rowtype;
  v_date date := coalesce(p_doc_date, current_date);
  v_scope text;
  v_seq integer;
  v_candidate text;
  v_exists boolean;
  v_attempts integer := 0;
begin
  select *
  into v_cfg
  from public.document_numbering_configs
  where doc_type = p_doc_type
  for update;

  if not found then
    raise exception 'Document numbering configuration missing for %.', p_doc_type;
  end if;

  v_scope := case
    when v_cfg.reset_yearly then to_char(v_date, 'YYYY')
    else 'GLOBAL'
  end;

  insert into public.document_sequence_counters (doc_type, scope_key, next_seq)
  values (p_doc_type, v_scope, v_cfg.starting_sequence)
  on conflict (doc_type, scope_key) do nothing;

  select next_seq
  into v_seq
  from public.document_sequence_counters
  where doc_type = p_doc_type and scope_key = v_scope
  for update;

  v_seq := greatest(v_seq, v_cfg.starting_sequence);

  loop
    v_attempts := v_attempts + 1;
    if v_attempts > 10000 then
      raise exception 'Unable to allocate unique document number for %.', p_doc_type;
    end if;

    v_candidate := private.format_document_number(
      v_cfg.prefix,
      v_cfg.include_year,
      v_cfg.include_month,
      v_cfg.separator,
      v_cfg.sequence_digits,
      v_cfg.sequence_placement,
      v_cfg.suffix,
      v_date,
      v_seq
    );

    if p_doc_type = 'quotation' then
      select exists (
        select 1 from public.quotations q where q.quotation_number = v_candidate
      ) into v_exists;
    else
      select exists (
        select 1 from public.invoices i where i.invoice_number = v_candidate
      ) into v_exists;
    end if;

    exit when not v_exists;
    v_seq := v_seq + 1;
  end loop;

  update public.document_sequence_counters
  set next_seq = v_seq + 1
  where doc_type = p_doc_type and scope_key = v_scope;

  update public.document_numbering_configs
  set
    next_sequence = v_seq + 1,
    last_sequence_year = extract(year from v_date)::integer
  where doc_type = p_doc_type;

  return v_candidate;
end;
$$;

revoke all on function private.format_document_number(text, boolean, boolean, text, integer, text, text, date, integer) from public, anon, authenticated;
revoke all on function private.allocate_next_document_number(text, date) from public, anon, authenticated;

-- 6. Atomic Server-Generated Quotation & Invoice Creation RPCs (enforces RLS & permissions)
create or replace function public.create_quotation_auto(
  p_subject_type text,
  p_lead_id uuid,
  p_client_id uuid,
  p_subject_name text,
  p_subject_email text,
  p_subject_phone text,
  p_destination_country text,
  p_visa_category text,
  p_service_category text,
  p_service_description text,
  p_consultancy_fee numeric,
  p_additional_charges numeric,
  p_discount numeric,
  p_created_date date,
  p_expiry_date date,
  p_status text,
  p_notes text
)
returns public.quotations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_actor_name text := 'User';
  v_doc_date date := coalesce(p_created_date, current_date);
  v_q_number text;
  v_total numeric(12,2);
  v_row public.quotations%rowtype;
begin
  if v_uid is null or not (select private.has_module_permission('quotations', 'create')) then
    raise exception 'Permission denied: you do not have access to create quotations.';
  end if;

  if not (select private.can_access_quotation(p_lead_id, p_client_id)) then
    raise exception 'Access denied for the selected lead or client.';
  end if;

  select coalesce(nullif(trim(p.full_name), ''), p.email, 'User')
  into v_actor_name
  from public.profiles p
  where p.id = v_uid;

  v_q_number := private.allocate_next_document_number('quotation', v_doc_date);
  v_total := greatest(
    0,
    round(coalesce(p_consultancy_fee, 0) + coalesce(p_additional_charges, 0) - coalesce(p_discount, 0), 2)
  );

  insert into public.quotations (
    quotation_number, subject_type, lead_id, client_id,
    subject_name, subject_email, subject_phone,
    destination_country, visa_category, service_category, service_description,
    consultancy_fee, additional_charges, discount, total_amount,
    created_date, expiry_date, status, notes, created_by
  )
  values (
    v_q_number, p_subject_type, p_lead_id, p_client_id,
    p_subject_name, p_subject_email, p_subject_phone,
    p_destination_country, p_visa_category, p_service_category, p_service_description,
    greatest(0, coalesce(p_consultancy_fee, 0)),
    greatest(0, coalesce(p_additional_charges, 0)),
    greatest(0, coalesce(p_discount, 0)),
    v_total,
    v_doc_date, p_expiry_date, coalesce(p_status, 'Draft'), coalesce(p_notes, ''), v_uid
  )
  returning * into v_row;

  insert into public.activity_logs (
    entity_type, entity_id, lead_id, client_id, title, description, actor_id, actor_name
  )
  values (
    'quotation', v_row.id, v_row.lead_id, v_row.client_id,
    'Quotation Created',
    v_row.quotation_number || ' (' || v_row.service_category || ') issued for ' || v_row.subject_name || '.',
    v_uid, v_actor_name
  );

  return v_row;
end;
$$;

create or replace function public.create_invoice_auto(
  p_client_id uuid,
  p_source_quotation_id uuid,
  p_service_category text,
  p_service_description text,
  p_invoice_date date,
  p_due_date date,
  p_total_amount numeric,
  p_amount_paid numeric,
  p_status text,
  p_notes text
)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_actor_name text := 'User';
  v_doc_date date := coalesce(p_invoice_date, current_date);
  v_inv_number text;
  v_total numeric(12,2);
  v_paid numeric(12,2);
  v_balance numeric(12,2);
  v_status text;
  v_client_name text := 'Client';
  v_existing_inv public.invoices%rowtype;
  v_row public.invoices%rowtype;
begin
  if v_uid is null or not (select private.has_module_permission('invoices', 'create')) then
    raise exception 'Permission denied: you do not have access to create invoices.';
  end if;

  if not (select private.can_access_client(p_client_id)) then
    raise exception 'Access denied for the selected client.';
  end if;

  -- Prevent duplicate invoice when linked to a quotation
  if p_source_quotation_id is not null then
    select * into v_existing_inv
    from public.invoices
    where source_quotation_id = p_source_quotation_id
    limit 1;

    if found then
      return v_existing_inv;
    end if;
  end if;

  select full_name into v_client_name from public.clients where id = p_client_id;
  select coalesce(nullif(trim(p.full_name), ''), p.email, 'User')
  into v_actor_name
  from public.profiles p
  where p.id = v_uid;

  v_inv_number := private.allocate_next_document_number('invoice', v_doc_date);
  v_total := greatest(0, round(coalesce(p_total_amount, 0), 2));
  v_paid := least(v_total, greatest(0, round(coalesce(p_amount_paid, 0), 2)));
  v_balance := greatest(0, round(v_total - v_paid, 2));

  v_status := case
    when v_paid >= v_total and v_total > 0 then 'Paid'
    when v_paid > 0 and v_paid < v_total then 'Partially Paid'
    when p_status = 'Overdue' or (p_due_date is not null and p_due_date < current_date) then 'Overdue'
    else coalesce(p_status, 'Pending')
  end;

  insert into public.invoices (
    invoice_number, client_id, source_quotation_id, service_category,
    service_description, invoice_date, due_date, total_amount,
    amount_paid, balance_due, status, notes, created_by
  )
  values (
    v_inv_number, p_client_id, p_source_quotation_id, p_service_category,
    p_service_description, v_doc_date, p_due_date, v_total,
    v_paid, v_balance, v_status, coalesce(p_notes, ''), v_uid
  )
  returning * into v_row;

  if p_source_quotation_id is not null then
    update public.quotations
    set
      converted_invoice_id = v_row.id,
      converted_at = v_doc_date
    where id = p_source_quotation_id;
  end if;

  insert into public.activity_logs (
    entity_type, entity_id, client_id, title, description, actor_id, actor_name
  )
  values (
    'invoice', v_row.id, v_row.client_id,
    'Invoice Created',
    v_row.invoice_number || ' issued to ' || coalesce(v_client_name, 'Client') || ' (' || v_row.status || ').',
    v_uid, v_actor_name
  );

  return v_row;
end;
$$;

revoke all on function public.create_quotation_auto(text, uuid, uuid, text, text, text, text, text, text, text, numeric, numeric, numeric, date, date, text, text) from public, anon;
grant execute on function public.create_quotation_auto(text, uuid, uuid, text, text, text, text, text, text, text, numeric, numeric, numeric, date, date, text, text) to authenticated;

revoke all on function public.create_invoice_auto(uuid, uuid, text, text, date, date, numeric, numeric, text, text) from public, anon;
grant execute on function public.create_invoice_auto(uuid, uuid, text, text, date, date, numeric, numeric, text, text) to authenticated;
