-- Team members can read, add and edit leads. Only a Sales Manager can delete one.
create function private.is_manager() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_members where auth_user_id = (select auth.uid()) and active and role = 'Sales Manager');
$$;
revoke all on function private.is_manager() from public;
grant execute on function private.is_manager() to authenticated;

drop policy "members manage leads" on public.leads;
create policy "members read leads" on public.leads
  for select to authenticated using ((select private.is_member()));
create policy "members add leads" on public.leads
  for insert to authenticated with check ((select private.is_member()));
create policy "members edit leads" on public.leads
  for update to authenticated using ((select private.is_member())) with check ((select private.is_member()));
create policy "managers delete leads" on public.leads
  for delete to authenticated using ((select private.is_manager()));
