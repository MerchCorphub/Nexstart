import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Check, ClipboardList, CreditCard, Film, Gauge, Lock, Plus, Trash2, ExternalLink, Upload, Link2, CheckCircle2, Share2, BookOpen, AlertTriangle } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Alert, Badge, Card, Empty, Field, Input, Modal, NexFitMark, PageHeader, ProgressBar, Spinner, StatusBadge, StepDots, Tabs, Textarea, Toast, useAction, useLoad } from '@/components/ui';
import { QuestionnaireForm } from '@/components/questionnaire';
import { ReportView, downloadPdf, loadReportBundle } from '@/components/report';
import type { Answer, AssessmentCase, FilmSubmission, Package } from '@/lib/types';
import { EDITABLE_BY_ATHLETE, STATUS_LABEL, fmtDate, fmtDateTime, money, readinessProblems, sectionProgress } from '@/lib/workflow';
import { buildDiscovery } from '@/lib/discovery';

export function NexFitHome() {
  const { athlete, is } = useAuth();
  const { data, loading } = useLoad(async () => ({ cases: await api.listCases(), pkgs: await api.listPackages(true), athletes: is('guardian') ? await api.listAthletes() : [] }), []);
  if (loading || !data) return <Spinner />;
  const pkg = (c: AssessmentCase) => data.pkgs.find((p) => p.id === c.package_id);
  const nameOf = (id: string) => (athlete?.id === id ? null : data.athletes.find((a) => a.id === id)?.first_name);
  const active = data.cases.filter((c) => c.status !== 'cancelled');
  return (
    <div>
      <PageHeader title="NexFit" subtitle="Independent Player-Program Match Reports." action={<Link to="/app/nexfit/new" className="btn-primary"><Plus className="h-4 w-4" />New assessment</Link>} />
      <Card className="relative mb-5 overflow-hidden bg-navy p-5 text-white">
        <img src={`${import.meta.env.BASE_URL}images/ball.jpg`} alt="" className="pointer-events-none absolute right-0 top-0 h-24 opacity-50" style={{ maskImage: "radial-gradient(ellipse at 75% 30%, black 30%, transparent 70%)", WebkitMaskImage: "radial-gradient(ellipse at 75% 30%, black 30%, transparent 70%)" }} />
        <NexFitMark light className="text-2xl" /><div className="text-sm font-semibold text-slate-300">Player-Program Match Report</div>
        <div className="mt-3 text-lg font-bold text-white">Are you in the right program for your <span className="text-brand">game?</span></div>
        <p className="mt-1 text-sm text-slate-300">A qualified analyst reviews your questionnaire and full-game film, scores seven compatibility categories with evidence, and every report passes quality review before it reaches you — privately.</p>
      </Card>
      <div className="section-title mb-2">Your assessments</div>
      {active.length === 0 ? <Empty icon={<Gauge />} title="No assessments yet" action={<Link to="/app/nexfit/new" className="btn-primary">Start your first NexFit</Link>}>Start with the questionnaire — you can save and come back any time.</Empty> : (
        <div className="space-y-3">
          {active.map((c) => (
            <Link key={c.id} to={`/app/nexfit/${c.id}`} className="card flex flex-wrap items-center gap-3 p-4 transition hover:border-brand">
              <div className="rounded-xl bg-brand-light p-2.5 text-brand-dark"><Gauge className="h-5 w-5" /></div>
              <div className="min-w-0 flex-1"><div className="font-semibold text-navy">{pkg(c)?.name} <span className="font-normal muted">· {c.case_number}</span></div><div className="text-sm muted">{nameOf(c.athlete_id) && `${nameOf(c.athlete_id)} · `}Updated {fmtDateTime(c.updated_at)}</div></div>
              <StatusBadge status={c.status} />
            </Link>
          ))}
        </div>
      )}
      <Link to="/app/library" className="card mt-5 flex items-center gap-3 p-4"><BookOpen className="text-brand-dark" /><div><div className="font-semibold">Not sure what system your team runs?</div><div className="text-sm muted">Browse the basketball system library before answering Section C.</div></div></Link>
    </div>
  );
}

export function NewAssessment() {
  const { athlete, is, flags } = useAuth();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const { data, loading } = useLoad(async () => ({ sports: await api.listSports(), pkgs: await api.listPackages(), athletes: is('guardian') ? await api.listAthletes() : [], cases: await api.listCases() }), []);
  const [step, setStep] = useState(0);
  const [sport, setSport] = useState('basketball');
  const [pkgId, setPkgId] = useState<string | null>(null);
  const [forId, setForId] = useState<string>(sp.get('athlete') ?? athlete?.id ?? '');
  const act = useAction();
  useEffect(() => { if (!forId && data?.athletes[0]) setForId(data.athletes[0].id); }, [data, forId]);
  if (loading || !data) return <Spinner />;
  const pkg = data.pkgs.find((p) => p.id === pkgId);
  const sports = data.sports.filter((s) => s.active || flags.multi_sport_assessments);
  const hasPrior = data.cases.some((c) => c.athlete_id === forId && ['report_published', 'completed'].includes(c.status) && !data.pkgs.find((p) => p.id === c.package_id)?.self_assessment);
  async function create() {
    const c = await act.run(() => api.createCase(forId, pkgId!));
    if (c) nav(`/app/nexfit/${c.id}`, { replace: true });
  }
  if (is('guardian') && !athlete && data.athletes.length === 0) return <Empty title="No linked athletes">Approve your athlete's consent request first.</Empty>;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Request a NexFit assessment" back={{ to: '/app/nexfit', label: 'NexFit' }} />
      <div className="mx-auto mb-2 max-w-xs"><StepDots total={3} current={step} /></div>
      <p className="mb-5 text-center text-sm font-semibold text-brand-dark">Step {step + 1} of 3 — {['Select sport', 'Choose your assessment package', 'Review service & price'][step]}</p>
      {act.error && <div className="mb-4"><Alert kind="error">{act.error}</Alert></div>}
      {is('guardian') && !athlete && (
        <Card className="mb-4 p-4"><Field label="Assessment for"><select className="input" value={forId} onChange={(e) => setForId(e.target.value)}>{data.athletes.map((a) => <option key={a.id} value={a.id}>{a.first_name} {a.last_name}</option>)}</select></Field></Card>
      )}
      {step === 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {data.sports.map((s) => {
            const avail = sports.includes(s);
            return <button key={s.key} disabled={!avail} onClick={() => { setSport(s.key); setStep(1); }} className={`card p-5 text-left transition ${avail ? 'hover:border-brand' : 'opacity-60'} ${sport === s.key && avail ? 'ring-2 ring-brand' : ''}`}><div className="font-bold text-navy">{s.name}</div><div className="text-sm muted">{avail ? 'NexFit assessments available' : 'Coming soon'}</div></button>;
          })}
        </div>
      )}
      {step === 1 && (
        <div className="space-y-3">
          {data.pkgs.map((p) => {
            const blocked = p.code === 'reassessment' && !hasPrior;
            return (
              <button key={p.id} disabled={blocked} onClick={() => { setPkgId(p.id); setStep(2); }} className={`card w-full p-5 text-left transition ${blocked ? 'opacity-60' : 'hover:border-brand'}`}>
                <div className="flex flex-wrap items-start justify-between gap-2"><div><div className="font-bold text-navy">{p.name}</div><div className="text-sm muted">{p.description}</div></div><div className="text-xl font-extrabold text-navy">{money(p.price_cents)}</div></div>
                <div className="mt-3 flex flex-wrap gap-1.5">{p.features.map((f) => <Badge key={f}>{f}</Badge>)}{p.self_assessment && <Badge tone="amber">Self-assessment · not analyst reviewed</Badge>}</div>
                {blocked && <div className="mt-2 text-xs text-amber-700">Requires a previous published NexFit report.</div>}
              </button>
            );
          })}
          <button className="btn-ghost" onClick={() => setStep(0)}>← Back</button>
        </div>
      )}
      {step === 2 && pkg && (
        <Card className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3"><div><div className="section-title">Service</div><div className="text-xl font-bold text-navy">{pkg.name}</div></div><div className="text-2xl font-extrabold text-navy">{money(pkg.price_cents)}</div></div>
          <p className="mt-2 text-sm text-slate-600">{pkg.description}</p>
          <ul className="mt-4 space-y-2 text-sm">{pkg.features.map((f) => <li key={f} className="flex gap-2"><Check className="h-4 w-4 text-brand-dark" />{f}</li>)}</ul>
          <div className="mt-5 rounded-xl bg-mist p-4 text-sm">
            <div className="font-semibold text-navy">What happens next</div>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-slate-700">
              <li>Complete the six-section questionnaire (saves automatically).</li>
              {pkg.film_games > 0 && <li>Submit {pkg.film_games} authorized full-game video{pkg.film_games > 1 ? 's' : ''} or approved link{pkg.film_games > 1 ? 's' : ''}.</li>}
              <li>Complete checkout. You won't be charged until you submit.</li>
              {pkg.analyst_reviewed ? <li>A qualified analyst reviews your case; an administrator quality-reviews the report before you receive it.</li> : <li>Receive your self-assessment profile immediately. It is not reviewed by an analyst and does not include a compatibility score.</li>}
            </ol>
          </div>
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between"><button className="btn-ghost" onClick={() => setStep(1)}>← Change package</button><button className="btn-primary" onClick={create} disabled={act.busy}>Start questionnaire</button></div>
        </Card>
      )}
    </div>
  );
}

export function CaseView() {
  const { id = '' } = useParams();
  const { data, loading, error, reload } = useLoad(async () => {
    const c = await api.getCase(id);
    if (!c) return null;
    const [pkgs, template, films, history] = await Promise.all([api.listPackages(true), api.getTemplateById(c.template_id), api.listFilms(id), api.caseHistory(id)]);
    return { c, pkg: pkgs.find((p) => p.id === c.package_id)!, template: template!, films, history };
  }, [id]);
  if (loading) return <Spinner />;
  if (error || !data) return <Empty icon={<Lock />} title="Case unavailable">{error ?? 'This case was not found, or you are not authorized to view it.'}</Empty>;
  const { c, pkg } = data;
  const editable = EDITABLE_BY_ATHLETE.includes(c.status);
  return (
    <div>
      <PageHeader title={pkg.name} subtitle={<span className="flex flex-wrap items-center gap-2">{c.case_number} · <StatusBadge status={c.status} /></span>} back={{ to: '/app/nexfit', label: 'NexFit' }} />
      {c.status === 'awaiting_information' && <div className="mb-4"><InfoRequest c={c} onDone={reload} /></div>}
      {editable ? <CaseEditor {...data} reload={reload} /> : <CaseStatusView {...data} />}
    </div>
  );
}

function InfoRequest({ c, onDone }: { c: AssessmentCase; onDone: () => void }) {
  const act = useAction();
  return (
    <Alert kind="warn" title="Your analyst requested more information">
      <p className="mt-1">{c.info_request}</p>
      <p className="mt-1 text-xs">Update your questionnaire answers or film below, then let us know.</p>
      {act.error && <p className="mt-1 text-red-700">{act.error}</p>}
      <button className="btn-navy btn-sm mt-2" disabled={act.busy} onClick={async () => { await act.run(() => api.provideInfo(c.id)); onDone(); }}>I've provided the information</button>
    </Alert>
  );
}

type Data = { c: AssessmentCase; pkg: Package; template: NonNullable<Awaited<ReturnType<typeof api.getTemplateById>>>; films: FilmSubmission[]; history: Awaited<ReturnType<typeof api.caseHistory>> };

function CaseEditor({ c, pkg, template, films, reload }: Data & { reload: () => void }) {
  const [tab, setTab] = useState<'q' | 'film' | 'pay'>('q');
  const [responses, setResponses] = useState<Record<string, Answer>>(c.responses);
  const [saved, setSaved] = useState<'saved' | 'saving' | 'unsaved'>('saved');
  const timer = useRef<number>();
  const [toast, setToast] = useState<string | null>(null);
  const act = useAction();
  const nav = useNavigate();
  const prog = sectionProgress(template, responses);
  const answered = prog.reduce((s, p) => s + p.answered, 0), total = prog.reduce((s, p) => s + p.total, 0);
  const probs = readinessProblems(template, { ...c, responses }, pkg, films);

  function change(r: Record<string, Answer>) {
    setResponses(r); setSaved('unsaved');
    clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => { setSaved('saving'); try { await api.saveResponses(c.id, r); setSaved('saved'); } catch { setSaved('unsaved'); } }, 800);
  }
  async function saveNow() { clearTimeout(timer.current); setSaved('saving'); await act.run(() => api.saveResponses(c.id, responses)); setSaved('saved'); setToast('Draft saved — you can continue any time.'); }
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div>
      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="font-semibold">Questionnaire {answered}/{total} · Film {films.length}/{pkg.film_games}</span><span className="text-xs muted">{saved === 'saving' ? 'Saving…' : saved === 'saved' ? 'All changes saved' : 'Unsaved changes'}</span></div>
        <ProgressBar className="mt-2" value={((answered / total) * 0.7 + (pkg.film_games ? Math.min(1, films.length / pkg.film_games) : 1) * 0.3) * 100} />
      </Card>
      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'q', label: 'Questionnaire' }, ...(pkg.film_games > 0 ? [{ key: 'film' as const, label: `Game film (${films.length}/${pkg.film_games})` }] : []), { key: 'pay', label: c.status === 'awaiting_information' ? 'Status' : 'Review & pay' }]} />
      {act.error && <div className="mb-4"><Alert kind="error">{act.error}</Alert></div>}

      {tab === 'q' && <Card className="p-5 sm:p-6"><QuestionnaireForm template={template} responses={responses} onChange={change} /><div className="mt-4 border-t border-slate-100 pt-4"><button className="btn-outline w-full sm:w-auto" onClick={saveNow}>Save draft</button></div></Card>}
      {tab === 'film' && <FilmManager c={c} pkg={pkg} films={films} reload={reload} />}
      {tab === 'pay' && c.status !== 'awaiting_information' && (
        <Card className="p-5 sm:p-6">
          <h2 className="text-lg font-bold">Review & submit</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li className="flex gap-2">{answered >= total || probs.every((p) => !p.includes('question')) ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <ClipboardList className="h-5 w-5 text-slate-400" />}Questionnaire — required questions answered</li>
            {pkg.film_games > 0 && <li className="flex gap-2">{films.length >= pkg.film_games ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <Film className="h-5 w-5 text-slate-400" />}{pkg.film_games} authorized game video{pkg.film_games > 1 ? 's' : ''}</li>}
          </ul>
          {probs.length > 0 && <div className="mt-4"><Alert kind="warn">{probs.map((p) => <div key={p}>{p}</div>)}</Alert></div>}
          <div className="mt-5 flex items-center justify-between rounded-xl bg-mist p-4"><div><div className="font-semibold text-navy">{pkg.name}</div><div className="text-sm muted">{pkg.self_assessment ? 'Self-assessment' : 'Professional review'}</div></div><div className="text-2xl font-extrabold text-navy">{money(pkg.price_cents)}</div></div>
          {c.status === 'draft' && <button className="btn-primary mt-4 w-full" disabled={probs.length > 0 || act.busy} onClick={async () => { await act.run(() => api.saveResponses(c.id, responses)); const ok = await act.run(async () => { await api.submitForPayment(c.id); return true; }); if (ok) reload(); }}>Continue to checkout</button>}
          {c.status === 'awaiting_payment' && <Checkout c={c} pkg={pkg} onPaid={reload} />}
          <button className="btn-ghost mt-3 w-full text-red-600" onClick={async () => { if (confirm('Cancel this assessment request?')) { await act.run(() => api.cancelCase(c.id)); nav('/app/nexfit'); } }}>Cancel request</button>
        </Card>
      )}
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

function Checkout({ c, pkg, onPaid }: { c: AssessmentCase; pkg: Package; onPaid: () => void }) {
  const [open, setOpen] = useState(false);
  const act = useAction();
  const { flags } = useAuth();
  return (
    <>
      <button className="btn-primary mt-4 w-full" onClick={() => setOpen(true)}><CreditCard className="h-4 w-4" />Pay {money(pkg.price_cents)}</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Checkout">
        {!flags.payments_simulated ? <Alert kind="warn">Online checkout is not configured yet. Please contact support.</Alert> : <>
          <Alert kind="warn" title="Simulated checkout">Payments are simulated until production payment, security and legal review is complete. No card is collected and no money is charged.</Alert>
          <div className="mt-4 space-y-2 text-sm"><div className="flex justify-between"><span>{pkg.name}</span><span className="font-semibold">{money(pkg.price_cents)}</span></div><div className="flex justify-between border-t border-slate-100 pt-2 font-bold"><span>Total</span><span>{money(pkg.price_cents)}</span></div></div>
          {act.error && <div className="mt-3"><Alert kind="error">{act.error}</Alert></div>}
          <button className="btn-primary mt-5 w-full" disabled={act.busy} onClick={async () => { const p = await act.run(() => api.payCase(c.id)); if (p) { setOpen(false); onPaid(); } }}>{act.busy ? 'Processing…' : `Confirm simulated payment`}</button>
          <p className="mt-2 text-center text-xs muted">Production uses Stripe Checkout with verified webhooks. Card numbers are never stored by NexStart.</p>
        </>}
      </Modal>
    </>
  );
}

const BLANK_FILM = { game_date: '', opponent: '', jersey: '', position: '', minutes: '', timestamps: '', concerns: '', source: 'link' as 'link' | 'upload', url: '', authorized: false };
export function FilmManager({ c, pkg, films, reload }: { c: AssessmentCase; pkg: Package; films: FilmSubmission[]; reload: () => void }) {
  const [f, setF] = useState(BLANK_FILM);
  const [file, setFile] = useState<File | null>(null);
  const act = useAction();
  const full = films.length >= pkg.film_games;
  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (f.source === 'link' && !/^https:\/\//i.test(f.url)) return act.setError('Video links must start with https://');
    const r = await act.run(() => api.addFilm({ ...f, case_id: c.id, file_name: file?.name ?? '' }, file));
    if (r) { setF(BLANK_FILM); setFile(null); reload(); }
  }
  return (
    <div className="space-y-4">
      {films.map((v, i) => (
        <Card key={v.id} className="flex flex-wrap items-center gap-3 p-4">
          <div className="rounded-xl bg-navy p-2.5 text-brand"><Film className="h-5 w-5" /></div>
          <div className="min-w-0 flex-1 text-sm"><div className="font-semibold text-navy">Game {i + 1}: vs {v.opponent}</div><div className="muted">{fmtDate(v.game_date)} · #{v.jersey} · {v.position}{v.minutes && ` · ${v.minutes} min`} · {v.source === 'upload' ? v.file_name || 'Uploaded file' : 'External link'}</div></div>
          <Badge tone="green">Authorized</Badge>
          <button className="btn-ghost btn-sm text-red-600" aria-label="Remove video" onClick={async () => { await act.run(() => api.deleteFilm(v.id)); reload(); }}><Trash2 className="h-4 w-4" /></button>
        </Card>
      ))}
      {full ? <Alert kind="success">All {pkg.film_games} required game video{pkg.film_games > 1 ? 's' : ''} added.</Alert> : (
        <Card className="p-5 sm:p-6">
          <h2 className="font-bold">Add full-game video {films.length + 1} of {pkg.film_games}</h2>
          <form onSubmit={add} className="mt-4 space-y-4">
            {act.error && <Alert kind="error">{act.error}</Alert>}
            <div className="flex rounded-xl bg-slate-100 p-1">{(['link', 'upload'] as const).map((s) => <button type="button" key={s} onClick={() => setF({ ...f, source: s })} className={`flex flex-1 items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold ${f.source === s ? 'bg-white text-navy shadow-sm' : 'text-slate-500'}`}>{s === 'link' ? <Link2 className="h-4 w-4" /> : <Upload className="h-4 w-4" />}{s === 'link' ? 'Video link' : 'Upload file'}</button>)}</div>
            {f.source === 'link' ? <Field label="Approved video link" hint="Hudl, YouTube (unlisted), Vimeo or similar. Must be https." required><Input type="url" required value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></Field>
              : <Field label="Video file" hint={api.mode === 'demo' ? 'Demo mode keeps the file in this browser session only.' : 'Stored in private storage; analysts get time-limited access.'} required><input type="file" accept="video/*" required className="input py-2" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>}
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Game date" required><Input type="date" required value={f.game_date} onChange={(e) => setF({ ...f, game_date: e.target.value })} /></Field>
              <Field label="Opponent" required><Input required value={f.opponent} onChange={(e) => setF({ ...f, opponent: e.target.value })} /></Field>
              <Field label="Jersey number" required><Input required value={f.jersey} onChange={(e) => setF({ ...f, jersey: e.target.value })} /></Field>
              <Field label="Position played" required><Input required value={f.position} onChange={(e) => setF({ ...f, position: e.target.value })} /></Field>
              <Field label="Minutes played" hint="If known"><Input value={f.minutes} onChange={(e) => setF({ ...f, minutes: e.target.value })} /></Field>
            </div>
            <Field label="Relevant game timestamps" hint="e.g. 4:10 back-door cut; 12:45 pick-and-roll"><Textarea value={f.timestamps} onChange={(e) => setF({ ...f, timestamps: e.target.value })} /></Field>
            <Field label="Your concerns about this game"><Textarea value={f.concerns} onChange={(e) => setF({ ...f, concerns: e.target.value })} /></Field>
            <label className="flex gap-3 rounded-xl border border-brand/40 bg-brand-light/40 p-3 text-sm"><input type="checkbox" required className="mt-0.5 h-4 w-4 accent-[#F49A32]" checked={f.authorized} onChange={(e) => setF({ ...f, authorized: e.target.checked })} /><span>I confirm that I, or my parent/guardian, am authorized to submit this footage to NexStart for professional evaluation.</span></label>
            <button className="btn-primary w-full" disabled={act.busy}>{act.busy ? 'Adding…' : 'Add video'}</button>
          </form>
        </Card>
      )}
    </div>
  );
}

function CaseStatusView({ c, pkg, template, films, history }: Data) {
  const [tab, setTab] = useState<'status' | 'answers' | 'film'>('status');
  const done = ['report_published', 'completed'].includes(c.status);
  const steps = pkg.self_assessment ? ['submitted', 'completed'] : ['submitted', 'analyst_assigned', 'under_review', 'quality_review', 'report_published'];
  const reached = new Set(history.map((h) => h.to_status));
  return (
    <div>
      {done && pkg.analyst_reviewed && (
        <Card className="mb-4 flex flex-wrap items-center gap-4 border-brand p-5"><div className="rounded-xl bg-brand p-3 text-navy"><Gauge /></div><div className="flex-1"><div className="font-bold text-navy">Your NexFit report is ready</div><div className="text-sm muted">Private to you{c.purchaser_id !== c.athlete_id ? ' and your guardian' : ''}.</div></div><Link to={`/app/nexfit/${c.id}/report`} className="btn-primary">View report</Link></Card>
      )}
      {done && pkg.self_assessment && <DiscoveryResults c={c} />}
      {!pkg.self_assessment || !done ? null : <div className="h-4" />}
      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'status', label: 'Status' }, { key: 'answers', label: 'My answers' }, ...(films.length ? [{ key: 'film' as const, label: 'Film' }] : [])]} />
      {tab === 'status' && (
        <Card className="p-5">
          {!['cancelled', 'refunded'].includes(c.status) && (
            <ol className="mb-6 grid gap-2 sm:grid-cols-5">{steps.map((s) => <li key={s} className={`rounded-xl px-3 py-2 text-center text-xs font-semibold ${reached.has(s as never) ? 'bg-navy text-white' : 'bg-slate-100 text-slate-500'}`}>{STATUS_LABEL[s as keyof typeof STATUS_LABEL]}</li>)}</ol>
          )}
          <div className="section-title mb-2">Status history</div>
          <ol className="relative space-y-3 border-l-2 border-slate-200 pl-5">
            {[...history].reverse().map((h) => <li key={h.id}><span className="absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full bg-brand" /><div className="text-sm font-semibold text-navy">{STATUS_LABEL[h.to_status]}</div><div className="text-xs muted">{fmtDateTime(h.at)}</div></li>)}
          </ol>
        </Card>
      )}
      {tab === 'answers' && <Card className="p-5"><QuestionnaireForm template={template} responses={c.responses} readOnly /></Card>}
      {tab === 'film' && <div className="space-y-3">{films.map((f, i) => <FilmCard key={f.id} f={f} n={i + 1} />)}</div>}
    </div>
  );
}

export function FilmCard({ f, n }: { f: FilmSubmission; n: number }) {
  const [url, setUrl] = useState<string | null>(null);
  const act = useAction();
  return (
    <Card className="p-4 text-sm">
      <div className="font-semibold text-navy">Game {n}: vs {f.opponent}</div>
      <div className="muted">{fmtDate(f.game_date)} · #{f.jersey} · {f.position}{f.minutes && ` · ${f.minutes} min`}</div>
      {f.timestamps && <p className="mt-2"><span className="font-semibold">Timestamps:</span> {f.timestamps}</p>}
      {f.concerns && <p className="mt-1"><span className="font-semibold">Concerns:</span> {f.concerns}</p>}
      <button className="btn-outline btn-sm mt-3" disabled={act.busy} onClick={async () => { const u = await act.run(() => api.filmUrl(f)); if (u) { setUrl(u); if (f.source === 'link') window.open(u, '_blank', 'noopener'); } }}><ExternalLink className="h-4 w-4" />{f.source === 'link' ? 'Open link' : 'Play video'}</button>
      {act.error && <p className="mt-1 text-red-600">{act.error}</p>}
      {url && f.source === 'upload' && <video src={url} controls className="mt-3 w-full rounded-xl bg-black" />}
    </Card>
  );
}

function DiscoveryResults({ c }: { c: AssessmentCase }) {
  const { data } = useLoad(() => api.listLibrary(c.sport), [c.sport]);
  if (!data) return <Spinner />;
  const d = buildDiscovery(c, data);
  return (
    <div className="mb-4 space-y-4">
      <Alert kind="warn" title="Self-assessment">NexFit Discovery is built only from your own answers. It is not an independently reviewed film evaluation and does not include a compatibility score or recommendation. For a professional assessment, choose Program Match or Advanced.</Alert>
      <Card className="p-5">
        <div className="section-title">Preliminary playing style profile</div>
        <div className="mt-1 text-xl font-bold text-navy">{d.headline}</div>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">{d.traits.map((t) => <div key={t.label}><dt className="section-title">{t.label}</dt><dd>{t.value}</dd></div>)}</dl>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 text-sm"><div className="rounded-xl bg-emerald-50 p-3"><div className="font-semibold">Strengths you named</div><p>{d.strengths}</p></div><div className="rounded-xl bg-amber-50 p-3"><div className="font-semibold">Areas you want to improve</div><p>{d.improve}</p></div></div>
      </Card>
      <Card className="p-5">
        <div className="section-title">Educational system recommendations</div>
        <p className="mt-1 text-sm muted">Systems worth learning about based on the traits you described. These are for education only — not a judgement of your current program.</p>
        <div className="mt-3 space-y-2">{d.suggestions.map((s) => <div key={s.entry.id} className="rounded-xl bg-mist p-3 text-sm"><div className="flex items-center gap-2 font-semibold text-navy">{s.entry.name}<Badge>{s.entry.kind}</Badge></div><p className="mt-1">{s.entry.description}</p><p className="mt-1 text-xs muted">{s.reason}</p></div>)}</div>
      </Card>
      <Card className="p-5"><div className="section-title">Questions to consider</div><ul className="mt-2 space-y-2 text-sm">{d.questionsToConsider.map((q) => <li key={q} className="flex gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-brand-dark" />{q}</li>)}</ul><Link to="/app/nexfit/new" className="btn-primary btn-sm mt-4">Get a professional Program Match</Link></Card>
    </div>
  );
}

export function ReportPage() {
  const { id = '' } = useParams();
  const { profile } = useAuth();
  const { data, loading } = useLoad(() => loadReportBundle(id), [id]);
  const [share, setShare] = useState(false);
  const [email, setEmail] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const act = useAction();
  useEffect(() => { if (data) api.markReportViewed(id).catch(() => {}); }, [data, id]);
  if (loading) return <Spinner />;
  if (!data) return <Empty icon={<Lock />} title="Report not available">Reports become visible here only after quality review and publication.</Empty>;
  const canShare = profile?.id === data.kase.athlete_id ? !data.athlete.is_minor : true;
  return (
    <div>
      <PageHeader title="NexFit report" back={{ to: `/app/nexfit/${id}`, label: 'Case' }} action={<button className="btn-outline" onClick={() => setShare(true)}><Share2 className="h-4 w-4" />Share</button>} />
      <ReportView b={data} onDownload={() => downloadPdf(data)} />
      <Modal open={share} onClose={() => setShare(false)} title="Share this report">
        {!canShare ? <Alert kind="info">Because you're under 18, your guardian must authorize sharing. Ask them to share it from their account.</Alert> : <>
          <p className="text-sm text-slate-600">Reports are private. Sharing records your authorization for the person below to receive this report. You can download the PDF and send it yourself.</p>
          {data.report.shared_with.length > 0 && <p className="mt-2 text-sm">Authorized: {data.report.shared_with.join(', ')}</p>}
          {act.error && <div className="mt-3"><Alert kind="error">{act.error}</Alert></div>}
          <form className="mt-4 space-y-3" onSubmit={async (e) => { e.preventDefault(); const ok = await act.run(async () => { await api.shareReport(id, email); return true; }); if (ok) { setShare(false); setEmail(''); setToast('Sharing authorization recorded'); } }}>
            <Input type="email" required placeholder="Recipient email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button className="btn-primary w-full" disabled={act.busy}>Authorize sharing</button>
          </form>
        </>}
      </Modal>
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}
