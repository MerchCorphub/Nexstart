import type {
  Analyst, AppNotification, AssessmentCase, Athlete, AuditLog, CaseStatus, Classification, Criterion, Evidence, FeatureFlags,
  FilmSubmission, Goal, GuardianConsent, Package, Payment, PrivacyRequest, Profile, ProgressUpdate, QuestionnaireTemplate,
  Report, ReportVersion, Role, Sport, StatusEvent, SystemEntry, WeightVersion, Answer,
} from '../types';

export interface RegisterAthleteInput {
  email: string; password: string;
  first_name: string; last_name: string; dob: string; country: string; region: string;
  primary_sport: string; secondary_sports: string[]; level: string; primary_position: string; secondary_position: string;
  grad_year: number | null; current_team: string; goals: string;
  guardian?: { name: string; email: string; relationship: string };
}
export interface RegisterResult { needsEmailConfirm: boolean; pendingConsent: boolean; consentToken?: string }

export interface AdminStats {
  athletes: number; active: number; pendingConsents: number; requests: number; paid: number; unassigned: number;
  inProgress: number; awaitingApproval: number; completed: number; revenueCents: number; refundCents: number;
  avgCompletionDays: number | null; analystWorkload: { analyst: string; open: number; done: number }[];
}

export interface Api {
  mode: 'demo' | 'supabase';
  // Auth
  getSession(): Promise<Profile | null>;
  signIn(email: string, password: string): Promise<Profile>;
  signOut(): Promise<void>;
  onAuthChange(cb: () => void): () => void;
  registerAthlete(input: RegisterAthleteInput): Promise<RegisterResult>;
  registerGuardian(input: { email: string; password: string; full_name: string }): Promise<{ needsEmailConfirm: boolean }>;
  // Guardian consent
  getConsentByToken(token: string): Promise<{ consent: GuardianConsent; athlete_first_name: string } | null>;
  approveConsent(token: string): Promise<void>;
  revokeConsent(consentId: string): Promise<void>;
  listConsents(): Promise<GuardianConsent[]>;
  requestConsent(athleteId: string, g: { name: string; email: string; relationship: string }): Promise<GuardianConsent>;
  // Athletes
  getMyAthlete(): Promise<Athlete | null>;
  getAthlete(id: string): Promise<Athlete | null>;
  listAthletes(): Promise<Athlete[]>; // guardian: linked; admin: all
  updateAthlete(id: string, patch: Partial<Athlete>): Promise<Athlete>;
  // Reference content
  listSports(): Promise<Sport[]>;
  saveSport(s: Partial<Sport> & { key: string; name: string }): Promise<Sport>;
  listPackages(includeInactive?: boolean): Promise<Package[]>;
  savePackage(p: Package): Promise<Package>;
  getTemplate(sport: string): Promise<QuestionnaireTemplate | null>;
  getTemplateById(id: string): Promise<QuestionnaireTemplate | null>;
  saveTemplate(t: QuestionnaireTemplate): Promise<QuestionnaireTemplate>; // publishes new version
  listCriteria(sport: string): Promise<Criterion[]>;
  saveCriteria(sport: string, list: Criterion[]): Promise<void>;
  getActiveWeights(sport: string): Promise<WeightVersion | null>;
  getWeightVersion(id: string): Promise<WeightVersion | null>;
  listWeightVersions(sport: string): Promise<WeightVersion[]>;
  publishWeights(sport: string, weights: Record<string, number>, classifications: Classification[], min_coverage: number): Promise<WeightVersion>;
  listLibrary(sport?: string): Promise<SystemEntry[]>;
  saveLibraryEntry(e: SystemEntry): Promise<SystemEntry>;
  deleteLibraryEntry(id: string): Promise<void>;
  getFlags(): Promise<FeatureFlags>;
  setFlag(k: keyof FeatureFlags, v: boolean): Promise<void>;
  // Cases
  listCases(): Promise<AssessmentCase[]>; // scoped by role
  getCase(id: string): Promise<AssessmentCase | null>;
  createCase(athleteId: string, packageId: string): Promise<AssessmentCase>;
  saveResponses(caseId: string, responses: Record<string, Answer>): Promise<void>;
  submitForPayment(caseId: string): Promise<void>;
  payCase(caseId: string): Promise<Payment>;
  caseHistory(caseId: string): Promise<StatusEvent[]>;
  listFilms(caseId: string): Promise<FilmSubmission[]>;
  addFilm(f: Omit<FilmSubmission, 'id' | 'created_at' | 'storage_path' | 'athlete_id'>, file?: File | null): Promise<FilmSubmission>;
  deleteFilm(id: string): Promise<void>;
  filmUrl(f: FilmSubmission): Promise<string>;
  cancelCase(caseId: string): Promise<void>;
  // Admin case operations
  assignAnalyst(caseId: string, analystId: string): Promise<void>;
  requestInfo(caseId: string, message: string): Promise<void>;
  provideInfo(caseId: string): Promise<void>;
  setCaseStatus(caseId: string, status: CaseStatus, note: string): Promise<void>;
  // Analysts
  listAnalysts(): Promise<Analyst[]>;
  getMyAnalyst(): Promise<Analyst | null>;
  getCaseAnalyst(caseId: string): Promise<Analyst | null>;
  saveAnalyst(a: Analyst): Promise<Analyst>;
  declareConflict(program: string, description: string): Promise<void>;
  startReview(caseId: string): Promise<void>;
  getReport(caseId: string): Promise<Report | null>;
  saveReport(r: Report): Promise<Report>;
  submitReport(caseId: string): Promise<void>;
  reviewReport(caseId: string, decision: 'approve' | 'revise', notes: string): Promise<void>;
  listReportVersions(reportId: string): Promise<ReportVersion[]>;
  markReportViewed(caseId: string): Promise<void>;
  shareReport(caseId: string, email: string): Promise<void>;
  listEvidence(caseId: string): Promise<Evidence[]>;
  addEvidence(e: Omit<Evidence, 'id' | 'created_at'>): Promise<Evidence>;
  deleteEvidence(id: string): Promise<void>;
  // Development
  listGoals(athleteId: string): Promise<Goal[]>;
  saveGoal(g: Partial<Goal> & { athlete_id: string; title: string }): Promise<Goal>;
  deleteGoal(id: string): Promise<void>;
  listProgress(goalId: string): Promise<ProgressUpdate[]>;
  addProgress(goalId: string, note: string): Promise<void>;
  // Notifications
  listNotifications(): Promise<AppNotification[]>;
  markRead(id: string | 'all'): Promise<void>;
  // Payments
  listPayments(): Promise<Payment[]>;
  refund(paymentId: string, amountCents: number): Promise<void>;
  // Admin
  adminStats(): Promise<AdminStats>;
  listProfiles(): Promise<Profile[]>;
  setRoles(userId: string, roles: Role[]): Promise<void>;
  listAuditLogs(): Promise<AuditLog[]>;
  // Privacy
  requestPrivacy(kind: 'export' | 'deletion'): Promise<void>;
  listPrivacyRequests(): Promise<PrivacyRequest[]>;
  completePrivacy(id: string): Promise<void>;
  exportMyData(): Promise<Record<string, unknown>>;
}

export class ApiError extends Error {}
