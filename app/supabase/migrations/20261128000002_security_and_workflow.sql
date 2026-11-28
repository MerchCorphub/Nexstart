-- NexStart Phase 1: Row Level Security, authorization helpers and workflow functions.
-- All state transitions happen in SECURITY DEFINER functions that check auth.uid(); the client can
-- never set a case status, payment status, report status or verification flag directly.

-- Authorization helpers ----------------------------------------------------
create or replace function public.has_role(r public.app_role) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from user_roles where user_id = auth.uid() and role = r) $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from user_roles where user_id = auth.uid() and role in ('admin','super_admin')) $$;

create or replace function public.is_guardian_of(aid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from guardian_consents where athlete_id = aid and guardian_id = auth.uid() and status = 'verified') $$;

create or replace function public.can_access_athlete(aid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() = aid or public.is_guardian_of(aid) or public.is_admin() $$;

create or replace function public.is_assigned_analyst(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from assessment_cases where id = cid and analyst_id = auth.uid()) $$;

create or replace function public.can_access_case(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from assessment_cases c where c.id = cid and (public.can_access_athlete(c.athlete_id) or c.analyst_id = auth.uid())) $$;

create or replace function public.flag(k text) returns boolean
language sql stable security definer set search_path = public as $$ select coalesce((select enabled from feature_flags where key = k), false) $$;

create or replace function public.audit(p_action text, p_entity text, p_entity_id text, p_detail text default '') returns void
language sql security definer set search_path = public as $$
  insert into audit_logs (actor_id, action, entity, entity_id, detail) values (auth.uid(), p_action, p_entity, p_entity_id, coalesce(p_detail,'')) $$;

create or replace function public.notify(p_user uuid, p_title text, p_body text, p_link text) returns void
language sql security definer set search_path = public as $$
  insert into notifications (user_id, title, body, link) values (p_user, p_title, p_body, p_link) $$;

create or replace function public.notify_athlete_side(p_case uuid, p_title text, p_body text, p_link text) returns void
language plpgsql security definer set search_path = public as $$
declare a uuid; g uuid;
begin
  select athlete_id into a from assessment_cases where id = p_case;
  perform notify(a, p_title, p_body, p_link);
  for g in select guardian_id from guardian_consents where athlete_id = a and status = 'verified' and guardian_id is not null loop
    perform notify(g, p_title, p_body, p_link);
  end loop;
end $$;

create or replace function public.notify_admins(p_title text, p_body text, p_link text) returns void
language sql security definer set search_path = public as $$
  insert into notifications (user_id, title, body, link)
  select distinct user_id, p_title, p_body, p_link from user_roles where role in ('admin','super_admin') $$;

-- Case status history (every status change is timestamped) ----------------
create or replace function public.log_case_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into case_status_history (case_id, from_status, to_status, actor_id, note, at) values (new.id, null, new.status, auth.uid(), 'Case created', clock_timestamp());
  elsif new.status is distinct from old.status then
    insert into case_status_history (case_id, from_status, to_status, actor_id, note, at)
    values (new.id, old.status, new.status, auth.uid(), coalesce(current_setting('nexstart.status_note', true), ''), clock_timestamp());
  end if;
  return new;
end $$;
create trigger t_case_status after insert or update of status on public.assessment_cases for each row execute function public.log_case_status();

create or replace function public.set_case_status(p_case uuid, p_status public.case_status, p_note text default '') returns void
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('nexstart.status_note', coalesce(p_note, ''), true);
  update assessment_cases set status = p_status where id = p_case;
  perform set_config('nexstart.status_note', '', true);
end $$;
revoke execute on function public.set_case_status(uuid, public.case_status, text) from public, anon, authenticated;

-- New user onboarding (runs on auth signup) --------------------------------
-- Age eligibility is enforced here: under-13 signups are rejected; under-18 athletes stay
-- pending until a verified guardian approves.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'); kind text := coalesce(m->>'account_kind', 'athlete');
  dob date; age int; minor boolean; sport text;
begin
  insert into profiles (id, email, full_name) values (new.id, new.email, coalesce(m->>'full_name', ''));
  if kind = 'guardian' then
    insert into user_roles (user_id, role) values (new.id, 'guardian');
    insert into guardians (id) values (new.id);
    return new;
  end if;
  if kind <> 'athlete' then raise exception 'Invalid account type'; end if;
  dob := (m->>'dob')::date;
  age := date_part('year', age(current_date, dob));
  if age < 13 then raise exception 'NexStart currently supports athletes age 13 and older.'; end if;
  minor := age < 18;
  if minor and coalesce(m->>'guardian_email', '') = '' then raise exception 'A guardian email is required for athletes under 18.'; end if;
  sport := coalesce(nullif(m->>'primary_sport', ''), 'basketball');
  insert into user_roles (user_id, role) values (new.id, 'athlete');
  insert into athletes (id, nexid, first_name, last_name, dob, country, region, primary_sport, level, primary_position, secondary_position,
    grad_year, current_team, goals, status, is_minor, visibility)
  values (new.id, 'NX-' || upper(substr(md5(random()::text), 1, 4)) || '-' || upper(substr(md5(random()::text), 1, 4)),
    coalesce(m->>'first_name', ''), coalesce(m->>'last_name', ''), dob, coalesce(m->>'country', ''), coalesce(m->>'region', ''), sport,
    coalesce(m->>'level', ''), coalesce(m->>'primary_position', ''), coalesce(m->>'secondary_position', ''), nullif(m->>'grad_year', '')::int,
    coalesce(m->>'current_team', ''), coalesce(m->>'goals', ''), case when minor then 'pending_consent' else 'active' end, minor,
    (select jsonb_object_agg(f, case when minor then 'private' else 'members' end) from unnest(array['bio','measurements','team_history','achievements','stats','highlights','goals']) f));
  insert into athlete_sports (athlete_id, sport_key, is_primary) values (new.id, sport, true);
  insert into athlete_sports (athlete_id, sport_key, is_primary)
    select new.id, s, false from jsonb_array_elements_text(coalesce(m->'secondary_sports', '[]')) s where s <> sport and exists (select 1 from sports where key = s)
    on conflict do nothing;
  if coalesce(m->>'current_team', '') <> '' then
    insert into athlete_team_history (athlete_id, team_name, season, level) values (new.id, m->>'current_team', 'Current', coalesce(m->>'level', ''));
  end if;
  if minor then
    insert into guardian_consents (athlete_id, guardian_name, guardian_email, relationship)
    values (new.id, coalesce(m->>'guardian_name', ''), lower(m->>'guardian_email'), coalesce(m->>'guardian_relationship', 'Parent'));
    perform notify(p.id, 'Guardian consent requested', 'An athlete has asked you to approve their NexStart account.', '/guardian')
      from profiles p where lower(p.email) = lower(m->>'guardian_email');
  end if;
  perform notify(new.id, 'Welcome to NexStart', case when minor then 'Your account activates once your guardian approves it.' else 'Your athlete account is ready.' end, '/app');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Protect verified / system fields on athletes from self-edits -------------
create or replace function public.guard_athlete_update() returns trigger
language plpgsql security invoker set search_path = public as $$
declare keep_verified jsonb;
begin
  if public.is_admin() or current_user not in ('authenticated', 'anon') then return new; end if;
  new.id := old.id; new.nexid := old.nexid; new.dob := old.dob; new.status := old.status; new.is_minor := old.is_minor; new.created_at := old.created_at;
  -- A row keeps verified=true only if unchanged; anything new or edited becomes self-reported.
  select coalesce(jsonb_agg(case when exists (select 1 from jsonb_array_elements(old.achievements) o where o = x) then x else x || '{"verified": false}' end), '[]')
    into keep_verified from jsonb_array_elements(new.achievements) x;
  new.achievements := keep_verified;
  select coalesce(jsonb_agg(case when exists (select 1 from jsonb_array_elements(old.stats) o where o = x) then x else x || '{"verified": false}' end), '[]')
    into keep_verified from jsonb_array_elements(new.stats) x;
  new.stats := keep_verified;
  return new;
end $$;
create trigger t_guard_athlete before update on public.athletes for each row execute function public.guard_athlete_update();

create or replace function public.guard_team_history() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if public.is_admin() or current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' then new.verified := false;
  elsif (new.team_name, new.season, new.level) is distinct from (old.team_name, old.season, old.level) then new.verified := false;
  else new.verified := old.verified; end if;
  return new;
end $$;
create trigger t_guard_team before insert or update on public.athlete_team_history for each row execute function public.guard_team_history();

-- Enable RLS on every table ------------------------------------------------
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Profiles & roles
create policy p_profiles_sel on public.profiles for select using (id = auth.uid() or public.is_admin()
  or exists (select 1 from assessment_cases c where c.athlete_id = profiles.id and c.analyst_id = auth.uid())
  or exists (select 1 from guardian_consents g where g.athlete_id = profiles.id and g.guardian_id = auth.uid() and g.status = 'verified'));
create policy p_profiles_upd on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy p_roles_sel on public.user_roles for select using (user_id = auth.uid() or public.is_admin());

-- Reference content: readable by everyone (public pricing & library), writable by admins
create policy p_sports_sel on public.sports for select using (true);
create policy p_sports_adm on public.sports for all using (public.is_admin()) with check (public.is_admin());
create policy p_positions_sel on public.positions for select using (true);
create policy p_positions_adm on public.positions for all using (public.is_admin()) with check (public.is_admin());
create policy p_library_sel on public.system_library for select using (true);
create policy p_library_adm on public.system_library for all using (public.is_admin()) with check (public.is_admin());
create policy p_pkg_sel on public.assessment_packages for select using (active or public.is_admin());
create policy p_pkg_adm on public.assessment_packages for all using (public.is_admin()) with check (public.is_admin());
create policy p_qt_sel on public.questionnaire_templates for select to authenticated using (true);
create policy p_qq_sel on public.questionnaire_questions for select to authenticated using (true);
create policy p_crit_sel on public.evaluation_criteria for select to authenticated using (true);
create policy p_crit_adm on public.evaluation_criteria for all using (public.is_admin()) with check (public.is_admin());
create policy p_wv_sel on public.scoring_weight_versions for select to authenticated using (true);
create policy p_flags_sel on public.feature_flags for select using (true);
create policy p_flags_adm on public.feature_flags for update using (public.is_admin()) with check (public.is_admin());
create policy p_teams_sel on public.teams for select to authenticated using (true);
create policy p_teams_adm on public.teams for all using (public.is_admin()) with check (public.is_admin());

-- Athletes (minor profiles are never visible to other members)
create policy p_ath_sel on public.athletes for select using (public.can_access_athlete(id)
  or exists (select 1 from assessment_cases c where c.athlete_id = athletes.id and c.analyst_id = auth.uid()));
create policy p_ath_upd on public.athletes for update using (public.can_access_athlete(id)) with check (public.can_access_athlete(id));
create policy p_as_all on public.athlete_sports for all using (public.can_access_athlete(athlete_id)) with check (public.can_access_athlete(athlete_id));
create policy p_th_sel on public.athlete_team_history for select using (public.can_access_athlete(athlete_id)
  or exists (select 1 from assessment_cases c where c.athlete_id = athlete_team_history.athlete_id and c.analyst_id = auth.uid()));
create policy p_th_mod on public.athlete_team_history for all using (public.can_access_athlete(athlete_id)) with check (public.can_access_athlete(athlete_id));

-- Guardians & consents
create policy p_guard_sel on public.guardians for select using (id = auth.uid() or public.is_admin());
create policy p_gc_sel on public.guardian_consents for select using (athlete_id = auth.uid() or guardian_id = auth.uid() or public.is_admin()
  or (public.has_role('guardian') and lower(guardian_email) = lower(auth.email())));

-- Analysts (athletes may read the credentials of their own analyst for report approval section)
create policy p_an_sel on public.analysts for select using (id = auth.uid() or public.is_admin()
  or exists (select 1 from assessment_cases c where c.analyst_id = analysts.id and public.can_access_athlete(c.athlete_id) and c.status in ('report_published','completed')));
create policy p_aq_sel on public.analyst_qualifications for select using (analyst_id = auth.uid() or public.is_admin()
  or exists (select 1 from assessment_cases c where c.analyst_id = analyst_qualifications.analyst_id and public.can_access_athlete(c.athlete_id) and c.status in ('report_published','completed')));
create policy p_aq_mod on public.analyst_qualifications for all using (analyst_id = auth.uid() or public.is_admin()) with check (analyst_id = auth.uid() or public.is_admin());
create policy p_ac_sel on public.analyst_conflicts for select using (analyst_id = auth.uid() or public.is_admin());

-- Cases
create policy p_case_sel on public.assessment_cases for select using (public.can_access_athlete(athlete_id) or analyst_id = auth.uid());
create policy p_hist_sel on public.case_status_history for select using (public.can_access_case(case_id));
create policy p_resp_sel on public.questionnaire_responses for select using (public.can_access_case(case_id));
create policy p_resp_upd on public.questionnaire_responses for update
  using (exists (select 1 from assessment_cases c where c.id = case_id and public.can_access_athlete(c.athlete_id) and c.status in ('draft','awaiting_payment','awaiting_information')))
  with check (exists (select 1 from assessment_cases c where c.id = case_id and public.can_access_athlete(c.athlete_id) and c.status in ('draft','awaiting_payment','awaiting_information')));
create policy p_film_sel on public.film_submissions for select using (public.can_access_case(case_id));
create policy p_film_ins on public.film_submissions for insert with check (authorized and exists (
  select 1 from assessment_cases c join assessment_packages p on p.id = c.package_id
  where c.id = case_id and c.athlete_id = film_submissions.athlete_id and public.can_access_athlete(c.athlete_id)
    and c.status in ('draft','awaiting_payment','awaiting_information')
    and (select count(*) from film_submissions f where f.case_id = c.id) < p.film_games));
create policy p_film_del on public.film_submissions for delete using (exists (
  select 1 from assessment_cases c where c.id = case_id and public.can_access_athlete(c.athlete_id) and c.status in ('draft','awaiting_payment','awaiting_information')));
create policy p_assign_sel on public.case_assignments for select using (analyst_id = auth.uid() or public.is_admin());

-- Reports: athletes only ever see published reports; review notes are staff-only
create policy p_rep_sel on public.assessment_reports for select using (public.is_admin() or analyst_id = auth.uid()
  or (status = 'published' and exists (select 1 from assessment_cases c where c.id = case_id and public.can_access_athlete(c.athlete_id))));
create policy p_score_sel on public.evaluation_scores for select using (exists (select 1 from assessment_reports r where r.id = report_id and (public.is_admin() or r.analyst_id = auth.uid()
  or (r.status = 'published' and exists (select 1 from assessment_cases c where c.id = r.case_id and public.can_access_athlete(c.athlete_id))))));
create policy p_ev_sel on public.evaluation_evidence for select using (public.is_admin() or public.is_assigned_analyst(case_id));
create policy p_ev_ins on public.evaluation_evidence for insert with check (public.is_assigned_analyst(case_id) and created_by = auth.uid());
create policy p_ev_del on public.evaluation_evidence for delete using (public.is_assigned_analyst(case_id));
create policy p_rr_sel on public.report_reviews for select using (public.is_admin() or exists (select 1 from assessment_reports r where r.id = report_id and r.analyst_id = auth.uid()));
create policy p_rv_sel on public.report_versions for select using (public.is_admin());

-- Development
create policy p_goal_all on public.development_goals for all using (public.can_access_athlete(athlete_id)) with check (public.can_access_athlete(athlete_id));
create policy p_prog_all on public.progress_updates for all
  using (exists (select 1 from development_goals g where g.id = goal_id and public.can_access_athlete(g.athlete_id)))
  with check (exists (select 1 from development_goals g where g.id = goal_id and public.can_access_athlete(g.athlete_id)));

-- Payments (written only by functions / verified webhooks)
create policy p_pay_sel on public.payments for select using (public.is_admin() or payer_id = auth.uid()
  or exists (select 1 from assessment_cases c where c.id = case_id and public.can_access_athlete(c.athlete_id)));
create policy p_ref_sel on public.refunds for select using (public.is_admin());

-- Notifications, privacy, audit
create policy p_note_sel on public.notifications for select using (user_id = auth.uid());
create policy p_note_upd on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy p_pp_all on public.privacy_preferences for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy p_pr_sel on public.privacy_requests for select using (user_id = auth.uid() or public.is_admin());
create policy p_pr_ins on public.privacy_requests for insert with check (user_id = auth.uid() and status = 'open');
create policy p_pr_upd on public.privacy_requests for update using (public.is_admin()) with check (public.is_admin());
create policy p_audit_sel on public.audit_logs for select using (public.is_admin());

-- Private film storage: path is "<case_id>/<file>"
create policy p_films_read on storage.objects for select using (bucket_id = 'films' and public.can_access_case(((storage.foldername(name))[1])::uuid));
create policy p_films_write on storage.objects for insert with check (bucket_id = 'films' and exists (
  select 1 from public.assessment_cases c where c.id = ((storage.foldername(name))[1])::uuid and public.can_access_athlete(c.athlete_id)
    and c.status in ('draft','awaiting_payment','awaiting_information')));
create policy p_films_del on storage.objects for delete using (bucket_id = 'films' and exists (
  select 1 from public.assessment_cases c where c.id = ((storage.foldername(name))[1])::uuid and public.can_access_athlete(c.athlete_id)
    and c.status in ('draft','awaiting_payment','awaiting_information')));

-- Workflow functions -------------------------------------------------------
create or replace function public.compute_nexfit_overall(p_weights jsonb, p_scores jsonb, p_min_coverage numeric, p_classes jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
-- Mirrors src/lib/scoring.ts. Not-assessed categories are excluded, never treated as zero.
declare k text; w numeric; s jsonb; weighted numeric := 0; assessed numeric := 0; ov numeric; cls text;
begin
  for k, w in select key, value::numeric from jsonb_each_text(p_weights) loop
    s := null;
    select x into s from jsonb_array_elements(p_scores) x where x->>'key' = k limit 1;
    if s is not null and not coalesce((s->>'not_assessed')::boolean, false) and s->>'score' is not null then
      weighted := weighted + least(100, greatest(0, (s->>'score')::numeric)) * w / 100; assessed := assessed + w;
    end if;
  end loop;
  if assessed = 0 or assessed < p_min_coverage then
    return jsonb_build_object('overall', null, 'coverage', assessed, 'classification', null);
  end if;
  ov := round(weighted * 100 / assessed, 1);
  select c->>'label' into cls from jsonb_array_elements(p_classes) c where ov >= (c->>'min')::numeric order by (c->>'min')::numeric desc limit 1;
  return jsonb_build_object('overall', ov, 'coverage', assessed, 'classification', cls);
end $$;

create or replace function public.create_assessment_case(p_athlete uuid, p_package uuid) returns public.assessment_cases
language plpgsql security definer set search_path = public as $$
declare a athletes; pk assessment_packages; t uuid; c assessment_cases;
begin
  if not (auth.uid() = p_athlete or public.is_guardian_of(p_athlete)) then raise exception 'Only the athlete or a verified guardian can request an assessment.'; end if;
  select * into a from athletes where id = p_athlete;
  if a.status <> 'active' then raise exception 'Guardian consent is required before this athlete can request an assessment.'; end if;
  select * into pk from assessment_packages where id = p_package and active;
  if pk.id is null then raise exception 'Package unavailable.'; end if;
  if pk.code = 'reassessment' and not exists (select 1 from assessment_cases x join assessment_packages xp on xp.id = x.package_id
      where x.athlete_id = p_athlete and x.status in ('report_published','completed') and not xp.self_assessment) then
    raise exception 'Reassessment requires a previous published NexFit report.'; end if;
  select id into t from questionnaire_templates where sport = a.primary_sport and active order by version desc limit 1;
  if t is null then raise exception 'Assessments for this sport are not yet available.'; end if;
  insert into assessment_cases (athlete_id, purchaser_id, package_id, sport, template_id, price_cents)
    values (p_athlete, auth.uid(), p_package, a.primary_sport, t, pk.price_cents) returning * into c;
  insert into questionnaire_responses (case_id, answers) values (c.id, jsonb_build_object('a_level', a.level, 'a_primary_pos', a.primary_position, 'a_secondary_pos', coalesce(nullif(a.secondary_position, ''), 'None')));
  return c;
end $$;

create or replace function public.submit_case_for_payment(p_case uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c assessment_cases; pk assessment_packages; ans jsonb; missing int; films int;
begin
  select * into c from assessment_cases where id = p_case;
  if c.id is null or not public.can_access_athlete(c.athlete_id) or c.status <> 'draft' then raise exception 'This case cannot be submitted.'; end if;
  select * into pk from assessment_packages where id = c.package_id;
  select answers into ans from questionnaire_responses where case_id = p_case;
  select count(*) into missing from questionnaire_questions q where q.template_id = c.template_id and q.required
    and (ans->q.key is null or ans->>q.key = '' or ans->q.key = '[]'::jsonb);
  if missing > 0 then raise exception '% required question(s) still unanswered.', missing; end if;
  select count(*) into films from film_submissions where case_id = p_case and authorized;
  if films < pk.film_games then raise exception 'This package needs % authorized full-game video(s).', pk.film_games; end if;
  perform set_case_status(p_case, 'awaiting_payment');
end $$;

-- SIMULATED checkout for pre-production. Disabled automatically when feature flag payments_simulated is off.
-- Production: replace with a Stripe Checkout session + verified webhook (see README).
create or replace function public.simulate_payment(p_case uuid) returns public.payments
language plpgsql security definer set search_path = public as $$
declare c assessment_cases; pk assessment_packages; p payments;
begin
  if not public.flag('payments_simulated') then raise exception 'Simulated checkout is disabled.'; end if;
  select * into c from assessment_cases where id = p_case for update;
  if c.id is null or not public.can_access_athlete(c.athlete_id) then raise exception 'Not authorized.'; end if;
  if c.status <> 'awaiting_payment' then raise exception 'This case is not awaiting payment.'; end if;
  select * into pk from assessment_packages where id = c.package_id;
  insert into payments (case_id, payer_id, amount_cents, status, provider, receipt_no)
    values (p_case, auth.uid(), c.price_cents, 'paid', 'simulated', 'RCPT-' || substr(c.case_number, 4) || '-' || to_char(now(), 'YYMMDDHH24MISS')) returning * into p;
  update assessment_cases set submitted_at = now() where id = p_case;
  perform set_case_status(p_case, 'submitted', 'Payment confirmed (simulated)');
  perform notify_athlete_side(p_case, 'Payment confirmed', 'Receipt ' || p.receipt_no || '.', '/app/nexfit/' || p_case);
  if pk.self_assessment then
    perform set_case_status(p_case, 'completed', 'Self-assessment results available');
    perform notify_athlete_side(p_case, 'Your Discovery results are ready', 'Sign in to view your self-assessment profile.', '/app/nexfit/' || p_case);
  else
    perform notify_athlete_side(p_case, 'Assessment submitted', 'Your case is queued for professional review.', '/app/nexfit/' || p_case);
    perform notify_admins('New paid assessment', 'Case ' || c.case_number || ' needs an analyst.', '/admin/cases/' || p_case);
  end if;
  return p;
end $$;

create or replace function public.cancel_case(p_case uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c assessment_cases;
begin
  select * into c from assessment_cases where id = p_case;
  if not (public.is_admin() or (public.can_access_athlete(c.athlete_id) and c.status in ('draft','awaiting_payment'))) then raise exception 'This case cannot be cancelled. Contact support.'; end if;
  perform set_case_status(p_case, 'cancelled'); perform audit('cancel_case', 'assessment_case', p_case::text);
end $$;

create or replace function public.assign_analyst(p_case uuid, p_analyst uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c assessment_cases; an analysts; team text; conflict text;
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  select * into c from assessment_cases where id = p_case;
  if c.status not in ('submitted','analyst_assigned') then raise exception 'Only submitted cases can be assigned.'; end if;
  select * into an from analysts where id = p_analyst;
  if an.id is null or not an.approved then raise exception 'Analyst is not approved.'; end if;
  if not (c.sport = any(an.sports)) then raise exception 'Analyst is not qualified for this sport.'; end if;
  select lower(current_team) into team from athletes where id = c.athlete_id;
  select program into conflict from analyst_conflicts where analyst_id = p_analyst and team <> ''
    and (team like '%' || lower(program) || '%' or lower(program) like '%' || team || '%') limit 1;
  if conflict is not null then raise exception 'Conflict of interest declared with %.', conflict; end if;
  update case_assignments set active = false where case_id = p_case;
  insert into case_assignments (case_id, analyst_id, assigned_by) values (p_case, p_analyst, auth.uid());
  update assessment_cases set analyst_id = p_analyst where id = p_case;
  perform set_case_status(p_case, 'analyst_assigned', 'Assigned to ' || an.display_name);
  perform notify(p_analyst, 'New case assigned', 'Case ' || c.case_number || ' has been assigned to you.', '/analyst/case/' || p_case);
  perform notify_athlete_side(p_case, 'Analyst assigned', 'A qualified analyst has been assigned to your assessment.', '/app/nexfit/' || p_case);
  perform audit('assign_analyst', 'assessment_case', p_case::text, an.display_name);
end $$;

create or replace function public.request_case_info(p_case uuid, p_message text) returns void
language plpgsql security definer set search_path = public as $$
declare c assessment_cases;
begin
  select * into c from assessment_cases where id = p_case;
  if not (public.is_admin() or c.analyst_id = auth.uid()) then raise exception 'Not authorized.'; end if;
  update assessment_cases set info_request = p_message, resume_status = status where id = p_case;
  perform set_case_status(p_case, 'awaiting_information', p_message);
  perform notify_athlete_side(p_case, 'More information requested', 'Your analyst needs additional information. Sign in to respond.', '/app/nexfit/' || p_case);
end $$;

create or replace function public.provide_case_info(p_case uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c assessment_cases;
begin
  select * into c from assessment_cases where id = p_case;
  if not public.can_access_athlete(c.athlete_id) or c.status <> 'awaiting_information' then raise exception 'Nothing to respond to.'; end if;
  update assessment_cases set info_request = '' where id = p_case;
  perform set_case_status(p_case, coalesce(c.resume_status, case when c.analyst_id is null then 'submitted' else 'under_review' end::case_status), 'Athlete provided requested information');
  if c.analyst_id is not null then perform notify(c.analyst_id, 'Information provided', 'Case ' || c.case_number || ' has new information.', '/analyst/case/' || p_case); end if;
end $$;

create or replace function public.admin_set_case_status(p_case uuid, p_status public.case_status, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  perform set_case_status(p_case, p_status, p_note); perform audit('set_status', 'assessment_case', p_case::text, p_status || ': ' || coalesce(p_note, ''));
end $$;

create or replace function public.start_review(p_case uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c assessment_cases;
begin
  select * into c from assessment_cases where id = p_case;
  if c.analyst_id is distinct from auth.uid() then raise exception 'Only the assigned analyst can start the review.'; end if;
  if c.status = 'analyst_assigned' then perform set_case_status(p_case, 'under_review'); end if;
end $$;

-- p_report: {weight_version_id, recommendations[], sections{}, film_eval{}, scores:[{key,score,not_assessed,confidence,notes,criteria_used}]}
create or replace function public.save_report_draft(p_case uuid, p_report jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare c assessment_cases; r assessment_reports; wv scoring_weight_versions; calc jsonb; s jsonb;
begin
  select * into c from assessment_cases where id = p_case;
  if c.analyst_id is distinct from auth.uid() then raise exception 'Only the assigned analyst can edit this report.'; end if;
  if c.status not in ('under_review','revision_required') then raise exception 'Report is locked while in quality review.'; end if;
  select * into wv from scoring_weight_versions where id = (p_report->>'weight_version_id')::uuid and sport = c.sport;
  if wv.id is null then raise exception 'Invalid scoring weight version.'; end if;
  calc := compute_nexfit_overall(wv.weights, coalesce(p_report->'scores', '[]'), wv.min_coverage, wv.classifications);
  insert into assessment_reports (case_id, analyst_id, weight_version_id, recommendations, sections, film_eval, overall, coverage, classification)
  values (p_case, auth.uid(), wv.id, array(select jsonb_array_elements_text(coalesce(p_report->'recommendations', '[]'))),
    coalesce(p_report->'sections', '{}'), coalesce(p_report->'film_eval', '{}'), (calc->>'overall')::numeric, (calc->>'coverage')::numeric, calc->>'classification')
  on conflict (case_id) do update set weight_version_id = excluded.weight_version_id, recommendations = excluded.recommendations, sections = excluded.sections,
    film_eval = excluded.film_eval, overall = excluded.overall, coverage = excluded.coverage, classification = excluded.classification
  returning * into r;
  for s in select * from jsonb_array_elements(coalesce(p_report->'scores', '[]')) loop
    insert into evaluation_scores (report_id, criterion_key, score, not_assessed, confidence, notes, criteria_used)
    values (r.id, s->>'key', case when coalesce((s->>'not_assessed')::boolean, false) then null else (s->>'score')::numeric end,
      coalesce((s->>'not_assessed')::boolean, false), nullif(s->>'confidence', ''), coalesce(s->>'notes', ''), coalesce(s->>'criteria_used', ''))
    on conflict (report_id, criterion_key) do update set score = excluded.score, not_assessed = excluded.not_assessed, confidence = excluded.confidence,
      notes = excluded.notes, criteria_used = excluded.criteria_used;
  end loop;
  return r.id;
end $$;

create or replace function public.submit_report(p_case uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c assessment_cases; r assessment_reports; wv scoring_weight_versions; k text; bad int := 0; calc jsonb;
begin
  select * into c from assessment_cases where id = p_case;
  select * into r from assessment_reports where case_id = p_case;
  if r.id is null or c.analyst_id is distinct from auth.uid() then raise exception 'Not authorized.'; end if;
  if c.status not in ('under_review','revision_required') then raise exception 'Report already submitted.'; end if;
  select * into wv from scoring_weight_versions where id = r.weight_version_id;
  for k in select jsonb_object_keys(wv.weights) loop
    if not exists (select 1 from evaluation_scores e where e.report_id = r.id and e.criterion_key = k and e.notes <> ''
        and (e.not_assessed or (e.score is not null and e.confidence is not null))) then bad := bad + 1; end if;
  end loop;
  if bad > 0 then raise exception '% categor(ies) need a score with confidence and notes, or must be marked not assessed with an explanation.', bad; end if;
  if cardinality(r.recommendations) = 0 then raise exception 'Choose at least one recommendation category.'; end if;
  if coalesce(r.sections->>'findings', '') = '' or coalesce(r.sections->>'next_steps', '') = '' or coalesce(r.sections->>'limitations', '') = '' then
    raise exception 'Complete the findings, next steps and limitations sections.'; end if;
  select compute_nexfit_overall(wv.weights, coalesce(jsonb_agg(jsonb_build_object('key', criterion_key, 'score', score, 'not_assessed', not_assessed)), '[]'), wv.min_coverage, wv.classifications)
    into calc from evaluation_scores where report_id = r.id;
  update assessment_reports set overall = (calc->>'overall')::numeric, coverage = (calc->>'coverage')::numeric, classification = calc->>'classification',
    status = 'submitted', version = version + 1, submitted_at = now() where id = r.id returning * into r;
  insert into report_versions (report_id, version, snapshot)
    values (r.id, r.version, to_jsonb(r) || jsonb_build_object('scores', (select coalesce(jsonb_agg(to_jsonb(e)), '[]') from evaluation_scores e where e.report_id = r.id)));
  perform set_case_status(p_case, 'draft_report_completed');
  perform set_case_status(p_case, 'quality_review', 'Submitted for quality review');
  perform notify_admins('Report awaiting approval', 'Case ' || c.case_number || ' draft report submitted.', '/admin/cases/' || p_case);
end $$;

create or replace function public.review_report(p_case uuid, p_decision text, p_notes text) returns void
language plpgsql security definer set search_path = public as $$
declare c assessment_cases; r assessment_reports;
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  select * into c from assessment_cases where id = p_case;
  select * into r from assessment_reports where case_id = p_case;
  if r.id is null or c.status <> 'quality_review' then raise exception 'No report is awaiting quality review.'; end if;
  insert into report_reviews (report_id, reviewer_id, decision, notes) values (r.id, auth.uid(), p_decision, coalesce(p_notes, ''));
  if p_decision = 'revise' then
    if coalesce(p_notes, '') = '' then raise exception 'Explain what needs revising.'; end if;
    update assessment_reports set status = 'revision_required' where id = r.id;
    perform set_case_status(p_case, 'revision_required', p_notes);
    perform notify(r.analyst_id, 'Revision required', 'Case ' || c.case_number || ' needs revisions.', '/analyst/case/' || p_case);
  elsif p_decision = 'approve' then
    update assessment_reports set status = 'published', published_at = now() where id = r.id;
    update assessment_cases set published_at = now() where id = p_case;
    perform set_case_status(p_case, 'report_published', coalesce(nullif(p_notes, ''), 'Approved'));
    perform notify_athlete_side(p_case, 'Your NexFit report is ready', 'Sign in to view your private report.', '/app/nexfit/' || p_case);
    perform notify(r.analyst_id, 'Report published', 'Case ' || c.case_number || ' was approved.', '/analyst/case/' || p_case);
  else raise exception 'Invalid decision.'; end if;
  perform audit(case when p_decision = 'approve' then 'publish_report' else 'request_revision' end, 'assessment_report', r.id::text, p_notes);
end $$;

create or replace function public.mark_report_viewed(p_case uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c assessment_cases;
begin
  select * into c from assessment_cases where id = p_case;
  if (auth.uid() = c.athlete_id or public.is_guardian_of(c.athlete_id)) and c.status = 'report_published' then perform set_case_status(p_case, 'completed', 'Report viewed'); end if;
end $$;

create or replace function public.share_report(p_case uuid, p_email text) returns void
language plpgsql security definer set search_path = public as $$
declare c assessment_cases; minor boolean;
begin
  select * into c from assessment_cases where id = p_case;
  if not (auth.uid() = c.athlete_id or public.is_guardian_of(c.athlete_id)) then raise exception 'Only the athlete or guardian can share a report.'; end if;
  select is_minor into minor from athletes where id = c.athlete_id;
  if minor and not public.is_guardian_of(c.athlete_id) then raise exception 'A guardian must authorize sharing for athletes under 18.'; end if;
  update assessment_reports set shared_with = array(select distinct unnest(shared_with || lower(trim(p_email)))) where case_id = p_case and status = 'published';
  perform audit('share_report', 'assessment_report', p_case::text, p_email);
end $$;

-- Guardian consent
create or replace function public.get_consent_public(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('consent', to_jsonb(g), 'athlete_first_name', a.first_name)
  from guardian_consents g join athletes a on a.id = g.athlete_id
  where g.id = p_id and (lower(g.guardian_email) = lower(auth.email()) or g.athlete_id = auth.uid() or public.is_admin()) $$;

create or replace function public.approve_guardian_consent(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare g guardian_consents; confirmed timestamptz;
begin
  if not public.has_role('guardian') then raise exception 'Sign in with a parent or guardian account to give consent.'; end if;
  select email_confirmed_at into confirmed from auth.users where id = auth.uid();
  if confirmed is null then raise exception 'Confirm your email address before giving consent.'; end if;
  select * into g from guardian_consents where id = p_id and status = 'pending';
  if g.id is null then raise exception 'This consent request is invalid or has already been used.'; end if;
  if lower(g.guardian_email) <> lower(auth.email()) then raise exception 'This request was sent to a different email address.'; end if;
  update guardian_consents set status = 'verified', guardian_id = auth.uid(), verified_at = now() where id = p_id;
  update athletes set status = 'active' where id = g.athlete_id;
  perform notify(g.athlete_id, 'Your account is active', 'Your guardian approved your NexStart account.', '/app');
  perform audit('guardian_consent_verified', 'guardian_consent', p_id::text, auth.email());
end $$;

create or replace function public.revoke_guardian_consent(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare g guardian_consents;
begin
  select * into g from guardian_consents where id = p_id;
  if not (g.guardian_id = auth.uid() or public.is_admin()) then raise exception 'Not authorized.'; end if;
  update guardian_consents set status = 'revoked' where id = p_id;
  update athletes set status = 'pending_consent' where id = g.athlete_id and is_minor
    and not exists (select 1 from guardian_consents x where x.athlete_id = g.athlete_id and x.status = 'verified');
  perform audit('guardian_consent_revoked', 'guardian_consent', p_id::text);
end $$;

create or replace function public.request_guardian_consent(p_athlete uuid, p_name text, p_email text, p_relationship text) returns uuid
language plpgsql security definer set search_path = public as $$
declare nid uuid;
begin
  if not (auth.uid() = p_athlete or public.is_admin()) then raise exception 'Not authorized.'; end if;
  insert into guardian_consents (athlete_id, guardian_name, guardian_email, relationship) values (p_athlete, p_name, lower(trim(p_email)), p_relationship) returning id into nid;
  perform notify(p.id, 'Guardian consent requested', 'An athlete has asked you to approve their NexStart account.', '/guardian') from profiles p where lower(p.email) = lower(trim(p_email));
  return nid;
end $$;

-- Analysts
create or replace function public.upsert_analyst(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare aid uuid := (p->>'id')::uuid; q text;
begin
  if not (aid = auth.uid() or public.is_admin()) then raise exception 'Not authorized.'; end if;
  insert into analysts (id, display_name, credentials, bio, sports, approved)
  values (aid, p->>'display_name', coalesce(p->>'credentials', ''), coalesce(p->>'bio', ''), array(select jsonb_array_elements_text(coalesce(p->'sports', '[]'))),
    case when public.is_admin() then coalesce((p->>'approved')::boolean, false) else false end)
  on conflict (id) do update set display_name = excluded.display_name, credentials = excluded.credentials, bio = excluded.bio, sports = excluded.sports,
    approved = case when public.is_admin() then excluded.approved else analysts.approved end;
  delete from analyst_qualifications where analyst_id = aid;
  for q in select jsonb_array_elements_text(coalesce(p->'qualifications', '[]')) loop insert into analyst_qualifications (analyst_id, title) values (aid, q); end loop;
  perform audit('save_analyst', 'analyst', aid::text, 'approved=' || coalesce(p->>'approved', 'false'));
end $$;

create or replace function public.declare_conflict(p_program text, p_description text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from analysts where id = auth.uid()) then raise exception 'Analyst profile not found.'; end if;
  insert into analyst_conflicts (analyst_id, program, description) values (auth.uid(), p_program, p_description);
  perform audit('declare_conflict', 'analyst', auth.uid()::text, p_program);
end $$;

-- Roles: only super admins can grant/revoke admin permissions
create or replace function public.set_user_roles(p_user uuid, p_roles public.app_role[]) returns void
language plpgsql security definer set search_path = public as $$
declare cur public.app_role[];
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  select coalesce(array_agg(role), '{}') into cur from user_roles where user_id = p_user;
  if (('admin' = any(p_roles) or 'super_admin' = any(p_roles) or 'admin' = any(cur) or 'super_admin' = any(cur)) and not public.has_role('super_admin')) then
    raise exception 'Only a super administrator can manage administrator permissions.'; end if;
  delete from user_roles where user_id = p_user and role <> all(p_roles);
  insert into user_roles (user_id, role, granted_by) select p_user, r, auth.uid() from unnest(p_roles) r on conflict do nothing;
  if 'analyst' = any(p_roles) then
    insert into analysts (id, display_name) select id, full_name from profiles where id = p_user on conflict do nothing;
  end if;
  if 'guardian' = any(p_roles) then insert into guardians (id) values (p_user) on conflict do nothing; end if;
  perform audit('set_roles', 'user_roles', p_user::text, array_to_string(p_roles, ','));
end $$;

-- Versioned configuration
create or replace function public.publish_weights(p_sport text, p_weights jsonb, p_classes jsonb, p_min_coverage numeric) returns uuid
language plpgsql security definer set search_path = public as $$
declare total numeric; nid uuid;
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  select sum(value::numeric) into total from jsonb_each_text(p_weights);
  if total <> 100 then raise exception 'Weights total % percent. They must equal exactly 100 percent.', total; end if;
  update scoring_weight_versions set active = false where sport = p_sport;
  insert into scoring_weight_versions (sport, version, weights, classifications, min_coverage, active, created_by)
  values (p_sport, coalesce((select max(version) from scoring_weight_versions where sport = p_sport), 0) + 1, p_weights, p_classes, p_min_coverage, true, auth.uid())
  returning id into nid;
  perform audit('publish_weights', 'scoring_weight_version', nid::text, p_sport);
  return nid;
end $$;

create or replace function public.publish_questionnaire(p_sport text, p_name text, p_sections jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare nid uuid; s jsonb; q jsonb; si int := 0; qi int;
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  update questionnaire_templates set active = false where sport = p_sport;
  insert into questionnaire_templates (sport, name, version, active, created_by)
  values (p_sport, p_name, coalesce((select max(version) from questionnaire_templates where sport = p_sport), 0) + 1, true, auth.uid()) returning id into nid;
  for s in select * from jsonb_array_elements(p_sections) loop
    si := si + 1; qi := 0;
    for q in select * from jsonb_array_elements(s->'questions') loop
      qi := qi + 1;
      insert into questionnaire_questions (template_id, section_key, section_title, section_description, section_sort, key, label, type, options, allow_not_sure, required, help, sort)
      values (nid, s->>'key', s->>'title', coalesce(s->>'description', ''), si, q->>'key', q->>'label', q->>'type', coalesce(q->'options', '[]'),
        coalesce((q->>'allowNotSure')::boolean, false), coalesce((q->>'required')::boolean, false), coalesce(q->>'help', ''), qi);
    end loop;
  end loop;
  perform audit('publish_questionnaire', 'questionnaire_template', nid::text, p_sport);
  return nid;
end $$;

create or replace function public.refund_payment(p_payment uuid, p_amount int, p_reason text default '') returns void
language plpgsql security definer set search_path = public as $$
declare p payments;
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  select * into p from payments where id = p_payment for update;
  if p.id is null or p_amount <= 0 or p_amount > p.amount_cents - p.refunded_cents then raise exception 'Invalid refund amount.'; end if;
  -- Production: call the processor refund API from a server function and record its result here.
  insert into refunds (payment_id, amount_cents, reason, issued_by) values (p_payment, p_amount, p_reason, auth.uid());
  update payments set refunded_cents = refunded_cents + p_amount,
    status = case when refunded_cents + p_amount >= amount_cents then 'refunded' else 'partially_refunded' end where id = p_payment returning * into p;
  if p.status = 'refunded' then perform set_case_status(p.case_id, 'refunded', 'Full refund issued'); end if;
  perform notify_athlete_side(p.case_id, 'Refund processed', 'A refund was issued for your assessment.', '/app/account');
  perform audit('refund', 'payment', p_payment::text, p_amount::text);
end $$;

create or replace function public.admin_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  return jsonb_build_object(
    'athletes', (select count(*) from athletes),
    'active', (select count(*) from athletes where status = 'active'),
    'pendingConsents', (select count(*) from guardian_consents where status = 'pending'),
    'requests', (select count(*) from assessment_cases),
    'paid', (select count(distinct case_id) from payments where status <> 'failed'),
    'unassigned', (select count(*) from assessment_cases c join assessment_packages p on p.id = c.package_id where c.status = 'submitted' and not p.self_assessment),
    'inProgress', (select count(*) from assessment_cases where status in ('analyst_assigned','under_review','revision_required','awaiting_information')),
    'awaitingApproval', (select count(*) from assessment_cases where status = 'quality_review'),
    'completed', (select count(*) from assessment_cases where status in ('completed','report_published')),
    'revenueCents', (select coalesce(sum(amount_cents), 0) from payments where status <> 'failed'),
    'refundCents', (select coalesce(sum(refunded_cents), 0) from payments),
    'avgCompletionDays', (select round(avg(extract(epoch from published_at - submitted_at) / 86400)::numeric, 1) from assessment_cases where published_at is not null and submitted_at is not null),
    'analystWorkload', (select coalesce(jsonb_agg(jsonb_build_object('analyst', a.display_name,
        'open', (select count(*) from assessment_cases c where c.analyst_id = a.id and c.status not in ('completed','report_published','cancelled','refunded')),
        'done', (select count(*) from assessment_cases c where c.analyst_id = a.id and c.status in ('completed','report_published')))), '[]') from analysts a));
end $$;

create or replace function public.export_my_data() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'profile', (select to_jsonb(p) from profiles p where id = auth.uid()),
    'athlete', (select to_jsonb(a) from athletes a where id = auth.uid()),
    'team_history', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from athlete_team_history t where athlete_id = auth.uid()),
    'cases', (select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('answers', r.answers)), '[]') from assessment_cases c left join questionnaire_responses r on r.case_id = c.id where c.athlete_id = auth.uid()),
    'films', (select coalesce(jsonb_agg(to_jsonb(f)), '[]') from film_submissions f where athlete_id = auth.uid()),
    'reports', (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from assessment_reports r join assessment_cases c on c.id = r.case_id where c.athlete_id = auth.uid() and r.status = 'published'),
    'goals', (select coalesce(jsonb_agg(to_jsonb(g)), '[]') from development_goals g where athlete_id = auth.uid()),
    'payments', (select coalesce(jsonb_agg(to_jsonb(p)), '[]') from payments p where payer_id = auth.uid()),
    'exported_at', now()) $$;

-- Lock down: functions callable by signed-in users only; internal helpers not callable at all
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function public.set_case_status(uuid, public.case_status, text) from authenticated;
revoke execute on function public.notify(uuid, text, text, text) from authenticated;
revoke execute on function public.notify_athlete_side(uuid, text, text, text) from authenticated;
revoke execute on function public.notify_admins(text, text, text) from authenticated;
revoke execute on function public.audit(text, text, text, text) from authenticated;
revoke execute on function public.handle_new_user() from authenticated;
-- RLS helpers must remain callable by anon for public-table policies
grant execute on function public.is_admin(), public.has_role(public.app_role), public.flag(text), public.is_guardian_of(uuid), public.can_access_athlete(uuid), public.can_access_case(uuid), public.is_assigned_analyst(uuid) to anon;
