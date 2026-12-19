-- Sales Action System: team, leads, activities.
-- Only signed-in people who have an active team_members row can see or change anything.

create table public.team_members (
  id text primary key default 'u-' || gen_random_uuid()::text,
  auth_user_id uuid unique references auth.users (id) on delete set null,
  name text not null check (btrim(name) <> ''),
  email text not null,
  phone text not null default '',
  role text not null default 'Sales Executive' check (role in ('Sales Manager', 'Sales Executive', 'Sales Admin')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index team_members_email_key on public.team_members (lower(email));

create table public.leads (
  id text primary key default 'L-' || gen_random_uuid()::text,
  company text not null check (btrim(company) <> ''),
  contact text not null default '',
  email text not null default '',
  phone text not null default '',
  value numeric(14, 2) not null default 0 check (value >= 0),
  stage text not null check (stage in ('New', 'Contacted', 'Qualified', 'Proposal Sent', 'Negotiation', 'Won', 'Lost')),
  temperature text not null check (temperature in ('Hot', 'Warm', 'Cold')),
  source text not null check (source in ('Website', 'Referral', 'Event', 'Cold Outreach', 'Existing Customer', 'LinkedIn')),
  probability integer not null default 0 check (probability between 0 and 100),
  last_result text not null default '',
  owner_id text not null references public.team_members (id),
  last_contact date,
  next_follow_up date,
  next_action text not null default '',
  quote_expiry date,
  notes text not null default '',
  created_at timestamptz not null default now()
);
create index leads_owner_id_idx on public.leads (owner_id);

create table public.activities (
  id text primary key default 'a-' || gen_random_uuid()::text,
  lead_id text not null references public.leads (id) on delete cascade,
  date date not null,
  type text not null check (type in ('Call', 'Email', 'Meeting', 'WhatsApp', 'Note', 'Follow-up')),
  text text not null,
  by_name text not null default '',
  created_at timestamptz not null default now()
);
create index activities_lead_id_idx on public.activities (lead_id);

-- Helpers live outside the exposed schemas so they cannot be called over the API.
create schema private;

create function private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_members where auth_user_id = (select auth.uid()) and active);
$$;
revoke all on function private.is_member() from public;
grant usage on schema private to authenticated;
grant execute on function private.is_member() to authenticated;

alter table public.team_members enable row level security;
alter table public.leads enable row level security;
alter table public.activities enable row level security;

revoke all on public.team_members, public.leads, public.activities from anon, authenticated;
-- The team list is changed only by the manage-users function, which checks the caller is a manager.
grant select on public.team_members to authenticated;
grant select, insert, update, delete on public.leads, public.activities to authenticated;
grant all on public.team_members, public.leads, public.activities to service_role;

create policy "members read team" on public.team_members
  for select to authenticated using ((select private.is_member()));
create policy "members manage leads" on public.leads
  for all to authenticated using ((select private.is_member())) with check ((select private.is_member()));
create policy "members manage activities" on public.activities
  for all to authenticated using ((select private.is_member())) with check ((select private.is_member()));
