import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, Calculator, Inbox, Lock, Plus, Send, Trash2, ShieldCheck, Clock } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Alert, Badge, Card, Empty, Field, Input, Modal, PageHeader, Select, Spinner, StatusBadge, Tabs, Textarea, Toast, useAction, useLoad } from '@/components/ui';
import { QuestionnaireForm } from '@/components/questionnaire';
import { ReportView } from '@/components/report';
import { FilmCard } from '../athlete/NexFit';
import type { AssessmentCase, Athlete, CategoryScore, Confidence, RecCategory, Report } from '@/lib/types';
import { FILM_AREAS, RECOMMENDATIONS, REPORT_TEXT_SECTIONS } from '@/lib/types';
import { computeOverall, scoringProblems } from '@/lib/scoring';
import { STATUS_LABEL, fmtDate, fmtDateTime } from '@/lib/workflow';

function useAssigned() {
  const { profile } = useAuth();
  return useLoad(async () => {
    const cases = (await api.listCases()).filter((c) => c.analyst_id === profile!.id);
    const athletes: Record<string, Athlete | null> = {};
    await Promise.all([...new Set(cases.map((c) => c.athlete_id))].map(async (id) => { athletes[id] = await api.getAthlete(id); }));
    const pkgs = await api.listPackages(true);
    return { cases, athletes, pkgs };
  }, [profile?.id]);
}

function CaseRow({ c, a, pkg }: { c: AssessmentCase; a: Athlete | null; pkg?: string }) {
  return (
    <Link to={`/analyst/case/${c.id}`} className="card flex flex-wrap items-center gap-3 p-4 transition hover:border-brand">
      <div className="min-w-0 flex-1"><div className="font-semibold text-navy">{c.case_number} · {a ? `${a.first_name} ${a.last_name}` : 'Athlete'}</div><div className="text-sm muted">{pkg} · {a?.primary_position} · {a?.level} · updated {fmtDateTime(c.updated_at)}</div></div>
      <StatusBadge status={c.status} />
    </Link>
  );
}

export function AnalystQueue() {
  const { data, loading } = useAssigned();
  const { data: me } = useLoad(() => api.getMyAnalyst(), []);
  if (loading || !data) return <Spinner />;
  const groups: [string, AssessmentCase['status'][]][] = [['New cases', ['analyst_assigned']], ['Cases in progress', ['under_review', 'revision_required']], ['Pending information', ['awaiting_information']], ['In quality review', ['quality_review', 'draft_report_completed']]];
  const pkg = (c: AssessmentCase) => data.pkgs.find((p) => p.id === c.package_id)?.name;
  return (
    <div>
      <PageHeader title="Assigned assessment queue" subtitle="You can only access cases assigned to you." />
      {me && !me.approved && <div className="mb-4"><Alert kind="warn">Your analyst profile is awaiting administrator approval. You won't receive assignments until approved.</Alert></div>}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">{groups.map(([l, s]) => <Card key={l} className="p-4"><div className="text-xs muted">{l}</div><div className="text-2xl font-bold text-navy">{data.cases.filter((c) => s.includes(c.status)).length}</div></Card>)}</div>
      {groups.map(([l, s]) => { const list = data.cases.filter((c) => s.includes(c.status)); return list.length ? <section key={l} className="mb-5"><div className="section-title mb-2">{l}</div><div className="space-y-2">{list.map((c) => <CaseRow key={c.id} c={c} a={data.athletes[c.athlete_id]} pkg={pkg(c)} />)}</div></section> : null; })}
      {data.cases.filter((c) => groups.some(([, s]) => s.includes(c.status))).length === 0 && <Empty icon={<Inbox />} title="No open cases">New assignments will appear here and in your notifications.</Empty>}
    </div>
  );
}

export function AnalystHistory() {
  const { data, loading } = useAssigned();
  if (loading || !data) return <Spinner />;
  const list = data.cases.filter((c) => ['report_published', 'completed'].includes(c.status));
  return <div><PageHeader title="Completed assessment history" />{list.length ? <div className="space-y-2">{list.map((c) => <CaseRow key={c.id} c={c} a={data.athletes[c.athlete_id]} pkg={data.pkgs.find((p) => p.id === c.package_id)?.name} />)}</div> : <Empty title="No completed assessments yet" />}</div>;
}

const emptyReport = (c: AssessmentCase, wvId: string, keys: string[]): Report => ({
  id: '', case_id: c.id, analyst_id: '', version: 0, status: 'draft', weight_version_id: wvId, overall: null, coverage: 0, classification: null,
  scores: keys.map((key) => ({ key, score: null, not_assessed: false, confidence: null, notes: '', criteria_used: '' })), recommendations: [],
  sections: { purpose: "Evaluate whether the current program, playing system, assigned role and development environment align with the athlete's abilities and goals.", limitations: 'Based on the submitted game film and athlete-reported questionnaire. Not a scientifically validated prediction of future athletic success.' },
  film_eval: Object.fromEntries(FILM_AREAS.map((a) => [a, { observation: '', interpretation: '' }])), reviewer_notes: '', shared_with: [], submitted_at: null, published_at: null, updated_at: '',
});

export function AnalystCase() {
  const { id = '' } = useParams();
  const { data, loading, error, reload } = useLoad(async () => {
    const c = await api.getCase(id);
    if (!c) return null;
    const [athlete, template, films, criteria, history, existing, pkgs, evidence] = await Promise.all([
      api.getAthlete(c.athlete_id), api.getTemplateById(c.template_id), api.listFilms(id), api.listCriteria(c.sport), api.caseHistory(id), api.getReport(id), api.listPackages(true), api.listEvidence(id),
    ]);
    const wv = existing ? await api.getWeightVersion(existing.weight_version_id) : await api.getActiveWeights(c.sport);
    return { c, athlete: athlete!, template: template!, films, criteria, history, existing, wv: wv!, pkg: pkgs.find((p) => p.id === c.package_id)!, evidence };
  }, [id]);
  const [tab, setTab] = useState<'q' | 'film' | 'score' | 'report' | 'preview' | 'history'>('q');
  const [r, setR] = useState<Report | null>(null);
  const [dirty, setDirty] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [infoMsg, setInfoMsg] = useState('');
  const act = useAction();
  useEffect(() => { if (data) { setR(data.existing ? { ...emptyReport(data.c, data.wv.id, Object.keys(data.wv.weights)), ...data.existing, film_eval: { ...emptyReport(data.c, '', []).film_eval, ...data.existing.film_eval }, scores: Object.keys(data.wv.weights).map((k) => data.existing!.scores.find((s) => s.key === k) ?? { key: k, score: null, not_assessed: false, confidence: null, notes: '', criteria_used: '' }) } : emptyReport(data.c, data.wv.id, Object.keys(data.wv.weights))); setDirty(false); } }, [data]);
  const live = useMemo(() => (r && data ? computeOverall(r.scores, data.wv) : null), [r, data]);
  if (loading) return <Spinner />;
  if (error || !data) return <Empty icon={<Lock />} title="Case not available">{error ?? 'Analysts can only access cases assigned to them.'}</Empty>;
  if (!r || !live) return <Spinner />;
  const { c, athlete, template, films, criteria, wv, history, evidence } = data;
  const editable = ['under_review', 'revision_required'].includes(c.status);
  const upd = (p: Partial<Report>) => { setR({ ...r, ...p }); setDirty(true); };
  const updScore = (key: string, p: Partial<CategoryScore>) => upd({ scores: r.scores.map((s) => (s.key === key ? { ...s, ...p } : s)) });
  const problems = [...scoringProblems(r.scores, wv), ...(r.recommendations.length ? [] : ['Choose at least one recommendation category.']), ...(['findings', 'next_steps', 'limitations'] as const).filter((k) => !r.sections[k]?.trim()).map((k) => `Complete the "${k.replace('_', ' ')}" section.`)];
  async function save() { const out = await act.run(() => api.saveReport(r!)); if (out) { setDirty(false); setToast('Draft saved'); } return !!out; }
  async function submit() { if (!(await save())) return; const ok = await act.run(async () => { await api.submitReport(c.id); return true; }); if (ok) { setToast('Submitted for quality review'); reload(); } }

  return (
    <div>
      <PageHeader title={`Case ${c.case_number}`} back={{ to: '/analyst', label: 'Queue' }} subtitle={<span className="flex flex-wrap items-center gap-2">{athlete.first_name} {athlete.last_name} · {athlete.primary_position} · {athlete.level} · {data.pkg.name} <StatusBadge status={c.status} /></span>}
        action={<div className="flex flex-wrap gap-2">
          {c.status === 'analyst_assigned' && <button className="btn-primary" onClick={async () => { await act.run(() => api.startReview(c.id)); reload(); }}>Start review</button>}
          {editable && <><button className="btn-outline" onClick={() => setInfoOpen(true)}>Request information</button><button className="btn-navy" onClick={save} disabled={act.busy || !dirty}>{dirty ? 'Save draft' : 'Saved'}</button></>}
        </div>} />
      {act.error && <div className="mb-4"><Alert kind="error">{act.error}</Alert></div>}
      {c.status === 'revision_required' && r.reviewer_notes && <div className="mb-4"><Alert kind="warn" title="Revision requested by quality review">{r.reviewer_notes}</Alert></div>}
      {['quality_review', 'draft_report_completed'].includes(c.status) && <div className="mb-4"><Alert kind="info">Report submitted and locked for quality review.</Alert></div>}
      {c.status === 'awaiting_information' && <div className="mb-4"><Alert kind="info" title="Waiting on athlete">{c.info_request}</Alert></div>}
      <div className="lg:grid lg:grid-cols-[1fr,280px] lg:gap-5">
        <div className="min-w-0">
          <Tabs value={tab} onChange={setTab} tabs={[{ key: 'q', label: 'Questionnaire' }, { key: 'film', label: 'Video & evidence' }, { key: 'score', label: 'Scoring' }, { key: 'report', label: 'Recommendations & report' }, { key: 'preview', label: 'Draft preview' }, { key: 'history', label: 'History' }]} />
          {tab === 'q' && <Card className="p-5"><Alert kind="info">Athlete-reported information. Treat as context, not verified fact.</Alert><div className="mt-4"><QuestionnaireForm template={template} responses={c.responses} readOnly /></div></Card>}
          {tab === 'film' && (
            <div className="space-y-4">
              <div className="grid gap-3 md:grid-cols-2">{films.map((f, i) => <FilmCard key={f.id} f={f} n={i + 1} />)}</div>
              <EvidencePanel caseId={c.id} films={films} criteria={criteria} evidence={evidence} editable={editable} onChange={reload} />
              <Card className="p-5">
                <h2 className="font-bold">Film evaluation by area</h2>
                <p className="text-sm muted">Keep observations (what happened, with timestamps) separate from interpretations (what it means).</p>
                <div className="mt-4 space-y-4">{FILM_AREAS.map((area) => (
                  <div key={area} className="rounded-xl bg-mist p-3">
                    <div className="mb-2 font-semibold text-navy">{area}</div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Textarea disabled={!editable} aria-label={`${area} observation`} placeholder="Observation (e.g. 12:42 drove baseline, kicked to corner)" value={r.film_eval[area]?.observation ?? ''} onChange={(e) => upd({ film_eval: { ...r.film_eval, [area]: { ...r.film_eval[area], observation: e.target.value } } })} />
                      <Textarea disabled={!editable} aria-label={`${area} interpretation`} placeholder="Analyst interpretation" value={r.film_eval[area]?.interpretation ?? ''} onChange={(e) => upd({ film_eval: { ...r.film_eval, [area]: { ...r.film_eval[area], interpretation: e.target.value } } })} />
                    </div>
                  </div>
                ))}</div>
              </Card>
            </div>
          )}
          {tab === 'score' && (
            <div className="space-y-3">
              {criteria.map((cr) => { const s = r.scores.find((x) => x.key === cr.key)!; return (
                <Card key={cr.key} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2"><div><div className="font-bold text-navy">{cr.label} <span className="font-normal muted">· weight {wv.weights[cr.key]}%</span></div><div className="text-sm muted">{cr.description}</div></div>
                    <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" disabled={!editable} className="h-4 w-4 accent-[#F49A32]" checked={s.not_assessed} onChange={(e) => updScore(cr.key, { not_assessed: e.target.checked, score: e.target.checked ? null : s.score, confidence: e.target.checked ? null : s.confidence })} />Not assessed — insufficient evidence</label></div>
                  <p className="mt-2 rounded-lg bg-mist px-3 py-2 text-xs text-slate-600"><span className="font-semibold">Criteria:</span> {cr.guidance}</p>
                  {!s.not_assessed && <div className="mt-3 grid items-end gap-3 sm:grid-cols-[1fr,90px,170px]">
                    <input type="range" min={0} max={100} disabled={!editable} value={s.score ?? 0} onChange={(e) => updScore(cr.key, { score: Number(e.target.value) })} className="w-full accent-[#F49A32]" aria-label={`${cr.label} score slider`} />
                    <Input type="number" min={0} max={100} disabled={!editable} value={s.score ?? ''} onChange={(e) => updScore(cr.key, { score: e.target.value === '' ? null : Math.max(0, Math.min(100, Number(e.target.value))) })} aria-label={`${cr.label} score`} />
                    <Select disabled={!editable} placeholder="Confidence…" value={s.confidence ?? ''} onChange={(e) => updScore(cr.key, { confidence: (e.target.value || null) as Confidence | null })} options={[{ value: 'high', label: 'High' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' }]} aria-label={`${cr.label} confidence`} />
                  </div>}
                  <div className="mt-3"><Textarea disabled={!editable} placeholder={s.not_assessed ? 'Explain why this category could not be assessed' : 'Supporting notes and evidence (reference timestamps)'} value={s.notes} onChange={(e) => updScore(cr.key, { notes: e.target.value })} aria-label={`${cr.label} notes`} /></div>
                </Card>); })}
            </div>
          )}
          {tab === 'report' && (
            <div className="space-y-4">
              <Card className="p-5">
                <h2 className="font-bold">Recommendation builder</h2><p className="text-sm muted">Select all that apply. EXPLORE is never an instruction to transfer.</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">{(Object.keys(RECOMMENDATIONS) as RecCategory[]).map((k) => { const on = r.recommendations.includes(k); return (
                  <label key={k} className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${on ? 'border-brand bg-brand-light/40' : 'border-slate-200'}`}><input type="checkbox" disabled={!editable} className="mt-1 h-4 w-4 accent-[#F49A32]" checked={on} onChange={() => upd({ recommendations: on ? r.recommendations.filter((x) => x !== k) : [...r.recommendations, k] })} /><span><span className="font-bold text-navy">{k}</span><span className="block text-sm text-slate-600">{RECOMMENDATIONS[k]}</span></span></label>); })}</div>
              </Card>
              <Card className="space-y-4 p-5">{REPORT_TEXT_SECTIONS.map(([k, label]) => <Field key={k} label={label} required={['findings', 'next_steps', 'limitations'].includes(k)}><Textarea rows={k === 'findings' || k === 'action_plan' ? 5 : 3} disabled={!editable} value={r.sections[k] ?? ''} onChange={(e) => upd({ sections: { ...r.sections, [k]: e.target.value } })} /></Field>)}</Card>
            </div>
          )}
          {tab === 'preview' && <ReportView staff b={{ report: r, kase: c, athlete, pkg: data.pkg, criteria, wv, analyst: null, films }} />}
          {tab === 'history' && <Card className="p-5"><ol className="space-y-2">{history.map((h) => <li key={h.id} className="flex justify-between gap-3 text-sm"><span><span className="font-semibold">{STATUS_LABEL[h.to_status]}</span>{h.note && <span className="muted"> — {h.note}</span>}</span><span className="shrink-0 muted">{fmtDateTime(h.at)}</span></li>)}</ol></Card>}
        </div>
        <aside className="mt-5 lg:mt-0">
          <div className="space-y-4 lg:sticky lg:top-5">
            <Card className="p-5">
              <div className="flex items-center gap-2 section-title"><Calculator className="h-4 w-4" />Scoring calculator</div>
              <div className="mt-2 text-4xl font-extrabold text-navy">{live.overall ?? '—'}</div>
              <div className="font-semibold text-brand-dark">{live.classification ?? (live.insufficient ? 'Insufficient evidence' : '')}</div>
              <div className="mt-1 text-xs muted">Coverage {live.coverage}% · minimum {wv.min_coverage}% · weights v{wv.version}</div>
              <div className="mt-3 space-y-1">{criteria.map((cr) => { const s = r.scores.find((x) => x.key === cr.key); return <div key={cr.key} className="flex justify-between text-xs"><span className="truncate pr-2">{cr.label}</span><span className="font-semibold">{s?.not_assessed ? 'N/A' : s?.score ?? '—'}</span></div>; })}</div>
            </Card>
            {editable && (
              <Card className="p-5">
                <div className="section-title">Submit for quality review</div>
                {problems.length ? <ul className="mt-2 space-y-1 text-xs text-amber-800">{problems.slice(0, 6).map((p) => <li key={p} className="flex gap-1.5"><AlertTriangle className="h-3.5 w-3.5 shrink-0" />{p}</li>)}{problems.length > 6 && <li>+{problems.length - 6} more</li>}</ul> : <p className="mt-2 text-sm text-emerald-700">Ready to submit.</p>}
                <button className="btn-primary mt-3 w-full" disabled={problems.length > 0 || act.busy} onClick={submit}><Send className="h-4 w-4" />Submit draft report</button>
              </Card>
            )}
          </div>
        </aside>
      </div>
      <Modal open={infoOpen} onClose={() => setInfoOpen(false)} title="Request missing information">
        <p className="text-sm muted">The athlete is notified (without case details) and can update their questionnaire or film.</p>
        <Textarea className="mt-3" rows={4} value={infoMsg} onChange={(e) => setInfoMsg(e.target.value)} placeholder="e.g. Please add timestamps for your minutes at point guard." />
        <button className="btn-primary mt-3 w-full" disabled={!infoMsg.trim() || act.busy} onClick={async () => { if (dirty) await save(); await act.run(() => api.requestInfo(c.id, infoMsg)); setInfoOpen(false); setInfoMsg(''); reload(); }}>Send request</button>
      </Modal>
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

function EvidencePanel({ caseId, films, criteria, evidence, editable, onChange }: { caseId: string; films: { id: string; opponent: string }[]; criteria: { key: string; label: string }[]; evidence: Awaited<ReturnType<typeof api.listEvidence>>; editable: boolean; onChange: () => void }) {
  const [e, setE] = useState({ film_id: films[0]?.id ?? '', category_key: criteria[0]?.key ?? '', timestamp: '', kind: 'observation' as 'observation' | 'interpretation', text: '' });
  const act = useAction();
  return (
    <Card className="p-5">
      <h2 className="font-bold">Evidence & timestamps</h2>
      <div className="mt-3 space-y-2">{evidence.length === 0 && <p className="text-sm muted">No evidence logged yet.</p>}{evidence.map((x) => (
        <div key={x.id} className="flex items-start gap-2 rounded-xl bg-mist p-3 text-sm">
          <span className="chip bg-navy font-mono text-white">{x.timestamp || '—'}</span>
          <span className="flex-1"><Badge tone={x.kind === 'observation' ? 'slate' : 'orange'}>{x.kind}</Badge> <span className="text-xs muted">{criteria.find((c) => c.key === x.category_key)?.label}</span><span className="block">{x.text}</span></span>
          {editable && <button className="text-red-600" aria-label="Delete evidence" onClick={async () => { await api.deleteEvidence(x.id); onChange(); }}><Trash2 className="h-4 w-4" /></button>}
        </div>
      ))}</div>
      {editable && <form className="mt-4 grid gap-2 sm:grid-cols-2" onSubmit={async (ev) => { ev.preventDefault(); const r = await act.run(() => api.addEvidence({ ...e, case_id: caseId, film_id: e.film_id || null })); if (r) { setE({ ...e, timestamp: '', text: '' }); onChange(); } }}>
        {act.error && <div className="sm:col-span-2"><Alert kind="error">{act.error}</Alert></div>}
        <Select value={e.film_id} onChange={(x) => setE({ ...e, film_id: x.target.value })} options={films.map((f, i) => ({ value: f.id, label: `Game ${i + 1} vs ${f.opponent}` }))} placeholder="Game…" aria-label="Game" />
        <Select value={e.category_key} onChange={(x) => setE({ ...e, category_key: x.target.value })} options={criteria.map((c) => ({ value: c.key, label: c.label }))} aria-label="Category" />
        <Input placeholder="Timestamp (e.g. 12:42)" value={e.timestamp} onChange={(x) => setE({ ...e, timestamp: x.target.value })} />
        <Select value={e.kind} onChange={(x) => setE({ ...e, kind: x.target.value as 'observation' })} options={[{ value: 'observation', label: 'Observation' }, { value: 'interpretation', label: 'Interpretation' }]} aria-label="Kind" />
        <Textarea className="sm:col-span-2" required placeholder="What you saw / what it means" value={e.text} onChange={(x) => setE({ ...e, text: x.target.value })} />
        <button className="btn-navy sm:col-span-2" disabled={act.busy}><Plus className="h-4 w-4" />Add evidence</button>
      </form>}
    </Card>
  );
}

export function AnalystProfile() {
  const { profile } = useAuth();
  const { data, loading, reload } = useLoad(() => api.getMyAnalyst(), []);
  const { data: sports } = useLoad(() => api.listSports(), []);
  const [a, setA] = useState(data);
  const [conf, setConf] = useState({ program: '', description: '' });
  const [toast, setToast] = useState<string | null>(null);
  const act = useAction();
  useEffect(() => setA(data ?? (profile ? { id: profile.id, display_name: profile.full_name, credentials: '', bio: '', sports: [], qualifications: [], approved: false, conflicts: [] } : null)), [data, profile]);
  if (loading || !a) return <Spinner />;
  return (
    <div className="space-y-4">
      <PageHeader title="Analyst profile" subtitle={a.approved ? <span className="flex items-center gap-1 text-emerald-700"><ShieldCheck className="h-4 w-4" />Approved analyst</span> : <span className="flex items-center gap-1 text-amber-700"><Clock className="h-4 w-4" />Awaiting approval</span>} />
      {act.error && <Alert kind="error">{act.error}</Alert>}
      <Card className="space-y-4 p-5">
        <Field label="Display name"><Input value={a.display_name} onChange={(e) => setA({ ...a, display_name: e.target.value })} /></Field>
        <Field label="Credentials" hint="Shown on published reports."><Textarea value={a.credentials} onChange={(e) => setA({ ...a, credentials: e.target.value })} /></Field>
        <Field label="Bio"><Textarea value={a.bio} onChange={(e) => setA({ ...a, bio: e.target.value })} /></Field>
        <Field label="Sport expertise"><div className="flex flex-wrap gap-2">{(sports ?? []).map((s) => { const on = a.sports.includes(s.key); return <button type="button" key={s.key} onClick={() => setA({ ...a, sports: on ? a.sports.filter((x) => x !== s.key) : [...a.sports, s.key] })} className={`chip px-3 py-1.5 text-sm ${on ? 'bg-navy text-white' : 'bg-slate-100'}`}>{s.name}</button>; })}</div></Field>
        <Field label="Qualifications" hint="One per line."><Textarea value={a.qualifications.join('\n')} onChange={(e) => setA({ ...a, qualifications: e.target.value.split('\n').map((x) => x.trim()).filter(Boolean) })} /></Field>
        <button className="btn-primary" disabled={act.busy} onClick={async () => { const r = await act.run(() => api.saveAnalyst(a)); if (r) { setToast('Profile saved'); reload(); } }}>Save profile</button>
      </Card>
      <Card className="p-5">
        <h2 className="font-bold">Conflict-of-interest declarations</h2>
        <p className="text-sm muted">Disclose any relationship with a program (coaching, employment, family, financial). You won't be assigned cases involving these programs.</p>
        <div className="mt-3 space-y-2">{a.conflicts.map((c) => <div key={c.id} className="rounded-xl bg-mist p-3 text-sm"><div className="font-semibold">{c.program}</div><div className="muted">{c.description} · declared {fmtDate(c.at)}</div></div>)}</div>
        <form className="mt-3 grid gap-2" onSubmit={async (e) => { e.preventDefault(); const ok = await act.run(async () => { await api.declareConflict(conf.program, conf.description); return true; }); if (ok) { setConf({ program: '', description: '' }); reload(); } }}>
          <Input required placeholder="Program / team name" value={conf.program} onChange={(e) => setConf({ ...conf, program: e.target.value })} />
          <Input placeholder="Nature of the relationship" value={conf.description} onChange={(e) => setConf({ ...conf, description: e.target.value })} />
          <button className="btn-navy">Declare conflict</button>
        </form>
      </Card>
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}
