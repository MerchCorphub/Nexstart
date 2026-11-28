// Core domain types shared by the demo data store and the Supabase adapter.

export type Role = 'athlete' | 'guardian' | 'analyst' | 'admin' | 'super_admin';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  roles: Role[];
  created_at: string;
}

export type Verif = { verified: boolean };
export interface Achievement extends Verif { id: string; title: string; year: string }
export interface TeamHistory extends Verif { id: string; team: string; season: string; level: string }
export interface StatLine extends Verif { id: string; label: string; value: string }
export interface Highlight { id: string; title: string; url: string }

export type Visibility = 'private' | 'members';
export const VISIBILITY_FIELDS = ['bio', 'measurements', 'team_history', 'achievements', 'stats', 'highlights', 'goals'] as const;
export type VisibilityField = (typeof VISIBILITY_FIELDS)[number];

export interface Athlete {
  id: string; // = profile id
  nexid: string;
  first_name: string;
  last_name: string;
  dob: string; // ISO date, never shown publicly for minors
  country: string;
  region: string;
  primary_sport: string;
  secondary_sports: string[];
  level: string;
  primary_position: string;
  secondary_position: string;
  grad_year: number | null;
  current_team: string;
  goals: string;
  bio: string;
  height: string;
  weight: string;
  playing_style: string;
  photo_url: string;
  cover_url: string;
  status: 'active' | 'pending_consent';
  is_minor: boolean;
  visibility: Record<VisibilityField, Visibility>;
  achievements: Achievement[];
  team_history: TeamHistory[];
  stats: StatLine[];
  highlights: Highlight[];
  created_at: string;
}

export interface GuardianConsent {
  id: string;
  athlete_id: string;
  guardian_id: string | null;
  guardian_name: string;
  guardian_email: string;
  relationship: string;
  status: 'pending' | 'verified' | 'revoked';
  token: string;
  requested_at: string;
  verified_at: string | null;
}

export interface Package {
  id: string;
  code: 'discovery' | 'program_match' | 'advanced' | 'reassessment' | string;
  name: string;
  price_cents: number;
  description: string;
  features: string[];
  film_games: number; // 0, 1, 2
  analyst_reviewed: boolean;
  self_assessment: boolean;
  consultation: boolean;
  active: boolean;
  sort: number;
}

export const CASE_STATUSES = [
  'draft', 'awaiting_payment', 'awaiting_information', 'submitted', 'analyst_assigned', 'under_review',
  'draft_report_completed', 'quality_review', 'revision_required', 'report_published', 'completed', 'cancelled', 'refunded',
] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export interface AssessmentCase {
  id: string;
  case_number: string;
  athlete_id: string;
  purchaser_id: string;
  package_id: string;
  sport: string;
  status: CaseStatus;
  template_id: string;
  responses: Record<string, Answer>;
  analyst_id: string | null;
  info_request: string;
  created_at: string;
  updated_at: string;
  submitted_at: string | null;
  published_at: string | null;
}
export type Answer = string | string[];

export interface StatusEvent {
  id: string;
  case_id: string;
  from_status: CaseStatus | null;
  to_status: CaseStatus;
  actor_id: string | null;
  note: string;
  at: string;
}

export interface FilmSubmission {
  id: string;
  case_id: string;
  athlete_id: string;
  game_date: string;
  opponent: string;
  jersey: string;
  position: string;
  minutes: string;
  timestamps: string;
  concerns: string;
  source: 'upload' | 'link';
  url: string;
  file_name: string;
  storage_path: string;
  authorized: boolean;
  created_at: string;
}

export type QuestionType = 'text' | 'textarea' | 'select' | 'multiselect' | 'number';
export interface Question {
  key: string;
  label: string;
  type: QuestionType;
  options?: string[];
  allowNotSure?: boolean;
  required?: boolean;
  help?: string;
}
export interface QSection { key: string; title: string; description?: string; questions: Question[] }
export interface QuestionnaireTemplate { id: string; sport: string; name: string; version: number; active: boolean; sections: QSection[] }

export interface Criterion { key: string; label: string; description: string; guidance: string; sport: string; sort: number }
export interface Classification { min: number; label: string }
export interface WeightVersion {
  id: string;
  sport: string;
  version: number;
  weights: Record<string, number>; // percentages, must total 100
  classifications: Classification[];
  min_coverage: number; // % of total weight that must be assessed to publish an overall score
  active: boolean;
  created_at: string;
}

export type Confidence = 'low' | 'medium' | 'high';
export interface CategoryScore {
  key: string;
  score: number | null;
  not_assessed: boolean;
  confidence: Confidence | null;
  notes: string;
  criteria_used: string;
}

export interface Evidence {
  id: string;
  case_id: string;
  film_id: string | null;
  category_key: string;
  timestamp: string;
  kind: 'observation' | 'interpretation';
  text: string;
  created_at: string;
}

export const RECOMMENDATIONS = {
  STAY: 'Continue with the current program.',
  ADJUST: 'Change the approach to current responsibilities.',
  DEVELOP: 'Improve specific skills needed within the current program.',
  REALIGN: 'Clarify role and expectations through constructive communication.',
  EXPLORE: 'Consider evaluating alternative playing environments.',
} as const;
export type RecCategory = keyof typeof RECOMMENDATIONS;

export const FILM_AREAS = [
  'Offensive execution', 'Defensive execution', 'Decision-making', 'Shot selection', 'Ball movement', 'Off-ball movement',
  'Transition performance', 'Positional responsibilities', 'Role execution',
] as const;

export const REPORT_TEXT_SECTIONS = [
  ['purpose', 'Assessment purpose'],
  ['observed_program', 'Observed program identity'],
  ['strengths', 'Player strengths'],
  ['skill_needs', 'Skill development needs'],
  ['role_analysis', 'Assigned role analysis'],
  ['environments', 'Recommended playing environments'],
  ['findings', 'Analyst findings'],
  ['next_steps', 'Recommended next steps'],
  ['action_plan', 'Development action plan'],
  ['limitations', 'Assessment limitations'],
] as const;
export type ReportSectionKey = (typeof REPORT_TEXT_SECTIONS)[number][0];

export interface Report {
  id: string;
  case_id: string;
  analyst_id: string;
  version: number;
  status: 'draft' | 'submitted' | 'revision_required' | 'published';
  weight_version_id: string;
  scores: CategoryScore[];
  overall: number | null;
  coverage: number;
  classification: string | null;
  recommendations: RecCategory[];
  sections: Partial<Record<ReportSectionKey, string>>;
  film_eval: Record<string, { observation: string; interpretation: string }>;
  reviewer_notes: string;
  shared_with: string[];
  submitted_at: string | null;
  published_at: string | null;
  updated_at: string;
}

export interface ReportVersion { id: string; report_id: string; version: number; snapshot: Report; created_at: string }

export interface Goal {
  id: string;
  athlete_id: string;
  title: string;
  skill: string;
  priority: 'high' | 'medium' | 'low';
  target_date: string;
  activities: string;
  status: 'not_started' | 'in_progress' | 'completed';
  source: 'self' | 'analyst';
  case_id: string | null;
  created_at: string;
}
export interface ProgressUpdate { id: string; goal_id: string; note: string; at: string }

export interface AppNotification { id: string; user_id: string; title: string; body: string; link: string; read: boolean; at: string }

export interface Payment {
  id: string;
  case_id: string;
  payer_id: string;
  amount_cents: number;
  refunded_cents: number;
  status: 'paid' | 'refunded' | 'partially_refunded';
  provider: 'simulated' | 'stripe';
  receipt_no: string;
  at: string;
}

export interface SystemEntry {
  id: string;
  sport: string;
  kind: 'offense' | 'defense';
  name: string;
  description: string;
  responsibilities: string;
  attributes: string;
  skills: string;
  advantages: string;
  challenges: string;
  tags: string[]; // used only for educational suggestions in the Discovery self-assessment
}

export interface Analyst {
  id: string;
  display_name: string;
  credentials: string;
  bio: string;
  sports: string[];
  qualifications: string[];
  approved: boolean;
  conflicts: { id: string; program: string; description: string; at: string }[];
}

export interface Sport { id: string; key: string; name: string; active: boolean; positions: string[]; levels: string[] }

export type FeatureFlags = {
  nexconnect: boolean;
  nexcareer: boolean;
  payments_simulated: boolean;
  multi_sport_assessments: boolean;
};

export interface AuditLog { id: string; actor_id: string | null; action: string; entity: string; entity_id: string; detail: string; at: string }

export interface PrivacyRequest { id: string; user_id: string; kind: 'export' | 'deletion'; status: 'open' | 'completed'; at: string }
