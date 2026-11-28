import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2, ShieldCheck, Clock, UserRound, Users } from 'lucide-react';
import { api } from '@/lib/api';
import { DEMO_PASSWORD, resetDemo } from '@/lib/api/demo';
import { homeFor, useAuth } from '@/lib/auth';
import { Alert, Card, Field, Input, Logo, Select, Spinner, Textarea, useAction, useLoad, StepDots } from '@/components/ui';
import { ADULT_AGE, MIN_AGE, ageOn } from '@/lib/workflow';
import type { RegisterAthleteInput } from '@/lib/api/contract';

function AuthCard({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-[calc(100vh-4rem)] items-start justify-center bg-mist px-4 py-10">
      <div className="w-full max-w-md">
        <Card className="p-6 sm:p-8"><h1 className="text-2xl font-bold">{title}</h1>{subtitle && <p className="mt-1 text-sm muted">{subtitle}</p>}<div className="mt-6">{children}</div></Card>
      </div>
    </main>
  );
}

const DEMO_ACCOUNTS = [
  ['Athlete (adult, published report)', 'jordan@demo.nexstart.app'], ['Athlete (paid case, unassigned)', 'tyler@demo.nexstart.app'],
  ['Minor athlete (pending consent)', 'maya@demo.nexstart.app'], ['Parent / guardian', 'parent@demo.nexstart.app'],
  ['Analyst (assigned cases)', 'analyst@demo.nexstart.app'], ['Analyst (no assignments)', 'analyst2@demo.nexstart.app'],
  ['Administrator', 'admin@demo.nexstart.app'], ['Super administrator', 'super@demo.nexstart.app'],
];

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, run } = useAction();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const { refresh } = useAuth();
  async function go(e?: FormEvent, em = email, pw = password) {
    e?.preventDefault();
    const p = await run(() => api.signIn(em, pw));
    if (p) { await refresh(); nav(sp.get('next') || homeFor(p), { replace: true }); }
  }
  return (
    <AuthCard title="Log in" subtitle="Welcome back to NexStart.">
      <form onSubmit={go} className="space-y-4">
        {error && <Alert kind="error">{error}</Alert>}
        <Field label="Email"><Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password"><Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Log in'}</button>
      </form>
      <p className="mt-5 text-center text-sm">New athlete? <Link to="/register" className="font-semibold text-brand-dark">Create a free profile</Link><br />Parent or guardian? <Link to="/guardian/register" className="font-semibold text-brand-dark">Create a guardian account</Link></p>
      {api.mode === 'demo' && (
        <div className="mt-6 rounded-xl bg-mist p-4">
          <div className="text-sm font-semibold text-navy">Demo accounts</div>
          <p className="mb-2 text-xs muted">Fictional data. Password for all: <code className="font-mono">{DEMO_PASSWORD}</code></p>
          <div className="grid gap-1.5">
            {DEMO_ACCOUNTS.map(([l, e]) => <button key={e} type="button" className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-left text-sm hover:ring-1 hover:ring-brand" onClick={() => go(undefined, e, DEMO_PASSWORD)}><span className="font-medium">{l}</span><span className="text-xs muted">{e.split('@')[0]}</span></button>)}
          </div>
          <button type="button" className="mt-3 text-xs font-semibold text-slate-500 underline" onClick={() => { resetDemo(); location.reload(); }}>Reset demo data</button>
        </div>
      )}
    </AuthCard>
  );
}

const COUNTRIES = ['United States', 'Canada', 'Mexico', 'United Kingdom', 'Australia', 'Nigeria', 'Philippines', 'Other'];
const REGIONS = ['Northeast', 'Southeast', 'Midwest', 'Southwest', 'West', 'Outside the U.S.'];

export function Register() {
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const { refresh } = useAuth();
  const { data: sports } = useLoad(() => api.listSports(), []);
  const [step, setStep] = useState(0);
  const [f, setF] = useState<RegisterAthleteInput & { confirm: string; agree: boolean }>({
    email: '', password: '', confirm: '', first_name: '', last_name: '', dob: '', country: 'United States', region: '', primary_sport: 'basketball', secondary_sports: [],
    level: '', primary_position: '', secondary_position: '', grad_year: null, current_team: '', goals: '', guardian: { name: '', email: '', relationship: 'Parent' }, agree: false,
  });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const { busy, error, run, setError } = useAction();
  const [result, setResult] = useState<{ needsEmailConfirm: boolean; pendingConsent: boolean } | null>(null);
  const age = f.dob ? ageOn(f.dob) : null;
  const minor = age != null && age < ADULT_AGE;
  const sport = sports?.find((s) => s.key === f.primary_sport);
  const steps = ['Eligibility', 'Account', 'Your sport', minor ? 'Guardian & goals' : 'Goals'];

  function next(e: FormEvent) {
    e.preventDefault(); setError(null);
    if (step === 0) {
      if (age == null || isNaN(age)) return setError('Enter your date of birth.');
      if (age < MIN_AGE) return setError(`NexStart currently supports athletes age ${MIN_AGE} and older. We haven't stored any of your information.`);
    }
    if (step === 1 && f.password !== f.confirm) return setError('Passwords do not match.');
    if (step === 1 && f.password.length < 8) return setError('Use at least 8 characters for your password.');
    if (step < 3) return setStep(step + 1);
    submit();
  }
  async function submit() {
    if (minor && f.guardian?.email.trim().toLowerCase() === f.email.trim().toLowerCase()) return setError('Your guardian must use a different email address than yours.');
    const { confirm: _c, agree: _a, ...input } = f;
    const r = await run(() => api.registerAthlete({ ...input, guardian: minor ? input.guardian : undefined }));
    if (r) { setResult(r); await refresh(); if (!r.needsEmailConfirm && !r.pendingConsent) nav(sp.get('next') || '/app', { replace: true }); }
  }

  if (result) return (
    <AuthCard title={result.pendingConsent ? 'Almost there' : 'Check your email'}>
      <div className="space-y-4 text-sm">
        {result.needsEmailConfirm && <Alert kind="info" title="Confirm your email">We sent a confirmation link to {f.email}. Open it to finish creating your account.</Alert>}
        {result.pendingConsent && <Alert kind="warn" title="Guardian consent required">Because you're under 18, your account stays inactive until {f.guardian?.name || 'your guardian'} creates a NexStart guardian account with <strong>{f.guardian?.email}</strong> and approves your request.</Alert>}
        <Link to={result.pendingConsent && !result.needsEmailConfirm ? '/pending-consent' : '/login'} className="btn-primary w-full">Continue</Link>
      </div>
    </AuthCard>
  );

  return (
    <AuthCard title="Create your free NexID" subtitle="Your athletic identity, owned by you.">
      {step === 0 && (
        <div className="mb-5 grid gap-2">
          <div className="flex items-center gap-3 rounded-xl border-2 border-brand bg-brand-light/40 p-3"><UserRound className="h-7 w-7 text-brand-dark" /><div className="flex-1"><div className="font-bold text-navy">Athlete</div><div className="text-xs muted">I am a player creating my NexID</div></div><CheckCircle2 className="h-5 w-5 text-brand" /></div>
          <Link to="/guardian/register" className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 hover:border-brand"><Users className="h-7 w-7 text-slate-500" /><div><div className="font-bold text-navy">Parent / Guardian</div><div className="text-xs muted">I'm registering for or approving a student-athlete</div></div></Link>
        </div>
      )}
      <div className="mb-5"><p className="mb-2 text-center text-sm font-semibold text-brand-dark">Step {step + 1} of 4 — {steps[step]}</p><div className="mx-auto max-w-[240px]"><StepDots total={4} current={step} /></div></div>
      <form onSubmit={next} className="space-y-4">
        {error && <Alert kind="error">{error}</Alert>}
        {step === 0 && <>
          <p className="text-sm muted">We check age eligibility first, before collecting anything else.</p>
          <Field label="Date of birth" required><Input type="date" required value={f.dob} max={new Date().toISOString().slice(0, 10)} onChange={(e) => set({ dob: e.target.value })} /></Field>
          <Field label="Country" required><Select required options={COUNTRIES} value={f.country} onChange={(e) => set({ country: e.target.value })} /></Field>
          <Field label="General region" hint="We never ask for or display precise locations." required><Select required options={REGIONS} value={f.region} onChange={(e) => set({ region: e.target.value })} /></Field>
          {minor && age! >= MIN_AGE && <Alert kind="info">Athletes under 18 need a parent or guardian to approve their account. We'll ask for their email in the last step.</Alert>}
        </>}
        {step === 1 && <>
          <div className="grid grid-cols-2 gap-3"><Field label="First name" required><Input required autoComplete="given-name" value={f.first_name} onChange={(e) => set({ first_name: e.target.value })} /></Field><Field label="Last name" required><Input required autoComplete="family-name" value={f.last_name} onChange={(e) => set({ last_name: e.target.value })} /></Field></div>
          <Field label="Email" required><Input type="email" required autoComplete="email" value={f.email} onChange={(e) => set({ email: e.target.value })} /></Field>
          <Field label="Password" hint="At least 8 characters." required><Input type="password" required autoComplete="new-password" value={f.password} onChange={(e) => set({ password: e.target.value })} /></Field>
          <Field label="Confirm password" required><Input type="password" required autoComplete="new-password" value={f.confirm} onChange={(e) => set({ confirm: e.target.value })} /></Field>
        </>}
        {step === 2 && <>
          <Field label="Primary sport" required><Select required value={f.primary_sport} onChange={(e) => set({ primary_sport: e.target.value, primary_position: '', secondary_position: '', level: '' })} options={(sports ?? []).map((s) => ({ value: s.key, label: s.name + (s.active ? '' : ' (profile only)') }))} /></Field>
          <Field label="Secondary sports" hint="Optional">
            <div className="flex flex-wrap gap-2">{(sports ?? []).filter((s) => s.key !== f.primary_sport).map((s) => { const on = f.secondary_sports.includes(s.key); return <button type="button" key={s.key} onClick={() => set({ secondary_sports: on ? f.secondary_sports.filter((x) => x !== s.key) : [...f.secondary_sports, s.key] })} className={`chip px-3 py-1.5 text-sm ${on ? 'bg-navy text-white' : 'bg-slate-100'}`}>{s.name}</button>; })}</div>
          </Field>
          <Field label="Current competition level" required><Select required options={sport?.levels ?? []} value={f.level} onChange={(e) => set({ level: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Primary position" required><Select required options={sport?.positions ?? []} value={f.primary_position} onChange={(e) => set({ primary_position: e.target.value })} /></Field>
            <Field label="Secondary position"><Select options={sport?.positions ?? []} placeholder="None" value={f.secondary_position} onChange={(e) => set({ secondary_position: e.target.value })} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Graduation year" hint="If applicable"><Input type="number" min={2020} max={2040} value={f.grad_year ?? ''} onChange={(e) => set({ grad_year: e.target.value ? Number(e.target.value) : null })} /></Field>
            <Field label="Current team or program"><Input value={f.current_team} onChange={(e) => set({ current_team: e.target.value })} /></Field>
          </div>
        </>}
        {step === 3 && <>
          {minor && <div className="space-y-3 rounded-xl border border-brand/30 bg-brand-light/40 p-4">
            <div className="flex items-center gap-2 font-semibold text-navy"><ShieldCheck className="h-4 w-4" />Parent or guardian</div>
            <Field label="Guardian full name" required><Input required value={f.guardian!.name} onChange={(e) => set({ guardian: { ...f.guardian!, name: e.target.value } })} /></Field>
            <Field label="Guardian email" required hint="They must create a guardian account with this email to approve you."><Input type="email" required value={f.guardian!.email} onChange={(e) => set({ guardian: { ...f.guardian!, email: e.target.value } })} /></Field>
            <Field label="Relationship" required><Select required options={['Parent', 'Legal guardian', 'Other authorized adult']} value={f.guardian!.relationship} onChange={(e) => set({ guardian: { ...f.guardian!, relationship: e.target.value } })} /></Field>
          </div>}
          <Field label="Athletic development goals"><Textarea value={f.goals} onChange={(e) => set({ goals: e.target.value })} placeholder="e.g. Earn a starting role, improve my jump shot…" /></Field>
          <label className="flex gap-3 text-sm"><input type="checkbox" required className="mt-1 h-4 w-4 accent-[#F49A32]" checked={f.agree} onChange={(e) => set({ agree: e.target.checked })} /><span>I agree to the <Link to="/terms" target="_blank" className="font-semibold text-brand-dark">Terms of service</Link> and have read the <Link to="/privacy" target="_blank" className="font-semibold text-brand-dark">Privacy policy</Link>{minor && <> and <Link to="/youth-safety" target="_blank" className="font-semibold text-brand-dark">Youth safety policy</Link></>}.</span></label>
        </>}
        <div className="flex gap-3 pt-1">
          {step > 0 && <button type="button" className="btn-outline flex-1" onClick={() => { setError(null); setStep(step - 1); }}>Back</button>}
          <button className="btn-primary flex-1" disabled={busy}>{step < 3 ? 'Continue' : busy ? 'Creating…' : 'Create profile'}</button>
        </div>
      </form>
      <p className="mt-5 text-center text-sm">Already have an account? <Link to="/login" className="font-semibold text-brand-dark">Log in</Link></p>
    </AuthCard>
  );
}

export function GuardianRegister() {
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const { refresh } = useAuth();
  const [f, setF] = useState({ full_name: '', email: '', password: '' });
  const { busy, error, run } = useAction();
  const [confirmEmail, setConfirmEmail] = useState(false);
  async function go(e: FormEvent) {
    e.preventDefault();
    const r = await run(() => api.registerGuardian(f));
    if (!r) return;
    if (r.needsEmailConfirm) setConfirmEmail(true); else { await refresh(); nav(sp.get('next') || '/guardian', { replace: true }); }
  }
  if (confirmEmail) return <AuthCard title="Check your email"><Alert kind="info">Confirm {f.email}, then log in to review consent requests.</Alert></AuthCard>;
  return (
    <AuthCard title="Parent & guardian account" subtitle="Approve and manage your athlete's NexStart account.">
      <form onSubmit={go} className="space-y-4">
        {error && <Alert kind="error">{error}</Alert>}
        <Field label="Full name" required><Input required value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></Field>
        <Field label="Email" hint="Use the email your athlete entered for you." required><Input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Password" required><Input type="password" minLength={8} required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        <button className="btn-primary w-full" disabled={busy}>Create guardian account</button>
      </form>
    </AuthCard>
  );
}

export function ConsentPage() {
  const { token = '' } = useParams();
  const { profile, is, refresh } = useAuth();
  const { data, loading, error } = useLoad(() => (profile ? api.getConsentByToken(token) : Promise.resolve(null)), [token, profile?.id]);
  const act = useAction();
  const [done, setDone] = useState(false);
  if (!profile) return (
    <AuthCard title="Guardian consent" subtitle="An athlete has asked you to approve their NexStart account.">
      <p className="text-sm">Sign in, or create a guardian account using the email address the athlete provided.</p>
      <div className="mt-5 grid gap-2"><Link className="btn-primary" to={`/guardian/register?next=/consent/${token}`}>Create guardian account</Link><Link className="btn-outline" to={`/login?next=/consent/${token}`}>Log in</Link></div>
    </AuthCard>
  );
  if (loading) return <Spinner />;
  if (done) return <AuthCard title="Consent recorded"><Alert kind="success">Thank you. The athlete's account is now active and linked to yours.</Alert><Link to="/guardian" className="btn-primary mt-4 w-full">Go to guardian home</Link></AuthCard>;
  if (error || !data) return <AuthCard title="Consent request"><Alert kind="error">This consent request was not found, or it was sent to a different email address than the one you're signed in with.</Alert></AuthCard>;
  const c = data.consent;
  return (
    <AuthCard title={`Approve ${data.athlete_first_name}'s account`} subtitle={`Requested ${new Date(c.requested_at).toLocaleDateString()} · ${c.relationship}`}>
      {c.status !== 'pending' ? <Alert kind="info">This request is already {c.status}.</Alert> : !is('guardian') ? <Alert kind="warn">You're signed in with an account that is not a guardian account.</Alert> : (
        <div className="space-y-4 text-sm">
          <p>By approving, you confirm that you are {data.athlete_first_name}'s parent or legal guardian and consent to their use of NexStart under our <Link to="/youth-safety" className="font-semibold text-brand-dark">Youth safety policy</Link>. You'll be able to:</p>
          <ul className="space-y-1.5">{['Manage their account and privacy settings', 'Purchase and view authorized NexFit assessments', 'Authorize any report sharing', 'Revoke consent at any time'].map((x) => <li key={x} className="flex gap-2"><CheckCircle2 className="h-4 w-4 text-brand-dark" />{x}</li>)}</ul>
          {act.error && <Alert kind="error">{act.error}</Alert>}
          <button className="btn-primary w-full" disabled={act.busy} onClick={async () => { const ok = await act.run(async () => { await api.approveConsent(token); return true; }); if (ok) { await refresh(); setDone(true); } }}>I approve</button>
        </div>
      )}
    </AuthCard>
  );
}

export function PendingConsent() {
  const { athlete, refresh } = useAuth();
  const nav = useNavigate();
  const { data: consents, reload } = useLoad(() => api.listConsents(), []);
  const [g, setG] = useState({ name: '', email: '', relationship: 'Parent' });
  const act = useAction();
  useEffect(() => { if (athlete?.status === 'active') nav('/app', { replace: true }); }, [athlete, nav]);
  const pending = (consents ?? []).filter((c) => c.status === 'pending');
  return (
    <main className="min-h-screen bg-mist px-4 py-10">
      <div className="mx-auto max-w-md space-y-4">
        <Logo />
        <Card className="p-6">
          <div className="flex items-center gap-3"><div className="rounded-xl bg-amber-100 p-2.5 text-amber-700"><Clock /></div><h1 className="text-xl font-bold">Waiting for guardian consent</h1></div>
          <p className="mt-3 text-sm text-slate-600">Hi {athlete?.first_name}. Your NexStart account will activate once a parent or guardian approves it. Until then, assessments, film uploads and profile sharing are locked.</p>
          {pending.map((c) => <div key={c.id} className="mt-4 rounded-xl bg-mist p-3 text-sm"><div className="font-semibold">{c.guardian_name}</div><div className="muted">{c.guardian_email} · requested {new Date(c.requested_at).toLocaleDateString()}</div></div>)}
          <p className="mt-4 text-sm">Ask them to go to <strong>{location.host}{import.meta.env.BASE_URL}guardian/register</strong>, sign up with that email and approve your request.</p>
          <button className="btn-outline mt-4 w-full" onClick={() => refresh()}>Check again</button>
        </Card>
        <Card className="p-6">
          <h2 className="font-semibold">Send a request to a different guardian</h2>
          <form className="mt-3 space-y-3" onSubmit={async (e) => { e.preventDefault(); await act.run(() => api.requestConsent(athlete!.id, g)); reload(); setG({ name: '', email: '', relationship: 'Parent' }); }}>
            {act.error && <Alert kind="error">{act.error}</Alert>}
            <Input required placeholder="Guardian name" value={g.name} onChange={(e) => setG({ ...g, name: e.target.value })} />
            <Input required type="email" placeholder="Guardian email" value={g.email} onChange={(e) => setG({ ...g, email: e.target.value })} />
            <button className="btn-navy w-full" disabled={act.busy}>Send request</button>
          </form>
        </Card>
        <button className="w-full text-sm font-semibold text-slate-500" onClick={async () => { await api.signOut(); nav('/'); }}>Sign out</button>
      </div>
    </main>
  );
}
