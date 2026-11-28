-- Allow the app's API roles to reach the tables. Row Level Security (enabled on every table) still
-- decides which rows each user can see or change. Newer Supabase projects do not grant this by default.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
-- Public, read-only content for the marketing site (pricing, sports, library, feature flags).
grant select on public.sports, public.positions, public.system_library, public.assessment_packages, public.feature_flags to anon;
-- Future tables follow the same rule.
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
