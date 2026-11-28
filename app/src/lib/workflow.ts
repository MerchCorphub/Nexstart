import type { AssessmentCase, CaseStatus, FilmSubmission, Package, QuestionnaireTemplate } from './types';

export const STATUS_LABEL: Record<CaseStatus, string> = {
  draft: 'Draft', awaiting_payment: 'Awaiting payment', awaiting_information: 'Awaiting information', submitted: 'Submitted',
  analyst_assigned: 'Analyst assigned', under_review: 'Under review', draft_report_completed: 'Draft report completed',
  quality_review: 'Quality review', revision_required: 'Revision required', report_published: 'Report published',
  completed: 'Completed', cancelled: 'Cancelled', refunded: 'Refunded',
};

export const EDITABLE_BY_ATHLETE: CaseStatus[] = ['draft', 'awaiting_payment', 'awaiting_information'];
export const OPEN_FOR_ANALYST: CaseStatus[] = ['analyst_assigned', 'under_review', 'revision_required', 'awaiting_information'];

export function ageOn(dob: string, at = new Date()): number {
  const d = new Date(dob + 'T00:00:00');
  let a = at.getFullYear() - d.getFullYear();
  const m = at.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && at.getDate() < d.getDate())) a--;
  return a;
}
export const MIN_AGE = 13;
export const ADULT_AGE = 18;

export function missingRequired(t: QuestionnaireTemplate, responses: AssessmentCase['responses']): { section: string; label: string }[] {
  const out: { section: string; label: string }[] = [];
  for (const s of t.sections) for (const q of s.questions) {
    if (!q.required) continue;
    const v = responses[q.key];
    if (v == null || (Array.isArray(v) ? v.length === 0 : String(v).trim() === '')) out.push({ section: s.title, label: q.label });
  }
  return out;
}

export function sectionProgress(t: QuestionnaireTemplate, responses: AssessmentCase['responses']) {
  return t.sections.map((s) => {
    const answered = s.questions.filter((q) => { const v = responses[q.key]; return v != null && (Array.isArray(v) ? v.length > 0 : String(v).trim() !== ''); }).length;
    return { key: s.key, title: s.title, answered, total: s.questions.length };
  });
}

export function readinessProblems(t: QuestionnaireTemplate, c: AssessmentCase, pkg: Package, films: FilmSubmission[]): string[] {
  const p: string[] = [];
  const miss = missingRequired(t, c.responses);
  if (miss.length) p.push(`${miss.length} required question${miss.length > 1 ? 's' : ''} still unanswered.`);
  if (pkg.film_games > 0 && films.length < pkg.film_games) p.push(`This package needs ${pkg.film_games} authorized full-game video${pkg.film_games > 1 ? 's' : ''} (${films.length} added).`);
  if (films.some((f) => !f.authorized)) p.push('Every video must have authorization confirmed.');
  return p;
}

export const money = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: cents % 100 ? 2 : 0 });
export const fmtDate = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—');
export const fmtDateTime = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');
