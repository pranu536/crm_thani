-- Tighten function execution privileges on bootstrap helpers
revoke all on function public.claim_initial_admin(text) from public, anon;
grant execute on function public.claim_initial_admin(text) to authenticated;

revoke all on function public.has_admin_account() from public;
grant execute on function public.has_admin_account() to anon, authenticated;
