-- Which Telegram chat belongs to which salesperson. Only the server can read or write this.
create table public.telegram_chats (
  chat_id bigint primary key,
  member_id text unique references public.team_members (id) on delete cascade,
  code_ok boolean not null default false,
  wrong_codes integer not null default 0,
  wrong_codes_on date,
  history jsonb not null default '[]',
  last_update_id bigint not null default 0,
  created_at timestamptz not null default now()
);
alter table public.telegram_chats enable row level security;
revoke all on public.telegram_chats from anon, authenticated;
grant all on public.telegram_chats to service_role;

-- Same limit as Ask Sales AI in the app: 15 questions a minute, 200 a day.
create function public.take_bot_turn(chat bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare uid uuid := md5('telegram:' || chat)::uuid;
begin
  perform pg_advisory_xact_lock(hashtext(uid::text));
  delete from private.chat_usage where user_id = uid and at < now() - interval '1 day';
  if (select count(*) from private.chat_usage where user_id = uid and at > now() - interval '1 minute') >= 15
     or (select count(*) from private.chat_usage where user_id = uid) >= 200 then
    return false;
  end if;
  insert into private.chat_usage (user_id) values (uid);
  return true;
end $$;
revoke all on function public.take_bot_turn(bigint) from public, anon, authenticated;
grant execute on function public.take_bot_turn(bigint) to service_role;
