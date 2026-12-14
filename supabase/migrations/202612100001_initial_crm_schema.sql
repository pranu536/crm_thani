-- Thani Immigrations CRM: Initial Schema Migration
-- Creates private schema, tables, constraints, and foreign-key indexes.

create schema if not exists private;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Profiles & Roles (linked 1:1 with auth.users; only 'Admin' and 'Counsellor' allowed)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null unique,
  role text not null default 'Counsellor' check (role in ('Admin', 'Counsellor')),
  is_active boolean not null default true,
  theme_preference text not null default 'light' check (theme_preference in ('light', 'dark')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Counsellors (Consultancy staff/employees; optionally linked to an individual Auth user)
create table if not exists public.counsellors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references public.profiles(id) on delete set null,
  account_id text unique,
  name text not null,
  email text not null unique,
  login_email text unique,
  phone text not null,
  specialization text not null,
  status text not null default 'Active' check (status in ('Active', 'On Leave', 'Inactive')),
  avatar_initials text not null default 'CN',
  joined_date date not null default current_date,
  target_conversions integer not null default 12 check (target_conversions >= 1 and target_conversions <= 500),
  account_enabled boolean not null default false,
  last_login_at date,
  deactivated_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Leads
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null,
  phone text not null,
  country text not null,
  interested_destination text not null,
  interested_visa_type text not null,
  service_category text not null default 'Study Abroad',
  source text not null default 'Website',
  assigned_counsellor_id uuid references public.counsellors(id) on delete set null,
  stage text not null default 'New' check (stage in ('New', 'Follow-up', 'Negotiation', 'Won', 'Lost')),
  status text not null default 'New' check (status in ('New', 'Contacted', 'Qualified', 'Converted', 'Not Interested', 'Unreachable', 'Lost')),
  notes text not null default '',
  negotiation_notes text,
  created_date date not null default current_date,
  last_contact_date date,
  next_follow_up_at date,
  lost_reason text,
  lost_reason_notes text,
  lost_at date,
  converted_client_id uuid,
  converted_at date,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Clients (Registered & Won-converted customers)
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  client_code text not null unique,
  source_lead_id uuid unique references public.leads(id) on delete set null,
  full_name text not null,
  email text not null,
  phone text not null,
  date_of_birth date,
  nationality text not null default '',
  passport_number text not null default '',
  current_country text not null default '',
  interested_destination text not null,
  visa_category text not null,
  service_category text not null default 'Study Abroad',
  journey_step text not null default 'Counselling and Consultation',
  assigned_counsellor_id uuid references public.counsellors(id) on delete set null,
  status text not null default 'Active' check (status in ('Active', 'On Hold', 'Completed', 'Inactive')),
  joined_date date not null default current_date,
  notes text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.leads
  drop constraint if exists leads_converted_client_id_fkey;
alter table public.leads
  add constraint leads_converted_client_id_fkey
  foreign key (converted_client_id) references public.clients(id) on delete set null;

-- 5. Follow-ups (Linked to a Lead or Client)
create table if not exists public.follow_ups (
  id uuid primary key default gen_random_uuid(),
  subject_type text not null check (subject_type in ('Lead', 'Customer')),
  lead_id uuid references public.leads(id) on delete cascade,
  client_id uuid references public.clients(id) on delete cascade,
  subject_name text not null,
  assigned_counsellor_id uuid references public.counsellors(id) on delete set null,
  follow_up_date date not null,
  follow_up_time text,
  type text not null,
  notes text not null,
  status text not null default 'Pending' check (status in ('Pending', 'Completed', 'Overdue')),
  completed_at date,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint follow_ups_subject_check check (
    (subject_type = 'Lead' and lead_id is not null and client_id is null) or
    (subject_type = 'Customer' and client_id is not null)
  )
);

-- 6. Appointments
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  counsellor_id uuid not null references public.counsellors(id) on delete restrict,
  appointment_date date not null,
  appointment_time text not null,
  type text not null,
  location_or_link text not null,
  status text not null default 'Scheduled' check (status in ('Scheduled', 'Completed', 'Cancelled', 'Rescheduled')),
  notes text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. Quotations
create table if not exists public.quotations (
  id uuid primary key default gen_random_uuid(),
  quotation_number text not null unique,
  subject_type text not null check (subject_type in ('Lead', 'Customer')),
  lead_id uuid references public.leads(id) on delete cascade,
  client_id uuid references public.clients(id) on delete cascade,
  subject_name text not null,
  subject_email text,
  subject_phone text,
  destination_country text not null,
  visa_category text not null,
  service_category text not null,
  service_description text not null,
  consultancy_fee numeric(12,2) not null default 0 check (consultancy_fee >= 0),
  additional_charges numeric(12,2) not null default 0 check (additional_charges >= 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  total_amount numeric(12,2) not null default 0 check (total_amount >= 0),
  created_date date not null default current_date,
  expiry_date date not null,
  status text not null default 'Draft' check (status in ('Draft', 'Sent', 'Accepted', 'Rejected', 'Expired')),
  notes text not null default '',
  converted_invoice_id uuid,
  converted_at date,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint quotations_subject_check check (
    (subject_type = 'Lead' and lead_id is not null) or
    (subject_type = 'Customer' and client_id is not null)
  )
);

-- 8. Invoices
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  client_id uuid not null references public.clients(id) on delete restrict,
  source_quotation_id uuid unique references public.quotations(id) on delete set null,
  service_category text,
  service_description text not null,
  invoice_date date not null default current_date,
  due_date date not null,
  total_amount numeric(12,2) not null check (total_amount >= 0),
  amount_paid numeric(12,2) not null default 0 check (amount_paid >= 0),
  balance_due numeric(12,2) not null default 0 check (balance_due >= 0),
  status text not null default 'Pending' check (status in ('Paid', 'Partially Paid', 'Pending', 'Overdue')),
  notes text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.quotations
  drop constraint if exists quotations_converted_invoice_id_fkey;
alter table public.quotations
  add constraint quotations_converted_invoice_id_fkey
  foreign key (converted_invoice_id) references public.invoices(id) on delete set null;

-- 9. Invoice Payments
create table if not exists public.invoice_payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  payment_date date not null default current_date,
  method text not null,
  reference text,
  notes text,
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 10. Assignment History (Tracks every counsellor assignment & reassignment)
create table if not exists public.assignment_history (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('lead', 'client')),
  lead_id uuid references public.leads(id) on delete cascade,
  client_id uuid references public.clients(id) on delete cascade,
  previous_counsellor_id uuid references public.counsellors(id) on delete set null,
  previous_counsellor_name text not null default 'Unassigned',
  new_counsellor_id uuid references public.counsellors(id) on delete set null,
  new_counsellor_name text not null default 'Unassigned',
  assigned_by uuid references public.profiles(id) on delete set null,
  assigned_by_name text not null default 'System',
  note text,
  created_at timestamptz not null default now(),
  constraint assignment_history_target_check check (
    (entity_type = 'lead' and lead_id is not null and client_id is null) or
    (entity_type = 'client' and client_id is not null and lead_id is null)
  )
);

-- 11. Activity Logs
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('lead', 'customer', 'quotation', 'invoice', 'appointment', 'counsellor')),
  entity_id uuid not null,
  lead_id uuid references public.leads(id) on delete cascade,
  client_id uuid references public.clients(id) on delete cascade,
  title text not null,
  description text not null,
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text not null default 'System',
  created_at timestamptz not null default now()
);

-- 12. Workspace Settings (Single shared consultancy configuration row; no credentials)
create table if not exists public.workspace_settings (
  id integer primary key default 1 check (id = 1),
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Indexes on all Foreign Keys and query columns
create index if not exists idx_counsellors_user_id on public.counsellors(user_id);
create index if not exists idx_counsellors_status on public.counsellors(status);

create index if not exists idx_leads_assigned_counsellor_id on public.leads(assigned_counsellor_id);
create index if not exists idx_leads_converted_client_id on public.leads(converted_client_id);
create index if not exists idx_leads_created_by on public.leads(created_by);
create index if not exists idx_leads_stage on public.leads(stage);

create index if not exists idx_clients_assigned_counsellor_id on public.clients(assigned_counsellor_id);
create index if not exists idx_clients_source_lead_id on public.clients(source_lead_id);
create index if not exists idx_clients_created_by on public.clients(created_by);
create index if not exists idx_clients_status on public.clients(status);

create index if not exists idx_follow_ups_lead_id on public.follow_ups(lead_id);
create index if not exists idx_follow_ups_client_id on public.follow_ups(client_id);
create index if not exists idx_follow_ups_assigned_counsellor_id on public.follow_ups(assigned_counsellor_id);
create index if not exists idx_follow_ups_created_by on public.follow_ups(created_by);

create index if not exists idx_appointments_client_id on public.appointments(client_id);
create index if not exists idx_appointments_counsellor_id on public.appointments(counsellor_id);
create index if not exists idx_appointments_created_by on public.appointments(created_by);
create index if not exists idx_appointments_date on public.appointments(appointment_date);

create index if not exists idx_quotations_lead_id on public.quotations(lead_id);
create index if not exists idx_quotations_client_id on public.quotations(client_id);
create index if not exists idx_quotations_converted_invoice_id on public.quotations(converted_invoice_id);
create index if not exists idx_quotations_created_by on public.quotations(created_by);

create index if not exists idx_invoices_client_id on public.invoices(client_id);
create index if not exists idx_invoices_source_quotation_id on public.invoices(source_quotation_id);
create index if not exists idx_invoices_created_by on public.invoices(created_by);

create index if not exists idx_invoice_payments_invoice_id on public.invoice_payments(invoice_id);
create index if not exists idx_invoice_payments_recorded_by on public.invoice_payments(recorded_by);

create index if not exists idx_assignment_history_lead_id on public.assignment_history(lead_id);
create index if not exists idx_assignment_history_client_id on public.assignment_history(client_id);
create index if not exists idx_assignment_history_prev_cns on public.assignment_history(previous_counsellor_id);
create index if not exists idx_assignment_history_new_cns on public.assignment_history(new_counsellor_id);
create index if not exists idx_assignment_history_assigned_by on public.assignment_history(assigned_by);

create index if not exists idx_activity_logs_entity_id on public.activity_logs(entity_id);
create index if not exists idx_activity_logs_lead_id on public.activity_logs(lead_id);
create index if not exists idx_activity_logs_client_id on public.activity_logs(client_id);
create index if not exists idx_activity_logs_actor_id on public.activity_logs(actor_id);

-- Updated_at triggers
drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();

drop trigger if exists trg_counsellors_updated_at on public.counsellors;
create trigger trg_counsellors_updated_at before update on public.counsellors
  for each row execute function private.set_updated_at();

drop trigger if exists trg_leads_updated_at on public.leads;
create trigger trg_leads_updated_at before update on public.leads
  for each row execute function private.set_updated_at();

drop trigger if exists trg_clients_updated_at on public.clients;
create trigger trg_clients_updated_at before update on public.clients
  for each row execute function private.set_updated_at();

drop trigger if exists trg_follow_ups_updated_at on public.follow_ups;
create trigger trg_follow_ups_updated_at before update on public.follow_ups
  for each row execute function private.set_updated_at();

drop trigger if exists trg_appointments_updated_at on public.appointments;
create trigger trg_appointments_updated_at before update on public.appointments
  for each row execute function private.set_updated_at();

drop trigger if exists trg_quotations_updated_at on public.quotations;
create trigger trg_quotations_updated_at before update on public.quotations
  for each row execute function private.set_updated_at();

drop trigger if exists trg_invoices_updated_at on public.invoices;
create trigger trg_invoices_updated_at before update on public.invoices
  for each row execute function private.set_updated_at();

drop trigger if exists trg_workspace_settings_updated_at on public.workspace_settings;
create trigger trg_workspace_settings_updated_at before update on public.workspace_settings
  for each row execute function private.set_updated_at();
