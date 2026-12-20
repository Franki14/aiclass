-- Team Activity page: a log of Telegram updates, and linking Telegram accounts to salespeople.
create table public.telegram_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  member_id text references public.team_members (id) on delete set null,
  by_name text not null,
  lead_id text references public.leads (id) on delete set null,
  company text not null,
  changes jsonb not null
);
create index telegram_log_at_idx on public.telegram_log (at desc);
alter table public.telegram_log enable row level security;
revoke all on public.telegram_log from anon, authenticated;
grant all on public.telegram_log to service_role;
-- Only a Sales Manager can read the log. Nobody can change it from the app: only the bot writes it.
grant select on public.telegram_log to authenticated;
create policy "managers read telegram log" on public.telegram_log
  for select to authenticated using ((select private.is_manager()));

-- So the manager can recognise each Telegram account.
alter table public.telegram_chats
  add column tg_name text not null default '',
  add column tg_username text not null default '',
  add column seen_at timestamptz not null default now();

-- Only a Sales Manager can see the accounts and link them. The chat history stays hidden.
grant select (chat_id, member_id, code_ok, tg_name, tg_username, seen_at) on public.telegram_chats to authenticated;
grant update (member_id, code_ok, history) on public.telegram_chats to authenticated;
grant delete on public.telegram_chats to authenticated;
create policy "managers read telegram accounts" on public.telegram_chats
  for select to authenticated using ((select private.is_manager()));
create policy "managers link telegram accounts" on public.telegram_chats
  for update to authenticated using ((select private.is_manager())) with check ((select private.is_manager()));
create policy "managers remove telegram accounts" on public.telegram_chats
  for delete to authenticated using ((select private.is_manager()));
