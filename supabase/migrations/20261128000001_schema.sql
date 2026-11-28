-- NexStart Phase 1 schema
-- Tables, relationships, indexes and timestamps. RLS and functions are in the next migrations.


create type public.app_role as enum ('athlete', 'guardian', 'analyst', 'admin', 'super_admin');
create type public.case_status as enum (
  'draft','awaiting_payment','awaiting_information','submitted','analyst_assigned','under_review',
  'draft_report_completed','quality_review','revision_required','report_published','completed','cancelled','refunded');

create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;

-- Identity -----------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.user_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.app_role not null,
  granted_by uuid references public.profiles(id),
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);

-- Sports -------------------------------------------------------------------
create table public.sports (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null,
  active boolean not null default false,
  levels jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create table public.positions (
  id uuid primary key default gen_random_uuid(),
  sport_key text not null references public.sports(key) on update cascade on delete cascade,
  name text not null,
  sort int not null default 0,
  unique (sport_key, name)
);

-- Athletes & guardians -----------------------------------------------------
create table public.athletes (
  id uuid primary key references public.profiles(id) on delete cascade,
  nexid text not null unique,
  first_name text not null,
  last_name text not null default '',
  dob date not null,
  country text not null default '',
  region text not null default '',
  primary_sport text not null references public.sports(key) on update cascade,
  level text not null default '',
  primary_position text not null default '',
  secondary_position text not null default '',
  grad_year int,
  current_team text not null default '',
  goals text not null default '',
  bio text not null default '',
  height text not null default '',
  weight text not null default '',
  playing_style text not null default '',
  photo_url text not null default '',
  cover_url text not null default '',
  status text not null default 'pending_consent' check (status in ('active','pending_consent')),
  is_minor boolean not null default false,
  visibility jsonb not null default '{}',
  achievements jsonb not null default '[]', -- [{id,title,year,verified}]
  stats jsonb not null default '[]',        -- [{id,label,value,verified}]
  highlights jsonb not null default '[]',   -- [{id,title,url}]
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.athlete_sports (
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  sport_key text not null references public.sports(key) on update cascade,
  is_primary boolean not null default false,
  primary key (athlete_id, sport_key)
);
create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sport_key text references public.sports(key) on update cascade,
  level text not null default '',
  created_at timestamptz not null default now()
);
create table public.athlete_team_history (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  team_id uuid references public.teams(id),
  team_name text not null,
  season text not null default '',
  level text not null default '',
  verified boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.athlete_team_history (athlete_id);

create table public.guardians (
  id uuid primary key references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table public.guardian_consents (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  guardian_id uuid references public.guardians(id) on delete set null,
  guardian_name text not null,
  guardian_email text not null,
  relationship text not null default 'Parent',
  status text not null default 'pending' check (status in ('pending','verified','revoked')),
  requested_at timestamptz not null default now(),
  verified_at timestamptz
);
create index on public.guardian_consents (athlete_id);
create index on public.guardian_consents (lower(guardian_email));

-- Content library & configuration -----------------------------------------
create table public.system_library (
  id uuid primary key default gen_random_uuid(),
  sport text not null references public.sports(key) on update cascade,
  kind text not null check (kind in ('offense','defense')),
  name text not null,
  description text not null default '',
  responsibilities text not null default '',
  attributes text not null default '',
  skills text not null default '',
  advantages text not null default '',
  challenges text not null default '',
  tags text[] not null default '{}',
  updated_at timestamptz not null default now()
);
create table public.assessment_packages (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  price_cents int not null check (price_cents >= 0),
  description text not null default '',
  features jsonb not null default '[]',
  film_games int not null default 0 check (film_games between 0 and 4),
  analyst_reviewed boolean not null default true,
  self_assessment boolean not null default false,
  consultation boolean not null default false,
  active boolean not null default true,
  sort int not null default 0,
  updated_at timestamptz not null default now()
);
create table public.questionnaire_templates (
  id uuid primary key default gen_random_uuid(),
  sport text not null references public.sports(key) on update cascade,
  name text not null,
  version int not null,
  active boolean not null default false,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (sport, version)
);
create table public.questionnaire_questions (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.questionnaire_templates(id) on delete cascade,
  section_key text not null,
  section_title text not null,
  section_description text not null default '',
  section_sort int not null,
  key text not null,
  label text not null,
  type text not null check (type in ('text','textarea','select','multiselect','number')),
  options jsonb not null default '[]',
  allow_not_sure boolean not null default false,
  required boolean not null default false,
  help text not null default '',
  sort int not null,
  unique (template_id, key)
);
create table public.evaluation_criteria (
  id uuid primary key default gen_random_uuid(),
  sport text not null references public.sports(key) on update cascade,
  key text not null,
  label text not null,
  description text not null default '',
  guidance text not null default '',
  sort int not null default 0,
  unique (sport, key)
);
create table public.scoring_weight_versions (
  id uuid primary key default gen_random_uuid(),
  sport text not null references public.sports(key) on update cascade,
  version int not null,
  weights jsonb not null,
  classifications jsonb not null,
  min_coverage numeric not null default 70 check (min_coverage between 0 and 100),
  active boolean not null default false,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (sport, version)
);
create table public.feature_flags (
  key text primary key,
  enabled boolean not null default false,
  description text not null default '',
  updated_at timestamptz not null default now()
);

-- Analysts -----------------------------------------------------------------
create table public.analysts (
  id uuid primary key references public.profiles(id) on delete cascade,
  display_name text not null,
  credentials text not null default '',
  bio text not null default '',
  sports text[] not null default '{}',
  approved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.analyst_qualifications (
  id uuid primary key default gen_random_uuid(),
  analyst_id uuid not null references public.analysts(id) on delete cascade,
  title text not null,
  created_at timestamptz not null default now()
);
create table public.analyst_conflicts (
  id uuid primary key default gen_random_uuid(),
  analyst_id uuid not null references public.analysts(id) on delete cascade,
  program text not null,
  description text not null default '',
  declared_at timestamptz not null default now()
);

-- Assessment cases ---------------------------------------------------------
create sequence public.nexfit_case_seq start 1001;
create table public.assessment_cases (
  id uuid primary key default gen_random_uuid(),
  case_number text not null unique default ('NF-' || nextval('public.nexfit_case_seq')),
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  purchaser_id uuid not null references public.profiles(id),
  package_id uuid not null references public.assessment_packages(id),
  sport text not null references public.sports(key) on update cascade,
  status public.case_status not null default 'draft',
  resume_status public.case_status,
  template_id uuid not null references public.questionnaire_templates(id),
  analyst_id uuid references public.analysts(id),
  info_request text not null default '',
  price_cents int not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  submitted_at timestamptz,
  published_at timestamptz
);
create index on public.assessment_cases (athlete_id);
create index on public.assessment_cases (analyst_id);
create index on public.assessment_cases (status);

create table public.case_status_history (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  case_id uuid not null references public.assessment_cases(id) on delete cascade,
  from_status public.case_status,
  to_status public.case_status not null,
  actor_id uuid references public.profiles(id),
  note text not null default '',
  at timestamptz not null default now()
);
create index on public.case_status_history (case_id, at);

create table public.questionnaire_responses (
  case_id uuid primary key references public.assessment_cases(id) on delete cascade,
  answers jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

create table public.film_submissions (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.assessment_cases(id) on delete cascade,
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  game_date date,
  opponent text not null default '',
  jersey text not null default '',
  position text not null default '',
  minutes text not null default '',
  timestamps text not null default '',
  concerns text not null default '',
  source text not null check (source in ('upload','link')),
  url text not null default '',
  file_name text not null default '',
  storage_path text not null default '',
  authorized boolean not null check (authorized),
  created_at timestamptz not null default now()
);
create index on public.film_submissions (case_id);

create table public.case_assignments (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.assessment_cases(id) on delete cascade,
  analyst_id uuid not null references public.analysts(id),
  assigned_by uuid references public.profiles(id),
  assigned_at timestamptz not null default now(),
  active boolean not null default true
);
create index on public.case_assignments (analyst_id) where active;

-- Reports & scoring --------------------------------------------------------
create table public.assessment_reports (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null unique references public.assessment_cases(id) on delete cascade,
  analyst_id uuid not null references public.analysts(id),
  version int not null default 0,
  status text not null default 'draft' check (status in ('draft','submitted','revision_required','published')),
  weight_version_id uuid not null references public.scoring_weight_versions(id),
  overall numeric,
  coverage numeric not null default 0,
  classification text,
  recommendations text[] not null default '{}' check (recommendations <@ array['STAY','ADJUST','DEVELOP','REALIGN','EXPLORE']),
  sections jsonb not null default '{}',
  film_eval jsonb not null default '{}',
  shared_with text[] not null default '{}',
  submitted_at timestamptz,
  published_at timestamptz,
  updated_at timestamptz not null default now()
);
create table public.evaluation_scores (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.assessment_reports(id) on delete cascade,
  criterion_key text not null,
  score numeric check (score between 0 and 100),
  not_assessed boolean not null default false,
  confidence text check (confidence in ('low','medium','high')),
  notes text not null default '',
  criteria_used text not null default '',
  unique (report_id, criterion_key),
  check (not (not_assessed and score is not null))
);
create table public.evaluation_evidence (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.assessment_cases(id) on delete cascade,
  film_id uuid references public.film_submissions(id) on delete set null,
  category_key text not null default '',
  timestamp text not null default '',
  kind text not null check (kind in ('observation','interpretation')),
  text text not null,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index on public.evaluation_evidence (case_id);
create table public.report_reviews (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.assessment_reports(id) on delete cascade,
  reviewer_id uuid references public.profiles(id),
  decision text not null check (decision in ('approve','revise')),
  notes text not null default '',
  at timestamptz not null default now()
);
create table public.report_versions (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.assessment_reports(id) on delete cascade,
  version int not null,
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  unique (report_id, version)
);

-- Development --------------------------------------------------------------
create table public.development_goals (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  title text not null,
  skill text not null default '',
  priority text not null default 'medium' check (priority in ('high','medium','low')),
  target_date date,
  activities text not null default '',
  status text not null default 'not_started' check (status in ('not_started','in_progress','completed')),
  source text not null default 'self' check (source in ('self','analyst')),
  case_id uuid references public.assessment_cases(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.development_goals (athlete_id);
create table public.progress_updates (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.development_goals(id) on delete cascade,
  note text not null,
  author_id uuid references public.profiles(id),
  at timestamptz not null default now()
);

-- Payments -----------------------------------------------------------------
-- Card numbers are never stored. provider_ref holds the processor's session/payment id.
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.assessment_cases(id),
  payer_id uuid not null references public.profiles(id),
  amount_cents int not null check (amount_cents >= 0),
  refunded_cents int not null default 0,
  status text not null check (status in ('pending','paid','refunded','partially_refunded','failed')),
  provider text not null check (provider in ('simulated','stripe')),
  provider_ref text,
  receipt_no text not null unique,
  at timestamptz not null default now()
);
create index on public.payments (case_id);
create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id),
  amount_cents int not null check (amount_cents > 0),
  reason text not null default '',
  issued_by uuid references public.profiles(id),
  at timestamptz not null default now()
);

-- Notifications, privacy, audit -------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null default '', -- never contains assessment findings
  link text not null default '',
  read boolean not null default false,
  email_status text not null default 'queued' check (email_status in ('queued','sent','skipped','failed')),
  at timestamptz not null default now()
);
create index on public.notifications (user_id, at desc);
create table public.privacy_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  marketing_email boolean not null default false,
  data_retention_days int,
  updated_at timestamptz not null default now()
);
create table public.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('export','deletion')),
  status text not null default 'open' check (status in ('open','completed')),
  at timestamptz not null default now()
);
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text not null default '',
  detail text not null default '',
  at timestamptz not null default now()
);
create index on public.audit_logs (at desc);

-- updated_at triggers
create trigger t_profiles_u before update on public.profiles for each row execute function public.touch_updated_at();
create trigger t_athletes_u before update on public.athletes for each row execute function public.touch_updated_at();
create trigger t_cases_u before update on public.assessment_cases for each row execute function public.touch_updated_at();
create trigger t_reports_u before update on public.assessment_reports for each row execute function public.touch_updated_at();
create trigger t_analysts_u before update on public.analysts for each row execute function public.touch_updated_at();
create trigger t_packages_u before update on public.assessment_packages for each row execute function public.touch_updated_at();
create trigger t_library_u before update on public.system_library for each row execute function public.touch_updated_at();
create trigger t_responses_u before update on public.questionnaire_responses for each row execute function public.touch_updated_at();

-- Private storage for game film (time-limited signed URLs only)
insert into storage.buckets (id, name, public) values ('films', 'films', false) -- upload size follows the project's storage limit
on conflict (id) do nothing;
