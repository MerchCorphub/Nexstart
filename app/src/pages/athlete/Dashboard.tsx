import { Link } from 'react-router-dom';
import { ArrowRight, Bell, BookOpen, Film, Gauge, IdCard, LineChart, ShieldCheck, Target, Users, Briefcase, CheckCircle2, Clock } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Badge, Card, Empty, PageHeader, ProgressBar, Spinner, StatusBadge, useLoad, useAction, Alert } from '@/components/ui';
import type { Athlete, AssessmentCase } from '@/lib/types';
import { fmtDate, fmtDateTime } from '@/lib/workflow';

export function profileCompletion(a: Athlete): { pct: number; missing: string[] } {
  const checks: [string, boolean][] = [
    ['Profile photo', !!a.photo_url], ['Biography', a.bio.trim().length > 20], ['Position', !!a.primary_position], ['Current team', !!a.current_team],
    ['Playing style', !!a.playing_style], ['Development goals', !!a.goals.trim()], ['Team history', a.team_history.length > 0], ['Achievements', a.achievements.length > 0],
    ['Statistics', a.stats.length > 0], ['Highlight video', a.highlights.length > 0],
  ];
  return { pct: Math.round((checks.filter((c) => c[1]).length / checks.length) * 100), missing: checks.filter((c) => !c[1]).map((c) => c[0]) };
}

export function Avatar({ a, size = 56 }: { a: Pick<Athlete, 'first_name' | 'last_name' | 'photo_url'>; size?: number }) {
  return a.photo_url
    ? <img src={a.photo_url} alt="" className="shrink-0 rounded-2xl object-cover" style={{ width: size, height: size }} />
    : <div className="flex shrink-0 items-center justify-center rounded-2xl bg-navy font-bold text-brand" style={{ width: size, height: size, fontSize: size / 2.6 }}>{a.first_name[0]}{a.last_name[0] ?? ''}</div>;
}

function nextTask(c: AssessmentCase): string | null {
  return ({ draft: 'Finish your NexFit questionnaire and film', awaiting_payment: 'Complete checkout for your NexFit assessment', awaiting_information: 'Your analyst requested more information', report_published: 'Your NexFit report is ready to view' } as Record<string, string>)[c.status] ?? null;
}

export default function Dashboard() {
  const { athlete, flags } = useAuth();
  const { data, loading } = useLoad(async () => {
    const [cases, goals, notes, pkgs] = await Promise.all([api.listCases(), api.listGoals(athlete!.id), api.listNotifications(), api.listPackages(true)]);
    const mine = cases.filter((c) => c.athlete_id === athlete!.id).sort((a, b) => b.created_at.localeCompare(a.created_at));
    const published = mine.find((c) => ['report_published', 'completed'].includes(c.status) && !pkgs.find((p) => p.id === c.package_id)?.self_assessment);
    const report = published ? await api.getReport(published.id) : null;
    return { cases: mine, goals, notes, pkgs, published, report };
  }, [athlete?.id]);
  if (!athlete || loading || !data) return <Spinner />;
  const comp = profileCompletion(athlete);
  const latest = data.cases.find((c) => !['cancelled'].includes(c.status));
  const tasks = [...data.cases.map(nextTask).filter(Boolean) as string[], ...(comp.pct < 100 ? [`Complete your NexID profile (${comp.missing[0]})`] : []), ...data.goals.filter((g) => g.status !== 'completed' && g.target_date).slice(0, 2).map((g) => `Goal due ${fmtDate(g.target_date)}: ${g.title}`)];
  const pkgName = (c: AssessmentCase) => data.pkgs.find((p) => p.id === c.package_id)?.name ?? 'NexFit';
  const modules = [
    { to: '/app/profile', icon: <IdCard />, t: 'NexID', d: 'Athlete identity' }, { to: '/app/nexfit', icon: <Gauge />, t: 'NexFit', d: 'Program compatibility' },
    { to: '/app/nexgame', icon: <Film />, t: 'NexGame', d: 'Film and performance' }, { to: '/app/nexlevel', icon: <LineChart />, t: 'NexLevel', d: 'Athletic development' },
    { to: '/app/network', icon: <Users />, t: 'NexConnect', d: 'Athlete network', soon: !flags.nexconnect }, { to: '/app/career', icon: <Briefcase />, t: 'NexCareer', d: 'Career and opportunities', soon: !flags.nexcareer },
  ];
  return (
    <div className="space-y-5">
      <Card className="overflow-hidden">
        <div className="h-20 bg-navy bg-cover bg-center" style={athlete.cover_url ? { backgroundImage: `url(${athlete.cover_url})` } : { backgroundImage: 'linear-gradient(120deg,#101E32 60%,#22364F)' }} />
        <div className="-mt-8 flex flex-wrap items-end gap-4 px-5 pb-5">
          <div className="rounded-2xl ring-4 ring-white"><Avatar a={athlete} size={72} /></div>
          <div className="min-w-0 flex-1 pt-9">
            <h1 className="truncate text-xl font-bold">{athlete.first_name} {athlete.last_name}</h1>
            <p className="text-sm muted">{athlete.primary_position} · {athlete.primary_sport[0].toUpperCase() + athlete.primary_sport.slice(1)} · {athlete.current_team || 'No current program'}</p>
          </div>
          <div className="w-full sm:w-56">
            <div className="mb-1 flex justify-between text-xs font-semibold"><span>Profile completion</span><span>{comp.pct}%</span></div>
            <ProgressBar value={comp.pct} />
          </div>
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center justify-between"><div className="section-title">Latest NexFit</div>{latest && <StatusBadge status={latest.status} />}</div>
          {latest ? <>
            <div className="mt-2 font-semibold text-navy">{pkgName(latest)} · {latest.case_number}</div>
            <div className="text-sm muted">Updated {fmtDateTime(latest.updated_at)}</div>
            <Link to={`/app/nexfit/${latest.id}`} className="btn-outline btn-sm mt-3">Open case <ArrowRight className="h-4 w-4" /></Link>
          </> : <><p className="mt-2 text-sm text-slate-600">Is your program the right fit for your game?</p><Link to="/app/nexfit/new" className="btn-primary btn-sm mt-3">Request a NexFit assessment</Link></>}
        </Card>
        <Card className="p-5">
          <div className="section-title">Latest published compatibility score</div>
          {data.report ? (
            <Link to={`/app/nexfit/${data.published!.id}/report`} className="mt-2 flex items-center gap-4">
              <div className="text-4xl font-black italic text-navy">{data.report.overall == null ? '—' : `${Math.round(data.report.overall)}%`}</div>
              <div><div className="font-semibold text-brand-dark">{data.report.classification ?? 'Overall not issued'}</div><div className="text-sm muted">Published {fmtDate(data.report.published_at)}</div><div className="mt-1 flex gap-1">{data.report.recommendations.map((r) => <Badge key={r} tone="navy">{r}</Badge>)}</div></div>
            </Link>
          ) : <p className="mt-2 text-sm muted">No published report yet.</p>}
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-5 md:col-span-1">
          <div className="flex items-center justify-between"><div className="section-title">Development goals</div><Link to="/app/nexlevel" className="text-sm font-semibold text-brand-dark">All</Link></div>
          <p className="mt-2 text-sm text-slate-700">{athlete.goals || 'Add your goals in NexID.'}</p>
          <div className="mt-3 space-y-2">{data.goals.slice(0, 3).map((g) => <div key={g.id} className="flex items-center gap-2 text-sm">{g.status === 'completed' ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Target className="h-4 w-4 text-brand-dark" />}<span className={g.status === 'completed' ? 'line-through muted' : ''}>{g.title}</span></div>)}</div>
        </Card>
        <Card className="p-5">
          <div className="section-title">Upcoming tasks</div>
          {tasks.length ? <ul className="mt-2 space-y-2 text-sm">{tasks.slice(0, 5).map((t) => <li key={t} className="flex gap-2"><Clock className="mt-0.5 h-4 w-4 shrink-0 text-brand-dark" />{t}</li>)}</ul> : <p className="mt-2 text-sm muted">You're all caught up.</p>}
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between"><div className="section-title">Recent notifications</div><Link to="/app/notifications" className="text-sm font-semibold text-brand-dark">All</Link></div>
          <ul className="mt-2 space-y-2.5">{data.notes.slice(0, 4).map((n) => <li key={n.id}><Link to={n.link || '#'} className="flex gap-2 text-sm"><Bell className={`mt-0.5 h-4 w-4 shrink-0 ${n.read ? 'text-slate-300' : 'text-brand-dark'}`} /><span><span className="font-medium text-navy">{n.title}</span><span className="block text-xs muted">{fmtDateTime(n.at)}</span></span></Link></li>)}</ul>
        </Card>
      </div>

      <div>
        <div className="section-title mb-2">Services</div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {modules.map((m) => m.soon ? (
            <div key={m.t} className="card p-4 opacity-70" aria-disabled><div className="flex items-center justify-between text-slate-400">{m.icon}<span className="chip bg-slate-100 text-slate-500">Coming soon</span></div><div className="mt-2 font-bold text-slate-500">{m.t}</div><div className="text-xs muted">{m.d}</div></div>
          ) : (
            <Link key={m.t} to={m.to} className="card p-4 transition hover:border-brand"><div className="text-brand-dark">{m.icon}</div><div className="mt-2 font-bold text-navy">{m.t}</div><div className="text-xs muted">{m.d}</div></Link>
          ))}
        </div>
      </div>
    </div>
  );
}

export function GuardianHome() {
  const { profile } = useAuth();
  const { data, loading, reload } = useLoad(async () => {
    const [consents, athletes, cases] = await Promise.all([api.listConsents(), api.listAthletes(), api.listCases()]);
    return { consents, athletes, cases };
  }, [profile?.id]);
  const act = useAction();
  if (loading || !data) return <Spinner />;
  const pending = data.consents.filter((c) => c.status === 'pending' && c.guardian_email.toLowerCase() === profile!.email.toLowerCase());
  return (
    <div className="space-y-5">
      <PageHeader title={`Welcome, ${profile!.full_name.split(' ')[0]}`} subtitle="Manage your linked athletes, consent and assessments." />
      {act.error && <Alert kind="error">{act.error}</Alert>}
      {pending.length > 0 && (
        <Card className="border-brand p-5">
          <div className="flex items-center gap-2 font-bold text-navy"><ShieldCheck className="h-5 w-5 text-brand-dark" />Consent requests</div>
          <div className="mt-3 space-y-2">{pending.map((c) => <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-mist p-3"><div className="text-sm"><div className="font-semibold">Request from an athlete · {c.relationship}</div><div className="muted">Sent {fmtDate(c.requested_at)}</div></div><Link to={`/consent/${c.token}`} className="btn-primary btn-sm">Review & approve</Link></div>)}</div>
        </Card>
      )}
      <div className="section-title">Linked athletes</div>
      {data.athletes.length === 0 ? <Empty icon={<Users />} title="No linked athletes yet">When an athlete lists your email as their guardian, their request will appear here.</Empty> : data.athletes.map((a) => {
        const consent = data.consents.find((c) => c.athlete_id === a.id && c.status === 'verified');
        const cases = data.cases.filter((c) => c.athlete_id === a.id);
        return (
          <Card key={a.id} className="p-5">
            <div className="flex flex-wrap items-center gap-4"><Avatar a={a} /><div className="flex-1"><div className="font-bold text-navy">{a.first_name} {a.last_name}</div><div className="text-sm muted">{a.primary_position} · {a.level} · NexID {a.nexid}</div></div><Badge tone="green">Consent verified</Badge></div>
            <div className="mt-4 space-y-2">{cases.map((c) => <Link key={c.id} to={`/app/nexfit/${c.id}`} className="flex items-center justify-between rounded-xl bg-mist p-3 text-sm"><span className="font-medium">{c.case_number}</span><StatusBadge status={c.status} /></Link>)}</div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to={`/app/nexfit/new?athlete=${a.id}`} className="btn-primary btn-sm">Purchase NexFit assessment</Link>
              {consent && <button className="btn-outline btn-sm" disabled={act.busy} onClick={async () => { if (confirm(`Revoke consent for ${a.first_name}? Their account will be deactivated.`)) { await act.run(() => api.revokeConsent(consent.id)); reload(); } }}>Revoke consent</button>}
            </div>
          </Card>
        );
      })}
      <Link to="/app/library" className="card flex items-center gap-3 p-4"><BookOpen className="text-brand-dark" /><div><div className="font-semibold">System library</div><div className="text-sm muted">Learn the systems analysts evaluate.</div></div></Link>
    </div>
  );
}
