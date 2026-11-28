import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Briefcase, CheckCircle2, Download, Film, Plus, Target, Trash2, Users, Receipt, ShieldCheck, LogOut } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Alert, Badge, Card, Empty, Field, Input, Modal, PageHeader, Select, Spinner, StatusBadge, Textarea, Toast, useAction, useLoad } from '@/components/ui';
import { SystemLibraryView } from '../public/Static';
import { FilmCard } from './NexFit';
import type { Goal } from '@/lib/types';
import { EDITABLE_BY_ATHLETE, fmtDate, fmtDateTime, money } from '@/lib/workflow';

export function NexGame() {
  const { athlete } = useAuth();
  const { data, loading } = useLoad(async () => {
    const cases = (await api.listCases()).filter((c) => c.athlete_id === athlete!.id && c.status !== 'cancelled');
    const pkgs = await api.listPackages(true);
    const films = (await Promise.all(cases.map((c) => api.listFilms(c.id)))).flat();
    return { cases, pkgs, films };
  }, [athlete?.id]);
  if (loading || !data) return <Spinner />;
  const open = data.cases.filter((c) => EDITABLE_BY_ATHLETE.includes(c.status) && (data.pkgs.find((p) => p.id === c.package_id)?.film_games ?? 0) > 0);
  return (
    <div>
      <PageHeader title="NexGame" subtitle="Film and performance. Submit authorized game footage for professional evaluation." />
      {open.length > 0 && <Card className="mb-4 p-4"><div className="text-sm font-semibold">Add film to an open assessment</div><div className="mt-2 flex flex-wrap gap-2">{open.map((c) => <Link key={c.id} to={`/app/nexfit/${c.id}`} className="btn-primary btn-sm"><Plus className="h-4 w-4" />{c.case_number}</Link>)}</div></Card>}
      {data.films.length === 0 ? <Empty icon={<Film />} title="No game film yet" action={<Link className="btn-primary" to="/app/nexfit/new">Start a NexFit assessment</Link>}>Game film is submitted as part of a NexFit Program Match, Advanced or Reassessment.</Empty>
        : <div className="grid gap-3 md:grid-cols-2">{data.films.map((f, i) => <div key={f.id}><div className="mb-1 text-xs font-semibold muted">{data.cases.find((c) => c.id === f.case_id)?.case_number}</div><FilmCard f={f} n={i + 1} /></div>)}</div>}
      <p className="mt-5 text-xs muted">NexStart does not use automatic AI video analysis. Every film is reviewed by a qualified human analyst.</p>
    </div>
  );
}

const BLANK: Partial<Goal> = { title: '', skill: '', priority: 'medium', target_date: '', activities: '', status: 'not_started' };
export function NexLevel() {
  const { athlete } = useAuth();
  const { data, loading, reload } = useLoad(async () => {
    const goals = await api.listGoals(athlete!.id);
    const progress = Object.fromEntries(await Promise.all(goals.map(async (g) => [g.id, await api.listProgress(g.id)] as const)));
    const cases = (await api.listCases()).filter((c) => c.athlete_id === athlete!.id && ['report_published', 'completed'].includes(c.status));
    const reports = (await Promise.all(cases.map((c) => api.getReport(c.id)))).filter(Boolean);
    return { goals, progress, reports, cases };
  }, [athlete?.id]);
  const [edit, setEdit] = useState<Partial<Goal> | null>(null);
  const [note, setNote] = useState<Record<string, string>>({});
  const act = useAction();
  if (loading || !data) return <Spinner />;
  const counts = { all: data.goals.length, done: data.goals.filter((g) => g.status === 'completed').length };
  async function save(e: React.FormEvent) { e.preventDefault(); const r = await act.run(() => api.saveGoal({ ...edit!, athlete_id: athlete!.id, title: edit!.title! })); if (r) { setEdit(null); reload(); } }
  return (
    <div>
      <PageHeader title="NexLevel" subtitle="Connect assessment findings to measurable improvement." action={<button className="btn-primary" onClick={() => setEdit(BLANK)}><Plus className="h-4 w-4" />Add goal</button>} />
      <div className="mb-4 grid grid-cols-3 gap-3">{[['Goals', counts.all], ['Completed', counts.done], ['Reassessments', data.reports.length]].map(([l, v]) => <Card key={l} className="p-4"><div className="text-xs muted">{l}</div><div className="text-2xl font-bold text-navy">{v}</div></Card>)}</div>
      {data.reports.some((r) => r!.sections.action_plan) && (
        <Card className="mb-4 p-5">
          <div className="section-title">Analyst recommendations</div>
          {data.reports.map((r) => r && <div key={r.id} className="mt-2 text-sm"><div className="font-semibold text-navy">{data.cases.find((c) => c.id === r.case_id)?.case_number} · {fmtDate(r.published_at)} {r.overall != null && <Badge tone="orange">Index {r.overall}</Badge>}</div><p className="mt-1 text-slate-700">{r.sections.action_plan}</p></div>)}
        </Card>
      )}
      {data.reports.length > 1 && (
        <Card className="mb-4 p-5"><div className="section-title">Reassessment history</div><div className="mt-2 flex flex-wrap gap-3">{data.reports.map((r) => r && <div key={r.id} className="rounded-xl bg-mist px-4 py-2 text-sm"><div className="font-bold text-navy">{r.overall ?? '—'}</div><div className="text-xs muted">{fmtDate(r.published_at)}</div></div>)}</div></Card>
      )}
      {data.goals.length === 0 ? <Empty icon={<Target />} title="No development goals yet" action={<button className="btn-primary" onClick={() => setEdit(BLANK)}>Add your first goal</button>}>Track goals independently, or build them from your NexFit report.</Empty> : (
        <div className="space-y-3">
          {data.goals.map((g) => (
            <Card key={g.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><div className="flex flex-wrap items-center gap-2"><span className={`font-bold ${g.status === 'completed' ? 'line-through text-slate-400' : 'text-navy'}`}>{g.title}</span><Badge tone={g.priority === 'high' ? 'orange' : 'slate'}>{g.priority}</Badge>{g.source === 'analyst' && <Badge tone="navy">Analyst recommendation</Badge>}</div>
                  <div className="text-sm muted">{g.skill}{g.target_date && ` · target ${fmtDate(g.target_date)}`}</div></div>
                <div className="flex gap-1">
                  <select className="input !min-h-0 !w-auto !py-1.5 text-sm" value={g.status} onChange={async (e) => { await api.saveGoal({ ...g, status: e.target.value as Goal['status'] }); reload(); }} aria-label="Status">
                    <option value="not_started">Not started</option><option value="in_progress">In progress</option><option value="completed">Completed</option>
                  </select>
                  <button className="btn-ghost btn-sm" onClick={() => setEdit(g)}>Edit</button>
                </div>
              </div>
              {g.activities && <p className="mt-2 text-sm"><span className="font-semibold">Training:</span> {g.activities}</p>}
              <div className="mt-3 space-y-1.5">{(data.progress[g.id] ?? []).map((p) => <div key={p.id} className="flex gap-2 text-sm"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><span>{p.note} <span className="text-xs muted">· {fmtDate(p.at)}</span></span></div>)}</div>
              <form className="mt-3 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!note[g.id]?.trim()) return; await api.addProgress(g.id, note[g.id]); setNote({ ...note, [g.id]: '' }); reload(); }}>
                <Input placeholder="Add a progress update" value={note[g.id] ?? ''} onChange={(e) => setNote({ ...note, [g.id]: e.target.value })} /><button className="btn-navy btn-sm">Add</button>
              </form>
            </Card>
          ))}
        </div>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit goal' : 'New goal'}>
        {edit && <form onSubmit={save} className="space-y-3">
          {act.error && <Alert kind="error">{act.error}</Alert>}
          <Field label="Development priority" required><Input required value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Specific skill"><Input value={edit.skill} onChange={(e) => setEdit({ ...edit, skill: e.target.value })} /></Field><Field label="Priority"><Select value={edit.priority} onChange={(e) => setEdit({ ...edit, priority: e.target.value as Goal['priority'] })} options={[{ value: 'high', label: 'High' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' }]} /></Field></div>
          <Field label="Target completion date"><Input type="date" value={edit.target_date ?? ''} onChange={(e) => setEdit({ ...edit, target_date: e.target.value })} /></Field>
          <Field label="Training activities"><Textarea value={edit.activities} onChange={(e) => setEdit({ ...edit, activities: e.target.value })} /></Field>
          <div className="flex gap-2">{edit.id && <button type="button" className="btn-ghost text-red-600" onClick={async () => { await api.deleteGoal(edit.id!); setEdit(null); reload(); }}><Trash2 className="h-4 w-4" /></button>}<button className="btn-primary flex-1" disabled={act.busy}>Save goal</button></div>
        </form>}
      </Modal>
    </div>
  );
}

export function Notifications() {
  const { data, loading, reload } = useLoad(() => api.listNotifications(), []);
  const nav = useNavigate();
  if (loading || !data) return <Spinner />;
  return (
    <div>
      <PageHeader title="Notifications" action={data.some((n) => !n.read) && <button className="btn-outline btn-sm" onClick={async () => { await api.markRead('all'); reload(); }}>Mark all read</button>} />
      {data.length === 0 ? <Empty icon={<Bell />} title="No notifications" /> : (
        <Card className="divide-y divide-slate-100">
          {data.map((n) => (
            <button key={n.id} className="flex w-full gap-3 p-4 text-left hover:bg-mist" onClick={async () => { await api.markRead(n.id); if (n.link) nav(n.link); else reload(); }}>
              <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${n.read ? 'bg-slate-200' : 'bg-brand'}`} />
              <span className="flex-1"><span className="block font-semibold text-navy">{n.title}</span><span className="block text-sm text-slate-600">{n.body}</span><span className="text-xs muted">{fmtDateTime(n.at)}</span></span>
            </button>
          ))}
        </Card>
      )}
      <p className="mt-3 text-xs muted">Notification previews never include assessment findings. Sign in to view report details.</p>
    </div>
  );
}

export function Account() {
  const { profile, athlete, is } = useAuth();
  const nav = useNavigate();
  const { data, loading, reload } = useLoad(async () => ({ payments: await api.listPayments(), consents: await api.listConsents(), privacy: await api.listPrivacyRequests(), cases: await api.listCases(), pkgs: await api.listPackages(true) }), []);
  const act = useAction();
  const [toast, setToast] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (loading || !data) return <Spinner />;
  async function exportData() {
    const d = await act.run(() => api.exportMyData()); if (!d) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: `nexstart-data-${new Date().toISOString().slice(0, 10)}.json` }).click();
    URL.revokeObjectURL(url);
    await api.requestPrivacy('export'); reload();
  }
  const myConsents = data.consents.filter((c) => c.athlete_id === profile?.id);
  return (
    <div className="space-y-4">
      <PageHeader title="Account & privacy" />
      {act.error && <Alert kind="error">{act.error}</Alert>}
      <Card className="p-5"><div className="section-title">Account</div><div className="mt-2 font-semibold text-navy">{profile?.full_name}</div><div className="text-sm muted">{profile?.email} · {profile?.roles.join(', ')}</div>{athlete && <div className="mt-1 text-sm">NexID <span className="font-mono">{athlete.nexid}</span></div>}</Card>
      {athlete?.is_minor && (
        <Card className="p-5"><div className="flex items-center gap-2 section-title"><ShieldCheck className="h-4 w-4" />Guardian consent</div>
          {myConsents.map((c) => <div key={c.id} className="mt-2 flex items-center justify-between text-sm"><span>{c.guardian_name} · {c.guardian_email}</span><Badge tone={c.status === 'verified' ? 'green' : c.status === 'pending' ? 'amber' : 'slate'}>{c.status}</Badge></div>)}
        </Card>
      )}
      <Card className="p-5">
        <div className="flex items-center gap-2 section-title"><Receipt className="h-4 w-4" />Payment history & receipts</div>
        {data.payments.length === 0 ? <p className="mt-2 text-sm muted">No payments yet.</p> : (
          <div className="mt-2 divide-y divide-slate-100">{data.payments.map((p) => { const c = data.cases.find((x) => x.id === p.case_id); return (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <div><div className="font-semibold">{data.pkgs.find((x) => x.id === c?.package_id)?.name ?? 'Assessment'} · {c?.case_number}</div><div className="muted">Receipt {p.receipt_no} · {fmtDate(p.at)} · {p.provider === 'simulated' ? 'Simulated payment' : 'Card via Stripe'}</div></div>
              <div className="text-right"><div className="font-bold">{money(p.amount_cents)}</div>{p.refunded_cents > 0 && <div className="text-xs text-emerald-700">Refunded {money(p.refunded_cents)}</div>}</div>
            </div>); })}</div>
        )}
      </Card>
      <Card className="p-5">
        <div className="section-title">Your data</div>
        <p className="mt-1 text-sm text-slate-600">Download a copy of your profile, assessments, published reports, goals and payment records.</p>
        <button className="btn-outline btn-sm mt-3" onClick={exportData} disabled={act.busy}><Download className="h-4 w-4" />Export my data</button>
        <div className="mt-5 border-t border-slate-100 pt-4">
          <div className="font-semibold text-red-700">Delete account</div>
          <p className="mt-1 text-sm text-slate-600">Request permanent deletion of your account and data. Our team confirms deletion requests to protect against mistakes; some payment records must be retained for legal purposes.</p>
          {data.privacy.some((p) => p.kind === 'deletion' && p.status === 'open') ? <Badge tone="amber">Deletion request pending</Badge> : <button className="btn-outline btn-sm mt-3 text-red-700" onClick={() => setConfirmDelete(true)}>Request account deletion</button>}
        </div>
      </Card>
      <button className="btn-ghost w-full lg:hidden" onClick={async () => { await api.signOut(); nav('/'); }}><LogOut className="h-4 w-4" />Sign out</button>
      <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Request account deletion?">
        <p className="text-sm">This sends a deletion request to NexStart administrators. {is('athlete') && athlete?.is_minor && 'Your guardian will also be notified.'}</p>
        <div className="mt-4 flex gap-2"><button className="btn-outline flex-1" onClick={() => setConfirmDelete(false)}>Cancel</button><button className="btn-danger flex-1" onClick={async () => { await act.run(() => api.requestPrivacy('deletion')); setConfirmDelete(false); setToast('Deletion request submitted'); reload(); }}>Request deletion</button></div>
      </Modal>
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

export function ComingSoon({ module }: { module: 'nexconnect' | 'nexcareer' }) {
  const info = module === 'nexconnect'
    ? { t: 'NexConnect', i: <Users />, d: 'A private, athlete-centered network for connections, highlights, achievements and sport- and position-specific communities.', note: 'NexConnect launches only after content moderation, youth safety controls, abuse reporting, blocking and age-appropriate interaction restrictions are fully operational. Unrestricted messaging and public posting will not be available.' }
    : { t: 'NexCareer', i: <Briefcase />, d: 'A permanent career timeline: team history, achievements, competition and academic milestones, recruiting status and transition planning.', note: 'Your team history and achievements already live in NexID and will carry into NexCareer. NexStart does not guarantee recruitment, scholarships, contracts or roster placement.' };
  return <div><PageHeader title={info.t} /><Empty icon={info.i} title="Coming soon">{info.d}</Empty><p className="mt-4 text-sm muted">{info.note}</p></div>;
}

export function LibraryPage() {
  const { data, loading } = useLoad(() => api.listLibrary('basketball'), []);
  return <SystemLibraryView entries={data} loading={loading} />;
}
export { StatusBadge };
