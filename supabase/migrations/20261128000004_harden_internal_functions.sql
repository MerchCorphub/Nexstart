-- Trigger/internal functions are never callable through the API.
revoke execute on function public.log_case_status() from public, anon, authenticated;
revoke execute on function public.guard_athlete_update() from public, anon, authenticated;
revoke execute on function public.guard_team_history() from public, anon, authenticated;
revoke execute on function public.touch_updated_at() from public, anon, authenticated;
