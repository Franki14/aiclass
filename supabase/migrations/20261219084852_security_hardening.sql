-- Activity history is a record: it can be added to, but not rewritten or removed on its own.
-- (Deleting a lead still removes its history.)
revoke update, delete on public.activities from authenticated;

-- The name on an activity comes from who is signed in, not from what the browser sends.
create function private.stamp_activity_author() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null then
    select name into new.by_name from public.team_members where auth_user_id = (select auth.uid());
    new.created_at := now();
  end if;
  return new;
end $$;
revoke all on function private.stamp_activity_author() from public;
create trigger stamp_activity_author before insert on public.activities
  for each row execute function private.stamp_activity_author();

-- Stop oversized text, which would slow the app and raise the AI bill.
alter table public.leads add constraint leads_text_length check (
  length(company) <= 200 and length(contact) <= 200 and length(email) <= 320 and length(phone) <= 50
  and length(last_result) <= 2000 and length(next_action) <= 2000 and length(notes) <= 5000);
alter table public.activities add constraint activities_text_length check (length(text) <= 2000);

-- Ask Sales AI: at most 15 questions a minute and 200 a day for each person.
create table private.chat_usage (user_id uuid not null, at timestamptz not null default now());
create index chat_usage_user_at_idx on private.chat_usage (user_id, at);

create function public.take_chat_turn() returns boolean
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null or not private.is_member() then return false; end if;
  perform pg_advisory_xact_lock(hashtext(uid::text));
  delete from private.chat_usage where user_id = uid and at < now() - interval '1 day';
  if (select count(*) from private.chat_usage where user_id = uid and at > now() - interval '1 minute') >= 15
     or (select count(*) from private.chat_usage where user_id = uid) >= 200 then
    return false;
  end if;
  insert into private.chat_usage (user_id) values (uid);
  return true;
end $$;
revoke all on function public.take_chat_turn() from public, anon;
grant execute on function public.take_chat_turn() to authenticated;

-- New tables and functions start closed to people who are not signed in.
alter default privileges for role postgres in schema public revoke all on tables from anon;
alter default privileges for role postgres in schema public revoke all on sequences from anon;
alter default privileges for role postgres in schema public revoke execute on functions from anon;
