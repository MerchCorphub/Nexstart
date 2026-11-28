// DEMO MODE — a complete, browser-only implementation of the API using fictional data in localStorage.
// It enforces the same authorization rules as the Supabase Row Level Security policies so the
// acceptance criteria can be demonstrated without a backend. Never use demo mode for real athletes.
import type { Api, AdminStats, RegisterAthleteInput } from './contract';
import { ApiError } from './contract';
import type {
  Analyst, AppNotification, AssessmentCase, Athlete, AuditLog, CaseStatus, Criterion, Evidence, FeatureFlags, FilmSubmission, Goal,
  GuardianConsent, Package, Payment, PrivacyRequest, Profile, ProgressUpdate, QuestionnaireTemplate, Report, ReportVersion, Role,
  Sport, StatusEvent, SystemEntry, WeightVersion, VisibilityField,
} from '../types';
import { VISIBILITY_FIELDS } from '../types';
import { BASKETBALL_CRITERIA, BASKETBALL_LIBRARY, BASKETBALL_QUESTIONNAIRE, BASKETBALL_WEIGHTS, DEFAULT_CLASSIFICATIONS, PACKAGES, SPORTS } from '@/data/content';
import { ADULT_AGE, EDITABLE_BY_ATHLETE, MIN_AGE, ageOn, readinessProblems } from '../workflow';
import { computeOverall, scoringProblems, validateWeights } from '../scoring';

const KEY = 'nexstart_demo_db_v1';
const SESSION = 'nexstart_demo_session';
export const DEMO_PASSWORD = 'demo1234';

interface DB {
  users: (Profile & { password: string })[];
  athletes: Athlete[]; consents: GuardianConsent[]; sports: Sport[]; packages: Package[]; templates: QuestionnaireTemplate[];
  criteria: Criterion[]; weights: WeightVersion[]; library: SystemEntry[]; flags: FeatureFlags; cases: AssessmentCase[];
  history: StatusEvent[]; films: FilmSubmission[]; analysts: Analyst[]; reports: Report[]; reportVersions: ReportVersion[];
  evidence: Evidence[]; goals: Goal[]; progress: ProgressUpdate[]; notifications: AppNotification[]; payments: Payment[];
  audit: AuditLog[]; privacy: PrivacyRequest[]; seq: number;
}

const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const daysAgo = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
const defaultVis = (minor: boolean) => Object.fromEntries(VISIBILITY_FIELDS.map((f) => [f, minor ? 'private' : 'members'])) as Record<VisibilityField, 'private' | 'members'>;
const nexid = () => 'NX-' + Math.random().toString(36).slice(2, 6).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();

function seed(): DB {
  const t = now();
  const mk = (email: string, full_name: string, roles: Role[], ago = 60): Profile & { password: string } => ({ id: uid(), email, full_name, roles, created_at: daysAgo(ago), password: DEMO_PASSWORD });
  const jordan = mk('jordan@demo.nexstart.app', 'Jordan Hayes', ['athlete'], 90);
  const tyler = mk('tyler@demo.nexstart.app', 'Tyler Okafor', ['athlete'], 40);
  const maya = mk('maya@demo.nexstart.app', 'Maya Rivers', ['athlete'], 3);
  const dana = mk('parent@demo.nexstart.app', 'Dana Rivers', ['guardian'], 3);
  const ellis = mk('analyst@demo.nexstart.app', 'Coach Avery Ellis', ['analyst'], 200);
  const kim = mk('analyst2@demo.nexstart.app', 'Sam Kim', ['analyst'], 150);
  const admin = mk('admin@demo.nexstart.app', 'Riley Admin', ['admin'], 300);
  const sup = mk('super@demo.nexstart.app', 'Morgan Super', ['super_admin', 'admin'], 300);

  const sports: Sport[] = SPORTS.map((s) => ({ ...s, id: uid() }));
  const packages: Package[] = PACKAGES.map((p) => ({ ...p, id: uid() }));
  const pkg = (code: string) => packages.find((p) => p.code === code)!;
  const template: QuestionnaireTemplate = { id: uid(), sport: 'basketball', name: 'NexFit Basketball Questionnaire', version: 1, active: true, sections: BASKETBALL_QUESTIONNAIRE };
  const wv: WeightVersion = { id: uid(), sport: 'basketball', version: 1, weights: BASKETBALL_WEIGHTS, classifications: DEFAULT_CLASSIFICATIONS, min_coverage: 70, active: true, created_at: daysAgo(300) };

  const baseAthlete = (p: Profile, x: Partial<Athlete>): Athlete => ({
    id: p.id, nexid: nexid(), first_name: p.full_name.split(' ')[0], last_name: p.full_name.split(' ').slice(1).join(' '), dob: '2006-01-01',
    country: 'United States', region: 'Southeast', primary_sport: 'basketball', secondary_sports: [], level: 'NJCAA', primary_position: 'Point Guard',
    secondary_position: 'Shooting Guard', grad_year: null, current_team: '', goals: '', bio: '', height: '', weight: '', playing_style: '', photo_url: '', cover_url: '',
    status: 'active', is_minor: false, visibility: defaultVis(false), achievements: [], team_history: [], stats: [], highlights: [], created_at: p.created_at, ...x,
  });
  const aJordan = baseAthlete(jordan, {
    dob: '2006-04-12', level: 'NJCAA', current_team: 'Lakeside Community College (fictional)', grad_year: 2027, height: "6'1\"", weight: '180 lb',
    playing_style: 'Downhill playmaking guard', goals: 'Earn a starting role and transfer to a four-year program.',
    bio: 'Fictional demo athlete. Two-year varsity captain, now a sophomore guard focused on running a team.',
    team_history: [{ id: uid(), team: 'Eastbrook High School (fictional)', season: '2021–2024', level: 'High School — Varsity', verified: true }, { id: uid(), team: 'Lakeside Community College (fictional)', season: '2024–present', level: 'NJCAA', verified: false }],
    achievements: [{ id: uid(), title: 'All-Region Second Team', year: '2024', verified: true }, { id: uid(), title: 'Team captain', year: '2023', verified: false }],
    stats: [{ id: uid(), label: 'Points per game', value: '9.4', verified: false }, { id: uid(), label: 'Assists per game', value: '4.8', verified: false }],
    highlights: [{ id: uid(), title: 'Season highlights (demo link)', url: 'https://example.com/highlights' }],
  });
  const aTyler = baseAthlete(tyler, { dob: '2005-09-30', level: 'NCAA Division II', primary_position: 'Small Forward', secondary_position: 'Power Forward', current_team: 'Northfield University (fictional)', playing_style: 'Three-and-D wing', goals: 'Become a reliable rotation wing.' });
  const aMaya = baseAthlete(maya, { dob: '2010-02-18', level: 'High School — Varsity', primary_position: 'Shooting Guard', secondary_position: 'Small Forward', grad_year: 2028, current_team: 'Ridgeview High School (fictional)', status: 'pending_consent', is_minor: true, visibility: defaultVis(true) });

  const consent: GuardianConsent = { id: uid(), athlete_id: maya.id, guardian_id: null, guardian_name: 'Dana Rivers', guardian_email: dana.email, relationship: 'Parent', status: 'pending', token: 'demo-consent-maya', requested_at: daysAgo(3), verified_at: null };

  const anEllis: Analyst = { id: ellis.id, display_name: 'Coach Avery Ellis', credentials: 'Former NCAA DII assistant coach; 12 years player development (fictional)', bio: 'Specialises in guard play and ball-screen offense.', sports: ['basketball'], qualifications: ['USA Basketball Gold License (fictional)', 'Video analysis certification (fictional)'], approved: true, conflicts: [] };
  const anKim: Analyst = { id: kim.id, display_name: 'Sam Kim', credentials: 'Former professional player, scouting analyst (fictional)', bio: 'Wings and forwards; defensive systems.', sports: ['basketball'], qualifications: ['Scouting certificate (fictional)'], approved: true, conflicts: [{ id: uid(), program: 'Northfield University', description: 'Former staff member (fictional).', at: daysAgo(100) }] };

  // Jordan: a completed, published case
  const resp1: Record<string, string | string[]> = {
    a_level: 'NJCAA', a_primary_pos: 'Point Guard', a_secondary_pos: 'Shooting Guard', a_years: '9', a_minutes: '13–20', a_goals: 'Start at point guard and run the offense.',
    b_style: 'Slasher / downhill attacker', b_off_role: 'Primary ball handler', b_handle: 'Strong', b_shoot: 'Average', b_pass: 'Strong', b_def: ['On-ball pressure', 'Deflections / steals'],
    b_pace: 'Fast / transition-heavy', b_onoff: 'Mostly on-ball', b_strengths: 'Getting downhill, pick-and-roll reads, on-ball pressure', b_improve: 'Catch-and-shoot threes, off-ball movement, finishing with left hand',
    c_offense: 'Princeton Offense', c_defense: 'Zone', c_pace: 'Slow', c_assigned_pos: 'Shooting Guard', c_resp: 'Space the corner, cut back-door, shoot open threes.', c_rotation: 'Second unit, 15 minutes', c_dev: 'Mostly team practice', c_freedom: 'Low — strict sets',
    d_clarity: 'Somewhat clear', d_like: 'Teammates, academic support', d_situations: 'Half-court possessions off the ball; zone defense on the wing.',
    e_feedback: 'Needs to shoot more consistently and move without the ball.', f_role: 'Primary ball handler', f_stay: 'Open to staying', f_alt: 'Maybe',
  };
  const c1: AssessmentCase = { id: uid(), case_number: 'NF-1001', athlete_id: jordan.id, purchaser_id: jordan.id, package_id: pkg('program_match').id, sport: 'basketball', status: 'completed', template_id: template.id, responses: resp1, analyst_id: ellis.id, info_request: '', created_at: daysAgo(30), updated_at: daysAgo(5), submitted_at: daysAgo(28), published_at: daysAgo(6) };
  const film1: FilmSubmission = { id: uid(), case_id: c1.id, athlete_id: jordan.id, game_date: '2026-10-18', opponent: 'Riverside CC (fictional)', jersey: '3', position: 'Shooting Guard', minutes: '17', timestamps: '4:10 back-door cut; 12:45 corner three; 31:20 PNR as handler', concerns: 'Few chances to handle the ball.', source: 'link', url: 'https://example.com/game-film', file_name: '', storage_path: '', authorized: true, created_at: daysAgo(29) };
  const scores1 = [
    { key: 'offense', score: 58, confidence: 'high' as const, notes: 'Princeton actions limit on-ball reps; athlete strongest as a ball-screen handler.' },
    { key: 'defense', score: 66, confidence: 'medium' as const, notes: 'Zone reduces on-ball pressure opportunities; good active hands at top of zone.' },
    { key: 'position', score: 62, confidence: 'high' as const, notes: 'Assigned off-guard; skill profile is a lead guard.' },
    { key: 'role', score: 60, confidence: 'medium' as const, notes: 'Corner spacer role conflicts with catch-and-shoot readiness.' },
    { key: 'readiness', score: 72, confidence: 'medium' as const, notes: 'Strong handle and passing; spot-up mechanics inconsistent.' },
    { key: 'coaching', score: 74, confidence: 'low' as const, notes: 'Athlete understands the feedback; partial agreement.' },
    { key: 'development', score: 70, confidence: 'medium' as const, notes: 'Team-practice heavy; some path to more minutes with shooting gains.' },
  ].map((s) => ({ ...s, not_assessed: false, criteria_used: '' }));
  const ov1 = computeOverall(scores1, wv);
  const report1: Report = {
    id: uid(), case_id: c1.id, analyst_id: ellis.id, version: 1, status: 'published', weight_version_id: wv.id, scores: scores1, overall: ov1.overall, coverage: ov1.coverage, classification: ov1.classification,
    recommendations: ['DEVELOP', 'REALIGN'],
    sections: {
      purpose: 'Evaluate whether the current program, system and assigned role align with Jordan\'s abilities and goals.',
      observed_program: 'Film shows a Princeton-style half-court offense with high-post entries and a 2-3 zone defense. Pace is deliberate.',
      strengths: 'Ball-screen reads, getting downhill, passing on the move, active hands at the top of the zone.',
      skill_needs: 'Catch-and-shoot consistency from the corner, back-door cut timing, left-hand finishing.',
      role_analysis: 'Jordan is used as an off-guard spacer. His most effective possessions on film came as a handler (31:20, 34:05).',
      environments: 'Ball-screen or dribble-drive systems that use a lead guard would show his strengths most. This is educational, not a transfer instruction.',
      findings: 'Moderate compatibility. The main gap is role and system, not effort. Improving spot-up shooting would raise fit in the current system.',
      next_steps: 'Request a conversation with the coaching staff about lead-guard reps in second-unit possessions; begin a shooting plan.',
      action_plan: '8-week catch-and-shoot plan (300 makes/week), weekly back-door cut film study, left-hand finishing series.',
      limitations: 'Based on one game and athlete-reported information. Not a prediction of future athletic success.',
    },
    film_eval: { 'Offensive execution': { observation: 'Two back-door cuts converted (4:10, 22:30).', interpretation: 'Understands reads but limited touches.' }, 'Shot selection': { observation: '1/4 corner threes.', interpretation: 'Hesitates on catch; mechanics need reps.' } },
    reviewer_notes: 'Approved.', shared_with: [], submitted_at: daysAgo(8), published_at: daysAgo(6), updated_at: daysAgo(6),
  };
  // Tyler: paid & submitted, unassigned
  const c2: AssessmentCase = { id: uid(), case_number: 'NF-1002', athlete_id: tyler.id, purchaser_id: tyler.id, package_id: pkg('advanced').id, sport: 'basketball', status: 'submitted', template_id: template.id, responses: { ...resp1, a_level: 'NCAA Division II', a_primary_pos: 'Small Forward', b_style: 'Three-and-D' }, analyst_id: null, info_request: '', created_at: daysAgo(4), updated_at: daysAgo(2), submitted_at: daysAgo(2), published_at: null };
  // Jordan reassessment in progress, assigned to Ellis
  const c3: AssessmentCase = { id: uid(), case_number: 'NF-1003', athlete_id: jordan.id, purchaser_id: jordan.id, package_id: pkg('reassessment').id, sport: 'basketball', status: 'analyst_assigned', template_id: template.id, responses: resp1, analyst_id: ellis.id, info_request: '', created_at: daysAgo(3), updated_at: daysAgo(1), submitted_at: daysAgo(2), published_at: null };
  const film3: FilmSubmission = { ...film1, id: uid(), case_id: c3.id, game_date: '2026-11-20', opponent: 'Hillcrest CC (fictional)', minutes: '22', created_at: daysAgo(3) };

  const hist = (c: AssessmentCase, seq: [CaseStatus, number][]): StatusEvent[] => seq.map(([s, d], i) => ({ id: uid(), case_id: c.id, from_status: i ? seq[i - 1][0] : null, to_status: s, actor_id: null, note: '', at: daysAgo(d) }));
  const payments: Payment[] = [
    { id: uid(), case_id: c1.id, payer_id: jordan.id, amount_cents: 19900, refunded_cents: 0, status: 'paid', provider: 'simulated', receipt_no: 'RCPT-DEMO-1001', at: daysAgo(28) },
    { id: uid(), case_id: c2.id, payer_id: tyler.id, amount_cents: 34900, refunded_cents: 0, status: 'paid', provider: 'simulated', receipt_no: 'RCPT-DEMO-1002', at: daysAgo(2) },
    { id: uid(), case_id: c3.id, payer_id: jordan.id, amount_cents: 9900, refunded_cents: 0, status: 'paid', provider: 'simulated', receipt_no: 'RCPT-DEMO-1003', at: daysAgo(2) },
  ];
  const goals: Goal[] = [
    { id: uid(), athlete_id: jordan.id, title: 'Corner catch-and-shoot consistency', skill: 'Shooting', priority: 'high', target_date: '2027-01-31', activities: '300 makes/week from both corners', status: 'in_progress', source: 'analyst', case_id: c1.id, created_at: daysAgo(6) },
    { id: uid(), athlete_id: jordan.id, title: 'Left-hand finishing', skill: 'Finishing', priority: 'medium', target_date: '2027-02-28', activities: 'Mikan series, reverse layups 3x/week', status: 'not_started', source: 'analyst', case_id: c1.id, created_at: daysAgo(6) },
    { id: uid(), athlete_id: jordan.id, title: 'Improve conditioning', skill: 'Conditioning', priority: 'low', target_date: '2026-12-31', activities: 'Interval runs twice weekly', status: 'completed', source: 'self', case_id: null, created_at: daysAgo(40) },
  ];
  const n = (u: Profile, title: string, body: string, link: string, ago: number, read = false): AppNotification => ({ id: uid(), user_id: u.id, title, body, link, read, at: daysAgo(ago) });
  return {
    users: [jordan, tyler, maya, dana, ellis, kim, admin, sup], athletes: [aJordan, aTyler, aMaya], consents: [consent], sports, packages, templates: [template],
    criteria: BASKETBALL_CRITERIA.map((c) => ({ ...c, sport: 'basketball' })), weights: [wv], library: BASKETBALL_LIBRARY.map((e) => ({ ...e, id: uid(), sport: 'basketball' })),
    flags: { nexconnect: false, nexcareer: false, payments_simulated: true, multi_sport_assessments: false },
    cases: [c1, c2, c3],
    history: [
      ...hist(c1, [['draft', 30], ['awaiting_payment', 28], ['submitted', 28], ['analyst_assigned', 27], ['under_review', 26], ['draft_report_completed', 8], ['quality_review', 8], ['report_published', 6], ['completed', 5]]),
      ...hist(c2, [['draft', 4], ['awaiting_payment', 2], ['submitted', 2]]),
      ...hist(c3, [['draft', 3], ['awaiting_payment', 2], ['submitted', 2], ['analyst_assigned', 1]]),
    ],
    films: [film1, film3, { ...film1, id: uid(), case_id: c2.id, athlete_id: tyler.id, opponent: 'Westgate (fictional)' }, { ...film1, id: uid(), case_id: c2.id, athlete_id: tyler.id, opponent: 'Bayview (fictional)' }],
    analysts: [anEllis, anKim], reports: [report1], reportVersions: [{ id: uid(), report_id: report1.id, version: 1, snapshot: report1, created_at: daysAgo(8) }],
    evidence: [{ id: uid(), case_id: c1.id, film_id: film1.id, category_key: 'role', timestamp: '31:20', kind: 'observation', text: 'Handled PNR, hit roller with pocket pass.', created_at: daysAgo(10) }],
    goals, progress: [{ id: uid(), goal_id: goals[0].id, note: 'Week 1: 310 makes, 52% from left corner.', at: daysAgo(3) }],
    notifications: [n(jordan, 'Your NexFit report is ready', 'Sign in to view your report.', `/app/nexfit/${c1.id}`, 6), n(jordan, 'Analyst assigned', 'Your reassessment has been assigned to an analyst.', `/app/nexfit/${c3.id}`, 1), n(dana, 'Guardian consent requested', 'Maya Rivers has asked you to approve her NexStart account.', '/guardian', 3), n(ellis, 'New case assigned', 'Case NF-1003 has been assigned to you.', `/analyst/case/${c3.id}`, 1)],
    payments, audit: [{ id: uid(), actor_id: admin.id, action: 'assign_analyst', entity: 'assessment_case', entity_id: c3.id, detail: 'Assigned Coach Avery Ellis', at: daysAgo(1) }],
    privacy: [], seq: 1003,
  };
}

let db: DB = load();
function load(): DB {
  try { const raw = localStorage.getItem(KEY); if (raw) return JSON.parse(raw); } catch { /* ignore */ }
  const d = seed(); save(d); return d;
}
function save(d = db) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* storage full or unavailable */ } }
export function resetDemo() { db = seed(); save(); try { localStorage.removeItem(SESSION); } catch { /* */ } }

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const delay = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(structuredClone(v)), 60));
const sessionId = () => { try { return localStorage.getItem(SESSION); } catch { return null; } };

function me(): Profile & { password: string } {
  const u = db.users.find((x) => x.id === sessionId());
  if (!u) throw new ApiError('Please sign in.');
  return u;
}
const has = (r: Role) => { try { return me().roles.includes(r); } catch { return false; } };
const isAdmin = () => has('admin') || has('super_admin');
const isGuardianOf = (athleteId: string) => db.consents.some((c) => c.athlete_id === athleteId && c.guardian_id === me().id && c.status === 'verified');
const canAccessAthlete = (athleteId: string) => me().id === athleteId || isGuardianOf(athleteId) || isAdmin();
const canAccessCase = (c: AssessmentCase) => canAccessAthlete(c.athlete_id) || (has('analyst') && c.analyst_id === me().id);
function caseOrThrow(id: string) {
  const c = db.cases.find((x) => x.id === id);
  if (!c || !canAccessCase(c)) throw new ApiError('Case not found or you are not authorized to access it.');
  return c;
}
function requireAdmin() { if (!isAdmin()) throw new ApiError('Administrator access required.'); }
function setStatus(c: AssessmentCase, to: CaseStatus, note = '') {
  db.history.push({ id: uid(), case_id: c.id, from_status: c.status, to_status: to, actor_id: sessionId(), note, at: now() });
  c.status = to; c.updated_at = now();
}
function notify(userId: string, title: string, body: string, link: string) { db.notifications.push({ id: uid(), user_id: userId, title, body, link, read: false, at: now() }); }
function notifyAthleteSide(c: AssessmentCase, title: string, body: string, link: string) {
  notify(c.athlete_id, title, body, link);
  db.consents.filter((g) => g.athlete_id === c.athlete_id && g.status === 'verified' && g.guardian_id).forEach((g) => notify(g.guardian_id!, title, body, link));
}
function audit(action: string, entity: string, entity_id: string, detail = '') { db.audit.push({ id: uid(), actor_id: sessionId(), action, entity, entity_id, detail, at: now() }); }
const pub = ({ password: _p, ...u }: Profile & { password: string }): Profile => u;
function done<T>(v: T) { save(); emit(); return delay(v); }

export const demoApi: Api = {
  mode: 'demo',
  async getSession() { const u = db.users.find((x) => x.id === sessionId()); return delay(u ? pub(u) : null); },
  async signIn(email, password) {
    const u = db.users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
    if (!u || u.password !== password) throw new ApiError('Email or password is incorrect.');
    localStorage.setItem(SESSION, u.id); emit(); return delay(pub(u));
  },
  async signOut() { localStorage.removeItem(SESSION); emit(); },
  onAuthChange(cb) { listeners.add(cb); return () => listeners.delete(cb); },

  async registerAthlete(i: RegisterAthleteInput) {
    const age = ageOn(i.dob);
    if (!Number.isFinite(age) || age < MIN_AGE) throw new ApiError(`NexStart currently supports athletes age ${MIN_AGE} and older.`);
    if (db.users.some((u) => u.email.toLowerCase() === i.email.toLowerCase())) throw new ApiError('An account with this email already exists.');
    const minor = age < ADULT_AGE;
    if (minor && !i.guardian?.email) throw new ApiError('A parent or guardian email is required for athletes under 18.');
    const p = { id: uid(), email: i.email.trim(), full_name: `${i.first_name} ${i.last_name}`.trim(), roles: ['athlete'] as Role[], created_at: now(), password: i.password };
    db.users.push(p);
    const { email: _e, password: _pw, guardian, ...rest } = i;
    db.athletes.push({ ...rest, id: p.id, nexid: nexid(), bio: '', height: '', weight: '', playing_style: '', photo_url: '', cover_url: '', status: minor ? 'pending_consent' : 'active', is_minor: minor, visibility: defaultVis(minor), achievements: [], team_history: i.current_team ? [{ id: uid(), team: i.current_team, season: 'Current', level: i.level, verified: false }] : [], stats: [], highlights: [], created_at: now() });
    let token: string | undefined;
    if (minor && guardian) {
      token = uid();
      db.consents.push({ id: uid(), athlete_id: p.id, guardian_id: null, guardian_name: guardian.name, guardian_email: guardian.email.trim(), relationship: guardian.relationship, status: 'pending', token, requested_at: now(), verified_at: null });
      const g = db.users.find((u) => u.email.toLowerCase() === guardian.email.toLowerCase());
      if (g) notify(g.id, 'Guardian consent requested', `${i.first_name} has asked you to approve their NexStart account.`, `/consent/${token}`);
    }
    notify(p.id, 'Welcome to NexStart', minor ? 'Your account will activate once your guardian approves it.' : 'Your athlete account is ready.', '/app');
    localStorage.setItem(SESSION, p.id);
    return done({ needsEmailConfirm: false, pendingConsent: minor, consentToken: token });
  },
  async registerGuardian(i) {
    if (db.users.some((u) => u.email.toLowerCase() === i.email.toLowerCase())) throw new ApiError('An account with this email already exists.');
    const p = { id: uid(), email: i.email.trim(), full_name: i.full_name, roles: ['guardian'] as Role[], created_at: now(), password: i.password };
    db.users.push(p); localStorage.setItem(SESSION, p.id);
    return done({ needsEmailConfirm: false });
  },

  async getConsentByToken(token) {
    const c = db.consents.find((x) => x.token === token);
    if (!c) return delay(null);
    const a = db.athletes.find((x) => x.id === c.athlete_id);
    return delay({ consent: { ...c, token: '' }, athlete_first_name: a?.first_name ?? '' });
  },
  async approveConsent(token) {
    const u = me();
    if (!u.roles.includes('guardian')) throw new ApiError('Sign in with a parent or guardian account to give consent.');
    const c = db.consents.find((x) => x.token === token && x.status === 'pending');
    if (!c) throw new ApiError('This consent request is invalid or has already been used.');
    if (c.guardian_email.toLowerCase() !== u.email.toLowerCase()) throw new ApiError('This request was sent to a different email address. Sign in with the invited guardian email.');
    c.status = 'verified'; c.guardian_id = u.id; c.verified_at = now();
    const a = db.athletes.find((x) => x.id === c.athlete_id)!; a.status = 'active';
    notify(a.id, 'Your account is active', 'Your guardian approved your NexStart account.', '/app');
    audit('guardian_consent_verified', 'guardian_consent', c.id, u.email);
    return done(undefined);
  },
  async revokeConsent(id) {
    const c = db.consents.find((x) => x.id === id);
    if (!c || !(c.guardian_id === me().id || isAdmin())) throw new ApiError('Not authorized.');
    c.status = 'revoked';
    const a = db.athletes.find((x) => x.id === c.athlete_id);
    if (a?.is_minor && !db.consents.some((x) => x.athlete_id === a.id && x.status === 'verified')) a.status = 'pending_consent';
    audit('guardian_consent_revoked', 'guardian_consent', id);
    return done(undefined);
  },
  async listConsents() {
    const u = me();
    const rows = isAdmin() ? db.consents : db.consents.filter((c) => c.athlete_id === u.id || c.guardian_id === u.id || (u.roles.includes('guardian') && c.guardian_email.toLowerCase() === u.email.toLowerCase()));
    // Tokens are only shown to the invited guardian, never to the athlete.
    return delay(rows.map((c) => ({ ...c, token: c.guardian_email.toLowerCase() === u.email.toLowerCase() ? c.token : '' })));
  },
  async requestConsent(athleteId, g) {
    if (me().id !== athleteId && !isAdmin()) throw new ApiError('Not authorized.');
    const c: GuardianConsent = { id: uid(), athlete_id: athleteId, guardian_id: null, guardian_name: g.name, guardian_email: g.email, relationship: g.relationship, status: 'pending', token: uid(), requested_at: now(), verified_at: null };
    db.consents.push(c);
    const gu = db.users.find((u) => u.email.toLowerCase() === g.email.toLowerCase());
    if (gu) notify(gu.id, 'Guardian consent requested', 'An athlete has asked you to approve their NexStart account.', `/consent/${c.token}`);
    return done({ ...c, token: '' });
  },

  async getMyAthlete() { const id = sessionId(); return delay(db.athletes.find((a) => a.id === id) ?? null); },
  async getAthlete(id) {
    const a = db.athletes.find((x) => x.id === id);
    if (!a) return delay(null);
    if (canAccessAthlete(id) || (has('analyst') && db.cases.some((c) => c.athlete_id === id && c.analyst_id === me().id))) return delay(a);
    // Other members: member-visible fields only; minors are never visible to other members.
    if (a.is_minor) return delay(null);
    const v = a.visibility;
    return delay({ ...a, dob: '', region: '', bio: v.bio === 'members' ? a.bio : '', height: v.measurements === 'members' ? a.height : '', weight: v.measurements === 'members' ? a.weight : '', team_history: v.team_history === 'members' ? a.team_history : [], achievements: v.achievements === 'members' ? a.achievements : [], stats: v.stats === 'members' ? a.stats : [], highlights: v.highlights === 'members' ? a.highlights : [], goals: v.goals === 'members' ? a.goals : '' });
  },
  async listAthletes() {
    if (isAdmin()) return delay(db.athletes);
    const u = me();
    return delay(db.athletes.filter((a) => db.consents.some((c) => c.athlete_id === a.id && c.guardian_id === u.id && c.status === 'verified')));
  },
  async updateAthlete(id, patch) {
    if (!canAccessAthlete(id)) throw new ApiError('Not authorized.');
    const a = db.athletes.find((x) => x.id === id)!;
    const { status: _s, is_minor: _m, nexid: _n, id: _i, dob: _d, ...safe } = patch; // protected fields
    // Athletes cannot self-verify information.
    if (!isAdmin()) {
      for (const k of ['achievements', 'team_history', 'stats'] as const) {
        if (safe[k]) (safe as any)[k] = (safe[k] as any[]).map((row) => ({ ...row, verified: (a[k] as any[]).find((o) => o.id === row.id && JSON.stringify({ ...o, verified: 0 }) === JSON.stringify({ ...row, verified: 0 }))?.verified ?? false }));
      }
    }
    Object.assign(a, safe);
    if (isAdmin() && patch.status) a.status = patch.status;
    return done(a);
  },

  async listSports() { return delay(db.sports); },
  async saveSport(s) {
    requireAdmin();
    const ex = db.sports.find((x) => x.id === s.id || x.key === s.key);
    if (ex) Object.assign(ex, s); else db.sports.push({ id: uid(), active: false, positions: [], levels: [], ...s });
    audit('save_sport', 'sport', s.key);
    return done(db.sports.find((x) => x.key === s.key)!);
  },
  async listPackages(all) { return delay(db.packages.filter((p) => all || p.active).sort((a, b) => a.sort - b.sort)); },
  async savePackage(p) {
    requireAdmin();
    if (!(p.price_cents >= 0)) throw new ApiError('Price must be zero or more.');
    const i = db.packages.findIndex((x) => x.id === p.id);
    const before = i >= 0 ? db.packages[i].price_cents : null;
    if (i >= 0) db.packages[i] = p; else db.packages.push({ ...p, id: uid() });
    audit('save_package', 'assessment_package', p.id, before != null && before !== p.price_cents ? `Price ${before} → ${p.price_cents}` : p.name);
    return done(p);
  },
  async getTemplate(sport) { return delay(db.templates.filter((t) => t.sport === sport && t.active).sort((a, b) => b.version - a.version)[0] ?? null); },
  async getTemplateById(id) { return delay(db.templates.find((t) => t.id === id) ?? null); },
  async saveTemplate(t) {
    requireAdmin();
    db.templates.filter((x) => x.sport === t.sport).forEach((x) => (x.active = false));
    const version = Math.max(0, ...db.templates.filter((x) => x.sport === t.sport).map((x) => x.version)) + 1;
    const nt = { ...t, id: uid(), version, active: true };
    db.templates.push(nt); // previous versions preserved for existing cases
    audit('publish_questionnaire', 'questionnaire_template', nt.id, `${t.sport} v${version}`);
    return done(nt);
  },
  async listCriteria(sport) { return delay(db.criteria.filter((c) => c.sport === sport).sort((a, b) => a.sort - b.sort)); },
  async saveCriteria(sport, list) { requireAdmin(); db.criteria = [...db.criteria.filter((c) => c.sport !== sport), ...list.map((c) => ({ ...c, sport }))]; audit('save_criteria', 'evaluation_criteria', sport); return done(undefined); },
  async getActiveWeights(sport) { return delay(db.weights.find((w) => w.sport === sport && w.active) ?? null); },
  async getWeightVersion(id) { return delay(db.weights.find((w) => w.id === id) ?? null); },
  async listWeightVersions(sport) { return delay(db.weights.filter((w) => w.sport === sport).sort((a, b) => b.version - a.version)); },
  async publishWeights(sport, weights, classifications, min_coverage) {
    requireAdmin();
    const err = validateWeights(weights); if (err) throw new ApiError(err);
    db.weights.filter((w) => w.sport === sport).forEach((w) => (w.active = false));
    const v: WeightVersion = { id: uid(), sport, version: Math.max(0, ...db.weights.filter((w) => w.sport === sport).map((w) => w.version)) + 1, weights, classifications, min_coverage, active: true, created_at: now() };
    db.weights.push(v); audit('publish_weights', 'scoring_weight_version', v.id, `${sport} v${v.version}`);
    return done(v);
  },
  async listLibrary(sport) { return delay(db.library.filter((e) => !sport || e.sport === sport)); },
  async saveLibraryEntry(e) { requireAdmin(); const i = db.library.findIndex((x) => x.id === e.id); if (i >= 0) db.library[i] = e; else db.library.push({ ...e, id: uid() }); audit('save_library', 'system_library', e.id, e.name); return done(e); },
  async deleteLibraryEntry(id) { requireAdmin(); db.library = db.library.filter((x) => x.id !== id); audit('delete_library', 'system_library', id); return done(undefined); },
  async getFlags() { return delay(db.flags); },
  async setFlag(k, v) { requireAdmin(); db.flags[k] = v; audit('set_flag', 'feature_flags', k, String(v)); return done(undefined); },

  async listCases() {
    const u = me();
    if (isAdmin()) return delay(db.cases);
    return delay(db.cases.filter((c) => c.athlete_id === u.id || isGuardianOf(c.athlete_id) || (u.roles.includes('analyst') && c.analyst_id === u.id)));
  },
  async getCase(id) { return delay(caseOrThrow(id)); },
  async createCase(athleteId, packageId) {
    const u = me();
    if (!(u.id === athleteId || isGuardianOf(athleteId))) throw new ApiError('Only the athlete or a verified guardian can request an assessment.');
    const a = db.athletes.find((x) => x.id === athleteId);
    if (!a || a.status !== 'active') throw new ApiError('Guardian consent is required before this athlete can request an assessment.');
    const pkg = db.packages.find((p) => p.id === packageId && p.active);
    if (!pkg) throw new ApiError('Package unavailable.');
    if (pkg.code === 'reassessment' && !db.cases.some((c) => c.athlete_id === athleteId && ['report_published', 'completed'].includes(c.status) && !db.packages.find((p) => p.id === c.package_id)?.self_assessment)) throw new ApiError('Reassessment requires a previous published NexFit report.');
    const t = db.templates.find((x) => x.sport === a.primary_sport && x.active) ?? db.templates.find((x) => x.active)!;
    db.seq++;
    const c: AssessmentCase = { id: uid(), case_number: `NF-${db.seq}`, athlete_id: athleteId, purchaser_id: u.id, package_id: packageId, sport: t.sport, status: 'draft', template_id: t.id, responses: { a_level: a.level, a_primary_pos: a.primary_position, a_secondary_pos: a.secondary_position || 'None' }, analyst_id: null, info_request: '', created_at: now(), updated_at: now(), submitted_at: null, published_at: null };
    db.cases.push(c);
    db.history.push({ id: uid(), case_id: c.id, from_status: null, to_status: 'draft', actor_id: u.id, note: 'Case created', at: now() });
    return done(c);
  },
  async saveResponses(caseId, responses) {
    const c = caseOrThrow(caseId);
    if (!canAccessAthlete(c.athlete_id) || !EDITABLE_BY_ATHLETE.includes(c.status)) throw new ApiError('This questionnaire can no longer be edited.');
    c.responses = responses; c.updated_at = now();
    return done(undefined);
  },
  async submitForPayment(caseId) {
    const c = caseOrThrow(caseId);
    if (!canAccessAthlete(c.athlete_id) || c.status !== 'draft') throw new ApiError('This case cannot be submitted.');
    const t = db.templates.find((x) => x.id === c.template_id)!;
    const pkg = db.packages.find((p) => p.id === c.package_id)!;
    const probs = readinessProblems(t, c, pkg, db.films.filter((f) => f.case_id === caseId));
    if (probs.length) throw new ApiError(probs.join(' '));
    setStatus(c, 'awaiting_payment');
    return done(undefined);
  },
  async payCase(caseId) {
    const c = caseOrThrow(caseId);
    if (!canAccessAthlete(c.athlete_id)) throw new ApiError('Not authorized.');
    if (c.status !== 'awaiting_payment') throw new ApiError('This case is not awaiting payment.');
    if (!db.flags.payments_simulated) throw new ApiError('Simulated checkout is disabled. Configure a payment processor.');
    const pkg = db.packages.find((p) => p.id === c.package_id)!;
    const pay: Payment = { id: uid(), case_id: c.id, payer_id: me().id, amount_cents: pkg.price_cents, refunded_cents: 0, status: 'paid', provider: 'simulated', receipt_no: `RCPT-DEMO-${c.case_number.slice(3)}`, at: now() };
    db.payments.push(pay);
    c.submitted_at = now();
    setStatus(c, 'submitted', 'Payment confirmed (simulated)');
    notifyAthleteSide(c, 'Payment confirmed', `Receipt ${pay.receipt_no}.`, `/app/nexfit/${c.id}`);
    if (pkg.self_assessment) {
      setStatus(c, 'completed', 'Self-assessment results available');
      notifyAthleteSide(c, 'Your Discovery results are ready', 'Sign in to view your self-assessment profile.', `/app/nexfit/${c.id}`);
    } else {
      notifyAthleteSide(c, 'Assessment submitted', 'Your case is queued for professional review.', `/app/nexfit/${c.id}`);
      db.users.filter((u) => u.roles.includes('admin')).forEach((u) => notify(u.id, 'New paid assessment', `Case ${c.case_number} needs an analyst.`, `/admin/cases/${c.id}`));
    }
    return done(pay);
  },
  async caseHistory(caseId) { caseOrThrow(caseId); return delay(db.history.filter((h) => h.case_id === caseId).sort((a, b) => a.at.localeCompare(b.at))); },
  async listFilms(caseId) { caseOrThrow(caseId); return delay(db.films.filter((f) => f.case_id === caseId)); },
  async addFilm(f, file) {
    const c = caseOrThrow(f.case_id);
    if (!canAccessAthlete(c.athlete_id) || !EDITABLE_BY_ATHLETE.includes(c.status)) throw new ApiError('Footage can no longer be added to this case.');
    if (!f.authorized) throw new ApiError('Confirm that you are authorized to submit this footage.');
    const pkg = db.packages.find((p) => p.id === c.package_id)!;
    if (db.films.filter((x) => x.case_id === c.id).length >= Math.max(pkg.film_games, 0)) throw new ApiError(`This package includes ${pkg.film_games} game video${pkg.film_games === 1 ? '' : 's'}.`);
    const row: FilmSubmission = { ...f, id: uid(), athlete_id: c.athlete_id, storage_path: '', file_name: file?.name ?? '', url: f.source === 'upload' && file ? URL.createObjectURL(file) : f.url, created_at: now() };
    db.films.push(row);
    return done(row);
  },
  async deleteFilm(id) {
    const f = db.films.find((x) => x.id === id); if (!f) return;
    const c = caseOrThrow(f.case_id);
    if (!canAccessAthlete(c.athlete_id) || !EDITABLE_BY_ATHLETE.includes(c.status)) throw new ApiError('Cannot remove footage now.');
    db.films = db.films.filter((x) => x.id !== id); return done(undefined);
  },
  async filmUrl(f) { caseOrThrow(f.case_id); return f.url; },
  async cancelCase(caseId) {
    const c = caseOrThrow(caseId);
    if (!(isAdmin() || (canAccessAthlete(c.athlete_id) && ['draft', 'awaiting_payment'].includes(c.status)))) throw new ApiError('This case cannot be cancelled. Contact support.');
    setStatus(c, 'cancelled'); audit('cancel_case', 'assessment_case', c.id);
    return done(undefined);
  },

  async assignAnalyst(caseId, analystId) {
    requireAdmin();
    const c = caseOrThrow(caseId);
    if (!['submitted', 'analyst_assigned'].includes(c.status)) throw new ApiError('Only submitted cases can be assigned.');
    const an = db.analysts.find((a) => a.id === analystId);
    if (!an?.approved) throw new ApiError('Analyst is not approved.');
    if (!an.sports.includes(c.sport)) throw new ApiError('Analyst is not qualified for this sport.');
    const team = db.athletes.find((a) => a.id === c.athlete_id)?.current_team.toLowerCase() ?? '';
    const conflict = an.conflicts.find((x) => team && (team.includes(x.program.toLowerCase()) || x.program.toLowerCase().includes(team.replace(/\s*\(fictional\)/, ''))));
    if (conflict) throw new ApiError(`Conflict of interest: ${an.display_name} declared a conflict with ${conflict.program}.`);
    c.analyst_id = analystId;
    setStatus(c, 'analyst_assigned', `Assigned to ${an.display_name}`);
    notify(analystId, 'New case assigned', `Case ${c.case_number} has been assigned to you.`, `/analyst/case/${c.id}`);
    notifyAthleteSide(c, 'Analyst assigned', 'A qualified analyst has been assigned to your assessment.', `/app/nexfit/${c.id}`);
    audit('assign_analyst', 'assessment_case', c.id, an.display_name);
    return done(undefined);
  },
  async requestInfo(caseId, message) {
    const c = caseOrThrow(caseId);
    if (!(isAdmin() || c.analyst_id === me().id)) throw new ApiError('Not authorized.');
    c.info_request = message;
    db.history.push({ id: uid(), case_id: c.id, from_status: c.status, to_status: 'awaiting_information', actor_id: sessionId(), note: message, at: now() });
    (c as any)._resume = c.status; c.status = 'awaiting_information';
    notifyAthleteSide(c, 'More information requested', 'Your analyst needs additional information. Sign in to respond.', `/app/nexfit/${c.id}`);
    return done(undefined);
  },
  async provideInfo(caseId) {
    const c = caseOrThrow(caseId);
    if (!canAccessAthlete(c.athlete_id) || c.status !== 'awaiting_information') throw new ApiError('Nothing to respond to.');
    const back = ((c as any)._resume as CaseStatus) || (c.analyst_id ? 'under_review' : 'submitted');
    delete (c as any)._resume;
    setStatus(c, back, 'Athlete provided requested information'); c.info_request = '';
    if (c.analyst_id) notify(c.analyst_id, 'Information provided', `Case ${c.case_number} has new information.`, `/analyst/case/${c.id}`);
    return done(undefined);
  },
  async setCaseStatus(caseId, status, note) { requireAdmin(); const c = caseOrThrow(caseId); setStatus(c, status, note); audit('set_status', 'assessment_case', c.id, `${status}: ${note}`); return done(undefined); },

  async listAnalysts() { if (!isAdmin() && !has('analyst')) throw new ApiError('Not authorized.'); return delay(isAdmin() ? db.analysts : db.analysts.filter((a) => a.id === me().id)); },
  async getCaseAnalyst(caseId) {
    const c = caseOrThrow(caseId);
    if (!c.analyst_id) return delay(null);
    if (!isAdmin() && c.analyst_id !== me().id && !['report_published', 'completed'].includes(c.status)) return delay(null);
    const a = db.analysts.find((x) => x.id === c.analyst_id);
    return delay(a ? { ...a, conflicts: isAdmin() ? a.conflicts : [] } : null);
  },
  async getMyAnalyst() { const id = sessionId(); return delay(db.analysts.find((a) => a.id === id) ?? null); },
  async saveAnalyst(a) {
    const self = me().id === a.id;
    if (!self && !isAdmin()) throw new ApiError('Not authorized.');
    const i = db.analysts.findIndex((x) => x.id === a.id);
    const prev = i >= 0 ? db.analysts[i] : null;
    const next = { ...a, approved: isAdmin() ? a.approved : prev?.approved ?? false };
    if (i >= 0) db.analysts[i] = next; else db.analysts.push(next);
    const u = db.users.find((x) => x.id === a.id); if (u && !u.roles.includes('analyst') && isAdmin()) u.roles.push('analyst');
    audit('save_analyst', 'analyst', a.id, `approved=${next.approved}`);
    return done(next);
  },
  async declareConflict(program, description) {
    const a = db.analysts.find((x) => x.id === me().id); if (!a) throw new ApiError('Analyst profile not found.');
    a.conflicts.push({ id: uid(), program, description, at: now() }); audit('declare_conflict', 'analyst', a.id, program);
    return done(undefined);
  },
  async startReview(caseId) {
    const c = caseOrThrow(caseId);
    if (c.analyst_id !== me().id) throw new ApiError('Only the assigned analyst can start the review.');
    if (c.status !== 'analyst_assigned') return delay(undefined);
    setStatus(c, 'under_review');
    return done(undefined);
  },
  async getReport(caseId) {
    const c = caseOrThrow(caseId);
    const r = db.reports.find((x) => x.case_id === caseId) ?? null;
    if (!r) return delay(null);
    const athleteSide = canAccessAthlete(c.athlete_id) && !isAdmin();
    if (athleteSide && r.status !== 'published') return delay(null); // drafts are never visible to athletes
    return delay(athleteSide ? { ...r, reviewer_notes: '' } : r);
  },
  async saveReport(r) {
    const c = caseOrThrow(r.case_id);
    if (c.analyst_id !== me().id) throw new ApiError('Only the assigned analyst can edit this report.');
    if (!['under_review', 'revision_required'].includes(c.status)) throw new ApiError('Report is locked while in quality review.');
    const i = db.reports.findIndex((x) => x.case_id === r.case_id);
    const wv = db.weights.find((w) => w.id === r.weight_version_id)!;
    const ov = computeOverall(r.scores, wv);
    const next: Report = { ...r, analyst_id: me().id, overall: ov.overall, coverage: ov.coverage, classification: ov.classification, status: i >= 0 ? db.reports[i].status === 'revision_required' ? 'revision_required' : 'draft' : 'draft', updated_at: now() };
    if (i >= 0) db.reports[i] = { ...next, id: db.reports[i].id, version: db.reports[i].version }; else db.reports.push({ ...next, id: uid(), version: 0 });
    return done(db.reports.find((x) => x.case_id === r.case_id)!);
  },
  async submitReport(caseId) {
    const c = caseOrThrow(caseId);
    const r = db.reports.find((x) => x.case_id === caseId);
    if (!r || c.analyst_id !== me().id) throw new ApiError('Not authorized.');
    const wv = db.weights.find((w) => w.id === r.weight_version_id)!;
    const probs = scoringProblems(r.scores, wv);
    if (!r.recommendations.length) probs.push('Choose at least one recommendation category.');
    for (const k of ['findings', 'next_steps', 'limitations'] as const) if (!r.sections[k]?.trim()) probs.push(`Complete the "${k.replace('_', ' ')}" section.`);
    if (probs.length) throw new ApiError(probs.join(' '));
    const ov = computeOverall(r.scores, wv);
    Object.assign(r, { overall: ov.overall, coverage: ov.coverage, classification: ov.classification, status: 'submitted', version: r.version + 1, submitted_at: now() });
    db.reportVersions.push({ id: uid(), report_id: r.id, version: r.version, snapshot: structuredClone(r), created_at: now() });
    setStatus(c, 'draft_report_completed');
    setStatus(c, 'quality_review', 'Submitted for quality review');
    db.users.filter((u) => u.roles.includes('admin')).forEach((u) => notify(u.id, 'Report awaiting approval', `Case ${c.case_number} draft report submitted.`, `/admin/cases/${c.id}`));
    return done(undefined);
  },
  async reviewReport(caseId, decision, notes) {
    requireAdmin();
    const c = caseOrThrow(caseId);
    const r = db.reports.find((x) => x.case_id === caseId);
    if (!r || c.status !== 'quality_review') throw new ApiError('No report is awaiting quality review.');
    r.reviewer_notes = notes;
    if (decision === 'revise') {
      if (!notes.trim()) throw new ApiError('Explain what needs revising.');
      r.status = 'revision_required'; setStatus(c, 'revision_required', notes);
      notify(r.analyst_id, 'Revision required', `Case ${c.case_number} needs revisions.`, `/analyst/case/${c.id}`);
    } else {
      r.status = 'published'; r.published_at = now(); c.published_at = now(); setStatus(c, 'report_published', notes || 'Approved');
      notifyAthleteSide(c, 'Your NexFit report is ready', 'Sign in to view your private report.', `/app/nexfit/${c.id}`);
      notify(r.analyst_id, 'Report published', `Case ${c.case_number} was approved.`, `/analyst/case/${c.id}`);
    }
    audit(decision === 'approve' ? 'publish_report' : 'request_revision', 'assessment_report', r.id, notes);
    return done(undefined);
  },
  async listReportVersions(reportId) { requireAdmin(); return delay(db.reportVersions.filter((v) => v.report_id === reportId)); },
  async markReportViewed(caseId) {
    const c = caseOrThrow(caseId);
    if (canAccessAthlete(c.athlete_id) && !isAdmin() && c.status === 'report_published') { setStatus(c, 'completed', 'Report viewed'); return done(undefined); }
  },
  async shareReport(caseId, email) {
    const c = caseOrThrow(caseId);
    if (!(me().id === c.athlete_id || isGuardianOf(c.athlete_id))) throw new ApiError('Only the athlete or guardian can share a report.');
    const a = db.athletes.find((x) => x.id === c.athlete_id)!;
    if (a.is_minor && !isGuardianOf(c.athlete_id)) throw new ApiError('A guardian must authorize sharing for athletes under 18.');
    const r = db.reports.find((x) => x.case_id === caseId && x.status === 'published'); if (!r) throw new ApiError('No published report.');
    r.shared_with = [...new Set([...r.shared_with, email.trim()])]; audit('share_report', 'assessment_report', r.id, email);
    return done(undefined);
  },
  async listEvidence(caseId) { const c = caseOrThrow(caseId); if (canAccessAthlete(c.athlete_id) && !isAdmin()) return delay([]); return delay(db.evidence.filter((e) => e.case_id === caseId)); },
  async addEvidence(e) { const c = caseOrThrow(e.case_id); if (c.analyst_id !== me().id) throw new ApiError('Not authorized.'); const row = { ...e, id: uid(), created_at: now() }; db.evidence.push(row); return done(row); },
  async deleteEvidence(id) { const e = db.evidence.find((x) => x.id === id); if (!e) return; const c = caseOrThrow(e.case_id); if (c.analyst_id !== me().id) throw new ApiError('Not authorized.'); db.evidence = db.evidence.filter((x) => x.id !== id); return done(undefined); },

  async listGoals(athleteId) { if (!canAccessAthlete(athleteId)) throw new ApiError('Not authorized.'); return delay(db.goals.filter((g) => g.athlete_id === athleteId)); },
  async saveGoal(g) {
    if (!canAccessAthlete(g.athlete_id)) throw new ApiError('Not authorized.');
    const i = db.goals.findIndex((x) => x.id === g.id);
    const row: Goal = { skill: '', priority: 'medium', target_date: '', activities: '', status: 'not_started', source: 'self', case_id: null, created_at: now(), ...(i >= 0 ? db.goals[i] : {}), ...g, id: g.id ?? uid() } as Goal;
    if (i >= 0) db.goals[i] = row; else db.goals.push(row);
    return done(row);
  },
  async deleteGoal(id) { const g = db.goals.find((x) => x.id === id); if (g && canAccessAthlete(g.athlete_id)) db.goals = db.goals.filter((x) => x.id !== id); return done(undefined); },
  async listProgress(goalId) { const g = db.goals.find((x) => x.id === goalId); if (!g || !canAccessAthlete(g.athlete_id)) return delay([]); return delay(db.progress.filter((p) => p.goal_id === goalId).sort((a, b) => b.at.localeCompare(a.at))); },
  async addProgress(goalId, note) { const g = db.goals.find((x) => x.id === goalId); if (!g || !canAccessAthlete(g.athlete_id)) throw new ApiError('Not authorized.'); db.progress.push({ id: uid(), goal_id: goalId, note, at: now() }); return done(undefined); },

  async listNotifications() { const id = me().id; return delay(db.notifications.filter((n) => n.user_id === id).sort((a, b) => b.at.localeCompare(a.at))); },
  async markRead(id) { const u = me().id; db.notifications.forEach((n) => { if (n.user_id === u && (id === 'all' || n.id === id)) n.read = true; }); return done(undefined); },

  async listPayments() { const u = me(); return delay(isAdmin() ? db.payments : db.payments.filter((p) => p.payer_id === u.id || canAccessAthlete(db.cases.find((c) => c.id === p.case_id)?.athlete_id ?? ''))); },
  async refund(paymentId, amount) {
    requireAdmin();
    const p = db.payments.find((x) => x.id === paymentId); if (!p) throw new ApiError('Payment not found.');
    if (amount <= 0 || amount > p.amount_cents - p.refunded_cents) throw new ApiError('Invalid refund amount.');
    p.refunded_cents += amount; p.status = p.refunded_cents >= p.amount_cents ? 'refunded' : 'partially_refunded';
    const c = db.cases.find((x) => x.id === p.case_id)!;
    if (p.status === 'refunded') setStatus(c, 'refunded', 'Full refund issued');
    notifyAthleteSide(c, 'Refund processed', `A refund was issued for case ${c.case_number}.`, '/app/account');
    audit('refund', 'payment', p.id, String(amount));
    return done(undefined);
  },

  async adminStats(): Promise<AdminStats> {
    requireAdmin();
    const cs = db.cases;
    const paidIds = new Set(db.payments.map((p) => p.case_id));
    const done_ = cs.filter((c) => ['completed', 'report_published'].includes(c.status) && c.published_at && c.submitted_at);
    const avg = done_.length ? done_.reduce((s, c) => s + (Date.parse(c.published_at!) - Date.parse(c.submitted_at!)) / 864e5, 0) / done_.length : null;
    return delay({
      athletes: db.athletes.length, active: db.athletes.filter((a) => a.status === 'active').length, pendingConsents: db.consents.filter((c) => c.status === 'pending').length,
      requests: cs.length, paid: paidIds.size, unassigned: cs.filter((c) => c.status === 'submitted' && !db.packages.find((p) => p.id === c.package_id)?.self_assessment).length,
      inProgress: cs.filter((c) => ['analyst_assigned', 'under_review', 'revision_required', 'awaiting_information'].includes(c.status)).length,
      awaitingApproval: cs.filter((c) => c.status === 'quality_review').length, completed: cs.filter((c) => ['completed', 'report_published'].includes(c.status)).length,
      revenueCents: db.payments.reduce((s, p) => s + p.amount_cents, 0), refundCents: db.payments.reduce((s, p) => s + p.refunded_cents, 0),
      avgCompletionDays: avg == null ? null : Math.round(avg * 10) / 10,
      analystWorkload: db.analysts.map((a) => ({ analyst: a.display_name, open: cs.filter((c) => c.analyst_id === a.id && !['completed', 'report_published', 'cancelled', 'refunded'].includes(c.status)).length, done: cs.filter((c) => c.analyst_id === a.id && ['completed', 'report_published'].includes(c.status)).length })),
    });
  },
  async listProfiles() { requireAdmin(); return delay(db.users.map(pub)); },
  async setRoles(userId, roles) {
    requireAdmin();
    const touchesAdmin = (r: Role[]) => r.includes('admin') || r.includes('super_admin');
    const u = db.users.find((x) => x.id === userId)!;
    if ((touchesAdmin(roles) || touchesAdmin(u.roles)) && !has('super_admin')) throw new ApiError('Only a super administrator can manage administrator permissions.');
    u.roles = roles;
    if (roles.includes('analyst') && !db.analysts.some((a) => a.id === userId)) db.analysts.push({ id: userId, display_name: u.full_name, credentials: '', bio: '', sports: [], qualifications: [], approved: false, conflicts: [] });
    audit('set_roles', 'user_roles', userId, roles.join(','));
    return done(undefined);
  },
  async listAuditLogs() { if (!has('super_admin') && !has('admin')) throw new ApiError('Not authorized.'); return delay([...db.audit].sort((a, b) => b.at.localeCompare(a.at))); },

  async requestPrivacy(kind) { db.privacy.push({ id: uid(), user_id: me().id, kind, status: 'open', at: now() }); audit('privacy_request', 'privacy_request', me().id, kind); return done(undefined); },
  async listPrivacyRequests() { const u = me(); return delay(isAdmin() ? db.privacy : db.privacy.filter((p) => p.user_id === u.id)); },
  async completePrivacy(id) { requireAdmin(); const p = db.privacy.find((x) => x.id === id); if (p) p.status = 'completed'; audit('privacy_complete', 'privacy_request', id); return done(undefined); },
  async exportMyData() {
    const u = me();
    const cases = db.cases.filter((c) => c.athlete_id === u.id);
    return delay({ profile: pub(u), athlete: db.athletes.find((a) => a.id === u.id) ?? null, cases, films: db.films.filter((f) => f.athlete_id === u.id), reports: db.reports.filter((r) => cases.some((c) => c.id === r.case_id) && r.status === 'published'), goals: db.goals.filter((g) => g.athlete_id === u.id), payments: db.payments.filter((p) => p.payer_id === u.id), exported_at: now() });
  },
};
