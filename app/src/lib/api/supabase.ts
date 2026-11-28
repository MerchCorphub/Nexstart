// Supabase implementation of the API. All authorization is enforced by Row Level Security and
// SECURITY DEFINER functions in supabase/migrations — this file only maps rows to domain types.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Api, AdminStats } from './contract';
import { ApiError } from './contract';
import type {
  Analyst, AssessmentCase, Athlete, CategoryScore, Criterion, FeatureFlags, FilmSubmission, Goal, GuardianConsent, Package, Profile,
  QuestionnaireTemplate, QSection, Report, Role, Sport, SystemEntry, WeightVersion,
} from '../types';

export function makeSupabaseApi(url: string, key: string): Api {
  const sb: SupabaseClient = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ok = (r: { data: any; error: { message: string } | null }): any => { if (r.error) throw new ApiError(clean(r.error.message)); return r.data ?? null; };
  const clean = (m: string) => m.replace(/^.*?ERROR:\s*/, '');
  const rpc = async <T = unknown,>(fn: string, args: Record<string, unknown> = {}) => ok(await sb.rpc(fn, args)) as T;
  const uid = async () => { const { data } = await sb.auth.getUser(); if (!data.user) throw new ApiError('Please sign in.'); return data.user.id; };

  async function profile(id: string): Promise<Profile | null> {
    const p = ok(await sb.from('profiles').select('*').eq('id', id).maybeSingle());
    if (!p) return null;
    const roles = ok(await sb.from('user_roles').select('role').eq('user_id', id)) as { role: Role }[];
    return { id: p.id, email: p.email, full_name: p.full_name, created_at: p.created_at, roles: roles.map((r) => r.role) };
  }
  async function athleteRow(a: any): Promise<Athlete> {
    const [sports, th] = await Promise.all([
      sb.from('athlete_sports').select('sport_key,is_primary').eq('athlete_id', a.id),
      sb.from('athlete_team_history').select('*').eq('athlete_id', a.id).order('created_at'),
    ]);
    return {
      ...a, secondary_sports: (sports.data ?? []).filter((s: any) => !s.is_primary).map((s: any) => s.sport_key),
      team_history: (th.data ?? []).map((t: any) => ({ id: t.id, team: t.team_name, season: t.season, level: t.level, verified: t.verified })),
    };
  }
  const caseRow = async (c: any): Promise<AssessmentCase> => {
    const r = await sb.from('questionnaire_responses').select('answers').eq('case_id', c.id).maybeSingle();
    return { ...c, responses: r.data?.answers ?? {} };
  };
  function templateFrom(t: any, qs: any[]): QuestionnaireTemplate {
    const sections: QSection[] = [];
    for (const q of qs.sort((a, b) => a.section_sort - b.section_sort || a.sort - b.sort)) {
      let s = sections.find((x) => x.key === q.section_key);
      if (!s) { s = { key: q.section_key, title: q.section_title, description: q.section_description, questions: [] }; sections.push(s); }
      s.questions.push({ key: q.key, label: q.label, type: q.type, options: q.options, allowNotSure: q.allow_not_sure, required: q.required, help: q.help });
    }
    return { id: t.id, sport: t.sport, name: t.name, version: t.version, active: t.active, sections };
  }
  const wvRow = (w: any): WeightVersion => ({ ...w, min_coverage: Number(w.min_coverage) });
  async function reportFrom(r: any): Promise<Report> {
    const [scores, reviews] = await Promise.all([
      sb.from('evaluation_scores').select('*').eq('report_id', r.id),
      sb.from('report_reviews').select('notes').eq('report_id', r.id).order('at', { ascending: false }).limit(1),
    ]);
    return {
      ...r, overall: r.overall == null ? null : Number(r.overall), coverage: Number(r.coverage),
      scores: (scores.data ?? []).map((s: any): CategoryScore => ({ key: s.criterion_key, score: s.score == null ? null : Number(s.score), not_assessed: s.not_assessed, confidence: s.confidence, notes: s.notes, criteria_used: s.criteria_used })),
      reviewer_notes: reviews.data?.[0]?.notes ?? '',
    };
  }

  const api: Api = {
    mode: 'supabase',
    async getSession() { const { data } = await sb.auth.getSession(); return data.session ? profile(data.session.user.id) : null; },
    async signIn(email, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new ApiError(error.message === 'Email not confirmed' ? 'Please confirm your email address first.' : 'Email or password is incorrect.');
      return (await profile(data.user.id))!;
    },
    async signOut() { await sb.auth.signOut(); },
    onAuthChange(cb) { const { data } = sb.auth.onAuthStateChange(() => cb()); return () => data.subscription.unsubscribe(); },
    async registerAthlete(i) {
      const { email, password, guardian, ...m } = i;
      const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}${import.meta.env.BASE_URL}login`, data: {
        account_kind: 'athlete', full_name: `${m.first_name} ${m.last_name}`.trim(), ...m, grad_year: m.grad_year ?? '',
        guardian_name: guardian?.name ?? '', guardian_email: guardian?.email ?? '', guardian_relationship: guardian?.relationship ?? '' } } });
      if (error) throw new ApiError(clean(error.message));
      const adultAge = new Date(); adultAge.setFullYear(adultAge.getFullYear() - 18);
      return { needsEmailConfirm: !data.session, pendingConsent: new Date(i.dob) > adultAge };
    },
    async registerGuardian(i) {
      const { data, error } = await sb.auth.signUp({ email: i.email, password: i.password, options: { emailRedirectTo: `${location.origin}${import.meta.env.BASE_URL}guardian`, data: { account_kind: 'guardian', full_name: i.full_name } } });
      if (error) throw new ApiError(clean(error.message));
      return { needsEmailConfirm: !data.session };
    },

    async getConsentByToken(token) { const r = await rpc<any>('get_consent_public', { p_id: token }); return r ? { consent: { ...r.consent, token }, athlete_first_name: r.athlete_first_name } : null; },
    async approveConsent(token) { await rpc('approve_guardian_consent', { p_id: token }); },
    async revokeConsent(id) { await rpc('revoke_guardian_consent', { p_id: id }); },
    async listConsents() { const rows = ok(await sb.from('guardian_consents').select('*').order('requested_at', { ascending: false })) as any[]; return rows.map((c) => ({ ...c, token: c.id })) as GuardianConsent[]; },
    async requestConsent(athleteId, g) { const id = await rpc<string>('request_guardian_consent', { p_athlete: athleteId, p_name: g.name, p_email: g.email, p_relationship: g.relationship }); return ok(await sb.from('guardian_consents').select('*').eq('id', id).single()) as GuardianConsent; },

    async getMyAthlete() { const id = await uid(); const a = ok(await sb.from('athletes').select('*').eq('id', id).maybeSingle()); return a ? athleteRow(a) : null; },
    async getAthlete(id) { const a = ok(await sb.from('athletes').select('*').eq('id', id).maybeSingle()); return a ? athleteRow(a) : null; },
    async listAthletes() { const me = await uid(); const rows = ok(await sb.from('athletes').select('*').neq('id', me).order('created_at', { ascending: false })) as any[]; return Promise.all(rows.map(athleteRow)); },
    async updateAthlete(id, patch) {
      const { team_history, secondary_sports, ...cols } = patch;
      delete (cols as any).id; delete (cols as any).created_at;
      if (Object.keys(cols).length) ok(await sb.from('athletes').update(cols).eq('id', id));
      if (team_history) {
        const existing = ok(await sb.from('athlete_team_history').select('id').eq('athlete_id', id)) as { id: string }[];
        const keep = new Set(team_history.map((t) => t.id));
        const del = existing.filter((e) => !keep.has(e.id)).map((e) => e.id);
        if (del.length) ok(await sb.from('athlete_team_history').delete().in('id', del));
        for (const t of team_history) {
          const row = { athlete_id: id, team_name: t.team, season: t.season, level: t.level };
          if (existing.some((e) => e.id === t.id)) ok(await sb.from('athlete_team_history').update(row).eq('id', t.id));
          else ok(await sb.from('athlete_team_history').insert(row));
        }
      }
      if (secondary_sports) {
        ok(await sb.from('athlete_sports').delete().eq('athlete_id', id).eq('is_primary', false));
        if (secondary_sports.length) ok(await sb.from('athlete_sports').insert(secondary_sports.map((s) => ({ athlete_id: id, sport_key: s, is_primary: false }))));
      }
      return (await api.getAthlete(id))!;
    },

    async listSports() {
      const [s, p] = await Promise.all([sb.from('sports').select('*').order('created_at'), sb.from('positions').select('*').order('sort')]);
      return ok(s).map((x: any): Sport => ({ ...x, positions: (p.data ?? []).filter((y: any) => y.sport_key === x.key).map((y: any) => y.name) }));
    },
    async saveSport(s) {
      ok(await sb.from('sports').upsert({ key: s.key, name: s.name, active: s.active ?? false, levels: s.levels ?? [] }, { onConflict: 'key' }));
      if (s.positions) {
        ok(await sb.from('positions').delete().eq('sport_key', s.key));
        if (s.positions.length) ok(await sb.from('positions').insert(s.positions.map((name, sort) => ({ sport_key: s.key, name, sort }))));
      }
      return (await api.listSports()).find((x) => x.key === s.key)!;
    },
    async listPackages(all) { let q = sb.from('assessment_packages').select('*').order('sort'); if (!all) q = q.eq('active', true); return ok(await q) as Package[]; },
    async savePackage(p) { const { id, ...rest } = p; const r = id ? await sb.from('assessment_packages').update(rest).eq('id', id).select().single() : await sb.from('assessment_packages').insert(rest).select().single(); return ok(r) as Package; },
    async getTemplate(sport) {
      const t = ok(await sb.from('questionnaire_templates').select('*').eq('sport', sport).eq('active', true).order('version', { ascending: false }).limit(1).maybeSingle());
      return t ? api.getTemplateById(t.id) : null;
    },
    async getTemplateById(id) {
      const [t, q] = await Promise.all([sb.from('questionnaire_templates').select('*').eq('id', id).maybeSingle(), sb.from('questionnaire_questions').select('*').eq('template_id', id)]);
      return ok(t) ? templateFrom(t.data, ok(q)) : null;
    },
    async saveTemplate(t) { const id = await rpc<string>('publish_questionnaire', { p_sport: t.sport, p_name: t.name, p_sections: t.sections }); return (await api.getTemplateById(id))!; },
    async listCriteria(sport) { return ok(await sb.from('evaluation_criteria').select('*').eq('sport', sport).order('sort')) as Criterion[]; },
    async saveCriteria(sport, list) {
      ok(await sb.from('evaluation_criteria').delete().eq('sport', sport).not('key', 'in', `(${list.map((c) => `"${c.key}"`).join(',') || '""'})`));
      ok(await sb.from('evaluation_criteria').upsert(list.map(({ key, label, description, guidance, sort }) => ({ sport, key, label, description, guidance, sort })), { onConflict: 'sport,key' }));
    },
    async getActiveWeights(sport) { const w = ok(await sb.from('scoring_weight_versions').select('*').eq('sport', sport).eq('active', true).maybeSingle()); return w ? wvRow(w) : null; },
    async getWeightVersion(id) { const w = ok(await sb.from('scoring_weight_versions').select('*').eq('id', id).maybeSingle()); return w ? wvRow(w) : null; },
    async listWeightVersions(sport) { return (ok(await sb.from('scoring_weight_versions').select('*').eq('sport', sport).order('version', { ascending: false })) as any[]).map(wvRow); },
    async publishWeights(sport, weights, classifications, min_coverage) { const id = await rpc<string>('publish_weights', { p_sport: sport, p_weights: weights, p_classes: classifications, p_min_coverage: min_coverage }); return (await api.getWeightVersion(id))!; },
    async listLibrary(sport) { let q = sb.from('system_library').select('*').order('kind').order('name'); if (sport) q = q.eq('sport', sport); return ok(await q) as SystemEntry[]; },
    async saveLibraryEntry(e) { const { id, ...rest } = e; return ok(id ? await sb.from('system_library').update(rest).eq('id', id).select().single() : await sb.from('system_library').insert(rest).select().single()) as SystemEntry; },
    async deleteLibraryEntry(id) { ok(await sb.from('system_library').delete().eq('id', id)); },
    async getFlags() { const rows = ok(await sb.from('feature_flags').select('key,enabled')) as { key: string; enabled: boolean }[]; return Object.fromEntries(rows.map((r) => [r.key, r.enabled])) as FeatureFlags; },
    async setFlag(k, v) { ok(await sb.from('feature_flags').update({ enabled: v, updated_at: new Date().toISOString() }).eq('key', k)); },

    async listCases() { const rows = ok(await sb.from('assessment_cases').select('*').order('created_at', { ascending: false })) as any[]; return Promise.all(rows.map(caseRow)); },
    async getCase(id) { const c = ok(await sb.from('assessment_cases').select('*').eq('id', id).maybeSingle()); return c ? caseRow(c) : null; },
    async createCase(athleteId, packageId) { const c = await rpc<any>('create_assessment_case', { p_athlete: athleteId, p_package: packageId }); return caseRow(c); },
    async saveResponses(caseId, responses) { const r = ok(await sb.from('questionnaire_responses').update({ answers: responses }).eq('case_id', caseId).select('case_id')); if (!r.length) throw new ApiError('This questionnaire can no longer be edited.'); },
    async submitForPayment(caseId) { await rpc('submit_case_for_payment', { p_case: caseId }); },
    async payCase(caseId) { return rpc('simulate_payment', { p_case: caseId }); },
    async caseHistory(caseId) { return ok(await sb.from('case_status_history').select('*').eq('case_id', caseId).order('seq')); },
    async listFilms(caseId) { return ok(await sb.from('film_submissions').select('*').eq('case_id', caseId).order('created_at')); },
    async addFilm(f, file) {
      const c = await api.getCase(f.case_id); if (!c) throw new ApiError('Case not found.');
      let storage_path = '';
      if (f.source === 'upload') {
        if (!file) throw new ApiError('Choose a video file to upload.');
        storage_path = `${f.case_id}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]/g, '_')}`;
        ok(await sb.storage.from('films').upload(storage_path, file, { contentType: file.type, upsert: false }));
      }
      return ok(await sb.from('film_submissions').insert({ ...f, game_date: f.game_date || null, athlete_id: c.athlete_id, storage_path, file_name: file?.name ?? '', url: f.source === 'link' ? f.url : '' }).select().single()) as FilmSubmission;
    },
    async deleteFilm(id) {
      const f = ok(await sb.from('film_submissions').select('*').eq('id', id).maybeSingle()) as FilmSubmission | null;
      ok(await sb.from('film_submissions').delete().eq('id', id));
      if (f?.storage_path) await sb.storage.from('films').remove([f.storage_path]);
    },
    async filmUrl(f) {
      if (f.source === 'link') return f.url;
      const { data, error } = await sb.storage.from('films').createSignedUrl(f.storage_path, 60 * 30); // 30-minute access
      if (error) throw new ApiError(error.message);
      return data.signedUrl;
    },
    async cancelCase(caseId) { await rpc('cancel_case', { p_case: caseId }); },
    async assignAnalyst(caseId, analystId) { await rpc('assign_analyst', { p_case: caseId, p_analyst: analystId }); },
    async requestInfo(caseId, message) { await rpc('request_case_info', { p_case: caseId, p_message: message }); },
    async provideInfo(caseId) { await rpc('provide_case_info', { p_case: caseId }); },
    async setCaseStatus(caseId, status, note) { await rpc('admin_set_case_status', { p_case: caseId, p_status: status, p_note: note }); },

    async listAnalysts() {
      const [a, q, c] = await Promise.all([sb.from('analysts').select('*').order('display_name'), sb.from('analyst_qualifications').select('*'), sb.from('analyst_conflicts').select('*')]);
      return ok(a).map((x: any): Analyst => ({ ...x, qualifications: (q.data ?? []).filter((y: any) => y.analyst_id === x.id).map((y: any) => y.title), conflicts: (c.data ?? []).filter((y: any) => y.analyst_id === x.id).map((y: any) => ({ id: y.id, program: y.program, description: y.description, at: y.declared_at })) }));
    },
    async getCaseAnalyst(caseId) {
      const c = await api.getCase(caseId); if (!c?.analyst_id) return null;
      const a = ok(await sb.from('analysts').select('*').eq('id', c.analyst_id).maybeSingle()); if (!a) return null;
      const q = await sb.from('analyst_qualifications').select('title').eq('analyst_id', a.id);
      return { ...a, qualifications: (q.data ?? []).map((x: any) => x.title), conflicts: [] } as Analyst;
    },
    async getMyAnalyst() { const id = await uid(); return (await api.listAnalysts()).find((a) => a.id === id) ?? null; },
    async saveAnalyst(a) { await rpc('upsert_analyst', { p: a }); return (await api.listAnalysts()).find((x) => x.id === a.id) ?? a; },
    async declareConflict(program, description) { await rpc('declare_conflict', { p_program: program, p_description: description }); },
    async startReview(caseId) { await rpc('start_review', { p_case: caseId }); },
    async getReport(caseId) { const r = ok(await sb.from('assessment_reports').select('*').eq('case_id', caseId).maybeSingle()); return r ? reportFrom(r) : null; },
    async saveReport(r) {
      await rpc('save_report_draft', { p_case: r.case_id, p_report: { weight_version_id: r.weight_version_id, recommendations: r.recommendations, sections: r.sections, film_eval: r.film_eval, scores: r.scores } });
      return (await api.getReport(r.case_id))!;
    },
    async submitReport(caseId) { await rpc('submit_report', { p_case: caseId }); },
    async reviewReport(caseId, decision, notes) { await rpc('review_report', { p_case: caseId, p_decision: decision, p_notes: notes }); },
    async listReportVersions(reportId) { return ok(await sb.from('report_versions').select('*').eq('report_id', reportId).order('version', { ascending: false })); },
    async markReportViewed(caseId) { await rpc('mark_report_viewed', { p_case: caseId }); },
    async shareReport(caseId, email) { await rpc('share_report', { p_case: caseId, p_email: email }); },
    async listEvidence(caseId) { return ok(await sb.from('evaluation_evidence').select('*').eq('case_id', caseId).order('created_at')); },
    async addEvidence(e) { return ok(await sb.from('evaluation_evidence').insert({ ...e, created_by: await uid() }).select().single()); },
    async deleteEvidence(id) { ok(await sb.from('evaluation_evidence').delete().eq('id', id)); },

    async listGoals(athleteId) { return ok(await sb.from('development_goals').select('*').eq('athlete_id', athleteId).order('created_at', { ascending: false })) as Goal[]; },
    async saveGoal(g) { const row = { ...g, target_date: g.target_date || null }; return ok(g.id ? await sb.from('development_goals').update(row).eq('id', g.id).select().single() : await sb.from('development_goals').insert(row).select().single()) as Goal; },
    async deleteGoal(id) { ok(await sb.from('development_goals').delete().eq('id', id)); },
    async listProgress(goalId) { return ok(await sb.from('progress_updates').select('*').eq('goal_id', goalId).order('at', { ascending: false })); },
    async addProgress(goalId, note) { ok(await sb.from('progress_updates').insert({ goal_id: goalId, note, author_id: await uid() })); },

    async listNotifications() { return ok(await sb.from('notifications').select('id,user_id,title,body,link,read,at').order('at', { ascending: false }).limit(100)); },
    async markRead(id) { let q = sb.from('notifications').update({ read: true }).eq('user_id', await uid()); if (id !== 'all') q = q.eq('id', id); ok(await q); },
    async listPayments() { return ok(await sb.from('payments').select('*').order('at', { ascending: false })); },
    async refund(paymentId, amount) { await rpc('refund_payment', { p_payment: paymentId, p_amount: amount }); },

    async adminStats() { return rpc<AdminStats>('admin_stats'); },
    async listProfiles() {
      const [p, r] = await Promise.all([sb.from('profiles').select('*').order('created_at', { ascending: false }), sb.from('user_roles').select('*')]);
      return ok(p).map((x: any): Profile => ({ ...x, roles: (r.data ?? []).filter((y: any) => y.user_id === x.id).map((y: any) => y.role) }));
    },
    async setRoles(userId, roles) { await rpc('set_user_roles', { p_user: userId, p_roles: roles }); },
    async listAuditLogs() { return ok(await sb.from('audit_logs').select('*').order('at', { ascending: false }).limit(500)); },
    async requestPrivacy(kind) { ok(await sb.from('privacy_requests').insert({ user_id: await uid(), kind })); },
    async listPrivacyRequests() { return ok(await sb.from('privacy_requests').select('*').order('at', { ascending: false })); },
    async completePrivacy(id) { ok(await sb.from('privacy_requests').update({ status: 'completed' }).eq('id', id)); },
    async exportMyData() { return rpc('export_my_data'); },
  };
  return api;
}
