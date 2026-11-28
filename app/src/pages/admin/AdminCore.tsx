import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ClipboardCheck, DollarSign, FileCheck, Hourglass, Inbox, Search, ShieldCheck, UserCheck, Users, Clock, RotateCcw } from 'lucide-react';
import { api } from '@/lib/api';
import { Alert, Badge, Card, Empty, Field, Input, Modal, PageHeader, Select, Spinner, Stat, StatusBadge, Tabs, Textarea, Toast, useAction, useLoad } from '@/components/ui';
import { QuestionnaireForm } from '@/components/questionnaire';
import { ReportView, loadReportBundle, downloadPdf } from '@/components/report';
import { FilmCard } from '../athlete/NexFit';
import type { AssessmentCase, CaseStatus } from '@/lib/types';
import { CASE_STATUSES } from '@/lib/types';
import { STATUS_LABEL, fmtDate, fmtDateTime, money } from '@/lib/workflow';

function MonthlyChart({ cases }: { cases: AssessmentCase[] }) {
  const months = useMemo(() => {
    const out: { label: string; n: number }[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      out.push({ label: d.toLocaleString('en-US', { month: 'short' }), n: cases.filter((c) => { const x = new Date(c.created_at); return x.getFullYear() === d.getFullYear() && x.getMonth() === d.getMonth(); }).length });
    }
    return out;
  }, [cases]);
  const max = Math.max(1, ...months.map((m) => m.n));
  return (
    <div className="flex h-40 items-end gap-3 pt-4" role="img" aria-label={`Monthly assessments: ${months.map((m) => `${m.label} ${m.n}`).join(', ')}`}>
      {months.map((m) => (
        <div key={m.label} className="flex flex-1 flex-col items-center gap-1">
          <span className="text-xs font-semibold text-navy">{m.n}</span>
          <div className="w-full max-w-[42px] rounded-t-md bg-brand" style={{ height: `${Math.max(4, (m.n / max) * 100)}px` }} />
          <span className="text-xs muted">{m.label}</span>
        </div>
      ))}
    </div>
  );
}

export function AdminDashboard() {
  const { data, loading, error } = useLoad(async () => ({ s: await api.adminStats(), cases: await api.listCases() }), []);
  if (loading) return <Spinner />;
  if (error || !data) return <Alert kind="error">{error}</Alert>;
  const { s, cases } = data;
  const i = 'h-5 w-5 text-brand';
  return (
    <div>
      <PageHeader title="Operations overview" subtitle="NexStart platform administration" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Registered athletes" value={s.athletes} hint={`${s.active} active members`} icon={<Users className={i} />} />
        <Stat label="Pending guardian consents" value={s.pendingConsents} icon={<ShieldCheck className={i} />} />
        <Stat label="Assessment requests" value={s.requests} hint={`${s.paid} paid`} icon={<ClipboardCheck className={i} />} />
        <Stat label="Revenue" value={money(s.revenueCents)} hint={`Refunds ${money(s.refundCents)}`} icon={<DollarSign className={i} />} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="section-title">Assessment queue</div>
          <div className="mt-3 divide-y divide-slate-100 text-sm">
            {[['Unassigned cases', s.unassigned, <Inbox key="a" className="h-4 w-4" />, 'submitted'], ['Cases in progress', s.inProgress, <Hourglass key="b" className="h-4 w-4" />, 'under_review'], ['Reports awaiting approval', s.awaitingApproval, <FileCheck key="c" className="h-4 w-4" />, 'quality_review'], ['Completed assessments', s.completed, <UserCheck key="d" className="h-4 w-4" />, 'completed']].map(([l, n, ic, st]) => (
              <Link key={l as string} to={`/admin/cases?status=${st}`} className="flex items-center justify-between py-2.5 hover:text-brand-dark"><span className="flex items-center gap-2">{ic}{l}</span><span className="text-lg font-bold text-navy">{n as number}</span></Link>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2 text-sm muted"><Clock className="h-4 w-4" />Average completion time: <span className="font-semibold text-navy">{s.avgCompletionDays == null ? '—' : `${s.avgCompletionDays} days`}</span></div>
        </Card>
        <Card className="p-5"><div className="section-title">Monthly assessments</div><MonthlyChart cases={cases} /></Card>
      </div>
      <Card className="mt-4 p-5">
        <div className="section-title">Analyst workload</div>
        <div className="mt-3 space-y-2">{s.analystWorkload.map((w) => <div key={w.analyst} className="flex items-center gap-3 text-sm"><span className="w-44 truncate font-medium">{w.analyst}</span><div className="h-2 flex-1 rounded-full bg-slate-200"><div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, w.open * 20)}%` }} /></div><span className="w-28 text-right muted">{w.open} open · {w.done} done</span></div>)}</div>
      </Card>
    </div>
  );
}

export function AdminCases() {
  const status0 = new URLSearchParams(location.search).get('status') ?? '';
  const [status, setStatus] = useState(status0);
  const [q, setQ] = useState('');
  const { data, loading } = useLoad(async () => {
    const [cases, athletes, pkgs, analysts] = await Promise.all([api.listCases(), api.listAthletes(), api.listPackages(true), api.listAnalysts()]);
    return { cases, athletes, pkgs, analysts };
  }, []);
  if (loading || !data) return <Spinner />;
  const name = (id: string) => { const a = data.athletes.find((x) => x.id === id); return a ? `${a.first_name} ${a.last_name}` : '—'; };
  const list = data.cases.filter((c) => (!status || c.status === status) && (!q || `${c.case_number} ${name(c.athlete_id)}`.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  return (
    <div>
      <PageHeader title="Assessments" subtitle="Assign analysts, track status and approve reports." />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" /><Input className="pl-9" placeholder="Search case or athlete" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Select className="sm:w-60" placeholder="All statuses" value={status} onChange={(e) => setStatus(e.target.value)} options={CASE_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))} />
      </div>
      {list.length === 0 ? <Empty title="No matching cases" /> : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-mist text-left text-xs uppercase tracking-wider text-slate-500"><tr>{['Case', 'Athlete', 'Package', 'Analyst', 'Status', 'Updated'].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{list.map((c) => (
              <tr key={c.id} className="hover:bg-mist/60"><td className="px-4 py-3"><Link to={`/admin/cases/${c.id}`} className="font-semibold text-brand-dark">{c.case_number}</Link></td><td className="px-4 py-3">{name(c.athlete_id)}</td><td className="px-4 py-3">{data.pkgs.find((p) => p.id === c.package_id)?.name}</td><td className="px-4 py-3">{data.analysts.find((a) => a.id === c.analyst_id)?.display_name ?? '—'}</td><td className="px-4 py-3"><StatusBadge status={c.status} /></td><td className="px-4 py-3 muted">{fmtDateTime(c.updated_at)}</td></tr>
            ))}</tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export function AdminCase() {
  const { id = '' } = useParams();
  const { data, loading, error, reload } = useLoad(async () => {
    const c = await api.getCase(id);
    if (!c) return null;
    const [athlete, analysts, pkgs, history, template, films, report, payments, consents] = await Promise.all([api.getAthlete(c.athlete_id), api.listAnalysts(), api.listPackages(true), api.caseHistory(id), api.getTemplateById(c.template_id), api.listFilms(id), api.getReport(id), api.listPayments(), api.listConsents()]);
    const bundle = report ? await loadReportBundle(id, report) : null;
    const versions = report ? await api.listReportVersions(report.id) : [];
    return { c, athlete: athlete!, analysts, pkg: pkgs.find((p) => p.id === c.package_id)!, history, template: template!, films, report, bundle, versions, payments: payments.filter((p) => p.case_id === id), consents: consents.filter((g) => g.athlete_id === c.athlete_id) };
  }, [id]);
  const [tab, setTab] = useState<'overview' | 'report' | 'q' | 'film'>('overview');
  const [analystId, setAnalystId] = useState('');
  const [notes, setNotes] = useState('');
  const [statusModal, setStatusModal] = useState(false);
  const [newStatus, setNewStatus] = useState<CaseStatus | ''>('');
  const [toast, setToast] = useState<string | null>(null);
  const act = useAction();
  if (loading) return <Spinner />;
  if (error || !data) return <Alert kind="error">{error ?? 'Case not found'}</Alert>;
  const { c, athlete, analysts, pkg, history, report, bundle } = data;
  const eligible = analysts.filter((a) => a.approved && a.sports.includes(c.sport));
  const conflictOf = (aId: string) => { const a = analysts.find((x) => x.id === aId); const t = athlete.current_team.toLowerCase(); return a?.conflicts.find((x) => t && (t.includes(x.program.toLowerCase()) || x.program.toLowerCase().includes(t.replace(/\s*\(fictional\)/, '')))); };
  const run = async (fn: () => Promise<unknown>, msg: string) => { const ok = await act.run(async () => { await fn(); return true; }); if (ok) { setToast(msg); reload(); } };
  return (
    <div>
      <PageHeader title={`Case ${c.case_number}`} back={{ to: '/admin/cases', label: 'Assessments' }} subtitle={<span className="flex flex-wrap items-center gap-2">{athlete.first_name} {athlete.last_name} · {pkg.name} · {money(pkg.price_cents)} <StatusBadge status={c.status} /></span>}
        action={<button className="btn-outline btn-sm" onClick={() => setStatusModal(true)}>Change status</button>} />
      {act.error && <div className="mb-4"><Alert kind="error">{act.error}</Alert></div>}
      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'overview', label: 'Overview' }, { key: 'report', label: 'Report & quality review', badge: c.status === 'quality_review' ? <span className="h-2 w-2 rounded-full bg-brand" /> : undefined }, { key: 'q', label: 'Questionnaire' }, { key: 'film', label: `Film (${data.films.length})` }]} />
      {tab === 'overview' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <div className="section-title">Athlete</div>
            <div className="mt-2 text-sm"><div className="font-semibold text-navy">{athlete.first_name} {athlete.last_name} {athlete.is_minor && <Badge tone="amber">Minor</Badge>}</div><div className="muted">NexID {athlete.nexid} · {athlete.primary_position} · {athlete.level}</div><div className="muted">Current program: {athlete.current_team || '—'}</div>
              {athlete.is_minor && <div className="mt-2">{data.consents.map((g) => <div key={g.id} className="text-xs">Guardian {g.guardian_name} · <Badge tone={g.status === 'verified' ? 'green' : 'amber'}>{g.status}</Badge></div>)}</div>}</div>
          </Card>
          <Card className="p-5">
            <div className="section-title">Analyst assignment</div>
            {c.analyst_id && <p className="mt-2 text-sm">Assigned: <span className="font-semibold">{analysts.find((a) => a.id === c.analyst_id)?.display_name}</span></p>}
            {pkg.self_assessment ? <p className="mt-2 text-sm muted">Self-assessment package — no analyst required.</p> : ['submitted', 'analyst_assigned'].includes(c.status) ? (
              <div className="mt-3 space-y-2">
                <Select value={analystId} onChange={(e) => setAnalystId(e.target.value)} placeholder="Select qualified analyst…" options={eligible.map((a) => ({ value: a.id, label: `${a.display_name}${conflictOf(a.id) ? ' — CONFLICT DECLARED' : ''}` }))} />
                {analystId && conflictOf(analystId) && <Alert kind="warn">Declared conflict: {conflictOf(analystId)!.program}. Assignment will be blocked.</Alert>}
                <button className="btn-primary w-full" disabled={!analystId || act.busy} onClick={() => run(() => api.assignAnalyst(c.id, analystId), 'Analyst assigned')}>{c.analyst_id ? 'Reassign analyst' : 'Assign analyst'}</button>
              </div>
            ) : !c.analyst_id && <p className="mt-2 text-sm muted">Assignment available once the case is paid and submitted.</p>}
          </Card>
          <Card className="p-5">
            <div className="section-title">Timestamped status history</div>
            <ol className="mt-3 space-y-2">{history.map((h) => <li key={h.id} className="flex justify-between gap-3 text-sm"><span><span className="font-semibold">{STATUS_LABEL[h.to_status]}</span>{h.note && <span className="muted"> — {h.note}</span>}</span><span className="shrink-0 text-xs muted">{fmtDateTime(h.at)}</span></li>)}</ol>
          </Card>
          <Card className="p-5">
            <div className="section-title">Payments</div>
            {data.payments.length === 0 ? <p className="mt-2 text-sm muted">No payment recorded.</p> : data.payments.map((p) => <div key={p.id} className="mt-2 flex justify-between text-sm"><span>{p.receipt_no} · {p.provider} · {fmtDate(p.at)}</span><span className="font-semibold">{money(p.amount_cents)}{p.refunded_cents > 0 && <span className="text-emerald-700"> (−{money(p.refunded_cents)})</span>}</span></div>)}
            <Link to="/admin/payments" className="btn-outline btn-sm mt-3">Manage refunds</Link>
          </Card>
        </div>
      )}
      {tab === 'report' && (!report || !bundle ? <Empty title="No report drafted yet" /> : (
        <div className="space-y-4">
          {c.status === 'quality_review' && (
            <Card className="border-brand p-5">
              <div className="font-bold text-navy">Quality review</div>
              <p className="text-sm muted">Check evidence, tone, limitations and that EXPLORE is not framed as an instruction to transfer.</p>
              <Textarea className="mt-3" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Reviewer notes (required to request revision)" />
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="btn-primary" disabled={act.busy} onClick={() => run(() => api.reviewReport(c.id, 'approve', notes), 'Report approved and published')}>Approve & publish</button>
                <button className="btn-outline" disabled={act.busy} onClick={() => run(() => api.reviewReport(c.id, 'revise', notes), 'Revision requested')}><RotateCcw className="h-4 w-4" />Request revision</button>
              </div>
            </Card>
          )}
          {data.versions.length > 0 && <Card className="p-4 text-sm"><span className="section-title">Versions</span> {data.versions.map((v) => <Badge key={v.id}>v{v.version} · {fmtDate(v.created_at)}</Badge>)}</Card>}
          <ReportView staff b={bundle} onDownload={report.status === 'published' ? () => downloadPdf(bundle) : undefined} />
        </div>
      ))}
      {tab === 'q' && <Card className="p-5"><QuestionnaireForm template={data.template} responses={c.responses} readOnly /></Card>}
      {tab === 'film' && <div className="grid gap-3 md:grid-cols-2">{data.films.map((f, i) => <FilmCard key={f.id} f={f} n={i + 1} />)}</div>}
      <Modal open={statusModal} onClose={() => setStatusModal(false)} title="Change case status">
        <div className="space-y-3">
          <Alert kind="warn">Manual status changes are audit-logged. Use the workflow actions where possible.</Alert>
          <Select value={newStatus} onChange={(e) => setNewStatus(e.target.value as CaseStatus)} options={(['awaiting_information', 'cancelled', 'completed'] as CaseStatus[]).map((s) => ({ value: s, label: STATUS_LABEL[s] }))} />
          <Field label="Reason" required><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
          <button className="btn-primary w-full" disabled={!newStatus || !notes.trim() || act.busy} onClick={async () => { await run(() => newStatus === 'awaiting_information' ? api.requestInfo(c.id, notes) : api.setCaseStatus(c.id, newStatus as CaseStatus, notes), 'Status updated'); setStatusModal(false); setNotes(''); }}>Update status</button>
        </div>
      </Modal>
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

export function AdminPayments() {
  const { data, loading, reload } = useLoad(async () => ({ payments: await api.listPayments(), cases: await api.listCases(), pkgs: await api.listPackages(true) }), []);
  const [refund, setRefund] = useState<{ id: string; max: number } | null>(null);
  const [amt, setAmt] = useState('');
  const act = useAction();
  if (loading || !data) return <Spinner />;
  const total = data.payments.reduce((s, p) => s + p.amount_cents, 0), refunded = data.payments.reduce((s, p) => s + p.refunded_cents, 0);
  return (
    <div>
      <PageHeader title="Payments & refunds" subtitle="Card numbers are never stored. Production payment status comes only from verified processor webhooks." />
      <div className="mb-4 grid grid-cols-3 gap-3"><Stat label="Gross revenue" value={money(total)} /><Stat label="Refunds" value={money(refunded)} /><Stat label="Net" value={money(total - refunded)} /></div>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-mist text-left text-xs uppercase tracking-wider text-slate-500"><tr>{['Receipt', 'Case', 'Package', 'Date', 'Provider', 'Amount', 'Status', ''].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">{data.payments.map((p) => { const c = data.cases.find((x) => x.id === p.case_id); return (
            <tr key={p.id}><td className="px-4 py-3 font-mono text-xs">{p.receipt_no}</td><td className="px-4 py-3"><Link className="font-semibold text-brand-dark" to={`/admin/cases/${p.case_id}`}>{c?.case_number}</Link></td><td className="px-4 py-3">{data.pkgs.find((x) => x.id === c?.package_id)?.name}</td><td className="px-4 py-3">{fmtDate(p.at)}</td><td className="px-4 py-3"><Badge tone={p.provider === 'simulated' ? 'amber' : 'green'}>{p.provider}</Badge></td><td className="px-4 py-3 font-semibold">{money(p.amount_cents)}</td><td className="px-4 py-3">{p.status.replace('_', ' ')}{p.refunded_cents > 0 && ` (−${money(p.refunded_cents)})`}</td>
              <td className="px-4 py-3">{p.refunded_cents < p.amount_cents && <button className="btn-outline btn-sm" onClick={() => { setRefund({ id: p.id, max: p.amount_cents - p.refunded_cents }); setAmt(String((p.amount_cents - p.refunded_cents) / 100)); }}>Refund</button>}</td></tr>); })}</tbody>
        </table>
      </Card>
      <Modal open={!!refund} onClose={() => setRefund(null)} title="Issue refund">
        {act.error && <Alert kind="error">{act.error}</Alert>}
        <Field label="Amount (USD)" hint={refund ? `Up to ${money(refund.max)}` : ''}><Input type="number" step="0.01" min="0.01" value={amt} onChange={(e) => setAmt(e.target.value)} /></Field>
        {api.mode === 'demo' && <p className="mt-2 text-xs muted">Demo: refunds are recorded only. Production must call the processor's refund API.</p>}
        <button className="btn-primary mt-4 w-full" disabled={act.busy} onClick={async () => { const ok = await act.run(async () => { await api.refund(refund!.id, Math.round(Number(amt) * 100)); return true; }); if (ok) { setRefund(null); reload(); } }}>Issue refund</button>
      </Modal>
    </div>
  );
}
