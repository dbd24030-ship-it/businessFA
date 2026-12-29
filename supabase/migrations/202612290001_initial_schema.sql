-- ClearLedger initial schema
-- Apply in Supabase SQL Editor. RLS is enabled on every business-owned table.

create extension if not exists pgcrypto;

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  currency_code text not null default 'INR' check (currency_code ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.business_members (
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner','admin','member','viewer')),
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  customer_name text,
  status text not null default 'active' check (status in ('planned','active','on_hold','completed','cancelled')),
  contract_value numeric(18,2) not null default 0 check (contract_value >= 0),
  start_date date,
  expected_end_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  kind text not null check (kind in ('income','expense')),
  amount numeric(18,2) not null check (amount > 0),
  transaction_date date not null default current_date,
  category text not null,
  description text,
  reference text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  kind text not null check (kind in ('receivable','payable')),
  counterparty_name text not null,
  invoice_number text,
  amount numeric(18,2) not null check (amount > 0),
  amount_paid numeric(18,2) not null default 0 check (amount_paid >= 0 and amount_paid <= amount),
  issue_date date,
  due_date date,
  status text not null default 'pending' check (status in ('draft','pending','part_paid','paid','overdue','disputed','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.loans (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  lender_name text not null,
  loan_name text,
  principal_amount numeric(18,2) not null check (principal_amount > 0),
  outstanding_principal numeric(18,2) not null check (outstanding_principal >= 0 and outstanding_principal <= principal_amount),
  annual_interest_rate numeric(7,4) check (annual_interest_rate >= 0),
  start_date date,
  end_date date,
  status text not null default 'active' check (status in ('active','closed','defaulted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.loan_repayments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  loan_id uuid not null references public.loans(id) on delete cascade,
  due_date date not null,
  total_amount numeric(18,2) not null check (total_amount > 0),
  principal_component numeric(18,2) not null default 0 check (principal_component >= 0),
  interest_component numeric(18,2) not null default 0 check (interest_component >= 0),
  paid_amount numeric(18,2) not null default 0 check (paid_amount >= 0 and paid_amount <= total_amount),
  status text not null default 'upcoming' check (status in ('upcoming','part_paid','paid','overdue')),
  created_at timestamptz not null default now()
);

create index if not exists projects_business_id_idx on public.projects(business_id);
create index if not exists transactions_business_date_idx on public.transactions(business_id, transaction_date desc);
create index if not exists invoices_business_due_idx on public.invoices(business_id, due_date);
create index if not exists loans_business_id_idx on public.loans(business_id);
create index if not exists repayments_business_due_idx on public.loan_repayments(business_id, due_date);

create or replace function public.is_business_member(target_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.business_members bm
    where bm.business_id = target_business_id
      and bm.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_business_member(uuid) from public;
grant execute on function public.is_business_member(uuid) to authenticated;

alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.projects enable row level security;
alter table public.transactions enable row level security;
alter table public.invoices enable row level security;
alter table public.loans enable row level security;
alter table public.loan_repayments enable row level security;

create policy "Members can view their businesses"
on public.businesses for select to authenticated
using (public.is_business_member(id));

create policy "Authenticated users can create a business"
on public.businesses for insert to authenticated
with check (true);

create policy "Owners and admins can update business"
on public.businesses for update to authenticated
using (exists (
  select 1 from public.business_members bm
  where bm.business_id = id and bm.user_id = (select auth.uid())
    and bm.role in ('owner','admin')
))
with check (exists (
  select 1 from public.business_members bm
  where bm.business_id = id and bm.user_id = (select auth.uid())
    and bm.role in ('owner','admin')
));

create policy "Members can view memberships"
on public.business_members for select to authenticated
using (public.is_business_member(business_id));

create policy "Users can create the first owner membership"
on public.business_members for insert to authenticated
with check (user_id = (select auth.uid()) and role = 'owner'
  and not exists (select 1 from public.business_members existing where existing.business_id = business_id));

create policy "Owners and admins can manage memberships"
on public.business_members for all to authenticated
using (exists (
  select 1 from public.business_members actor
  where actor.business_id = business_id and actor.user_id = (select auth.uid())
    and actor.role in ('owner','admin')
))
with check (exists (
  select 1 from public.business_members actor
  where actor.business_id = business_id and actor.user_id = (select auth.uid())
    and actor.role in ('owner','admin')
));

create policy "Members can access projects"
on public.projects for all to authenticated
using (public.is_business_member(business_id))
with check (public.is_business_member(business_id));

create policy "Members can access transactions"
on public.transactions for all to authenticated
using (public.is_business_member(business_id))
with check (public.is_business_member(business_id));

create policy "Members can access invoices"
on public.invoices for all to authenticated
using (public.is_business_member(business_id))
with check (public.is_business_member(business_id));

create policy "Members can access loans"
on public.loans for all to authenticated
using (public.is_business_member(business_id))
with check (public.is_business_member(business_id));

create policy "Members can access loan repayments"
on public.loan_repayments for all to authenticated
using (public.is_business_member(business_id))
with check (public.is_business_member(business_id));
