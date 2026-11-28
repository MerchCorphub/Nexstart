import { useEffect, useState } from 'react';
import { Plus, Trash2, Search, ChevronDown, ChevronUp } from 'lucide-react';
import { api } from '@/lib/api';
import { resetDemo } from '@/lib/api/demo';
import { useAuth } from '@/lib/auth';
import { Alert, Badge, Card, Empty, Field, Input, Modal, PageHeader, Select, Spinner, Textarea, Toast, VerifiedTag, useAction, useLoad } from '@/components/ui';
import type { Analyst, Athlete, Classification, Criterion, FeatureFlags, Package, QSection, QuestionnaireTemplate, Role, SystemEntry, QuestionType } from '@/lib/types';
import { validateWeights, weightsTotal } from '@/lib/scoring';
import { fmtDate, fmtDateTime, money } from '@/lib/workflow';

const ROLES: Role[] = ['athlete', 'guardian', 'analyst', 'admin', 'super_admin'];

export function AdminUsers() {
  const { is } = useAuth();
  const { data, loading, reload } = useLoad(async () => ({ users: await api.listProfiles(), athletes: await api.listAthletes() }), []);
  const [q, setQ] = useState('');
  const [verify, setVerify] = useState<Athlete | null>(null);
  const act = useAction();
  if (loading || !data) return <Spinner />;
  const list = data.users.filter((u) => `${u.full_name} ${u.email}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <PageHeader title="User accounts" subtitle={is('super_admin') ? 'You can manage administrator permissions.' : 'Only super administrators can grant or revoke administrator roles.'} />
      {act.error && <div className="mb-4"><Alert kind="error">{act.error}</Alert></div>}
      <div className="relative mb-4"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" /><Input className="pl-9" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="space-y-2">{list.map((u) => { const ath = data.athletes.find((a) => a.id === u.id); return (
        <Card key={u.id} className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><div className="font-semibold text-navy">{u.full_name}{ath?.is_minor && <> <Badge tone="amber">Minor</Badge></>}{ath && <> <Badge tone={ath.status === 'active' ? 'green' : 'amber'}>{ath.status.replace('_', ' ')}</Badge></>}</div><div className="text-sm muted">{u.email} · joined {fmtDate(u.created_at)}</div></div>
            {ath && <button className="btn-outline btn-sm" onClick={() => setVerify(ath)}>Verify profile items</button>}</div>
          <div className="mt-3 flex flex-wrap gap-2">{ROLES.map((r) => { const on = u.roles.includes(r); return <button key={r} disabled={act.busy} onClick={async () => { await act.run(() => api.setRoles(u.id, on ? u.roles.filter((x) => x !== r) : [...u.roles, r])); reload(); }} className={`chip px-3 py-1.5 text-xs ${on ? 'bg-navy text-white' : 'bg-slate-100 text-slate-600'}`}>{r.replace('_', ' ')}</button>; })}</div>
        </Card>); })}</div>
      {verify && <VerifyModal a={verify} onClose={() => { setVerify(null); reload(); }} />}
    </div>
  );
}

function VerifyModal({ a, onClose }: { a: Athlete; onClose: () => void }) {
  const [x, setX] = useState(a);
  const act = useAction();
  const toggle = <K extends 'team_history' | 'achievements' | 'stats'>(k: K, id: string) => setX({ ...x, [k]: (x[k] as { id: string; verified: boolean }[]).map((r) => (r.id === id ? { ...r, verified: !r.verified } : r)) });
  return (
    <Modal open onClose={onClose} title={`Verify — ${a.first_name} ${a.last_name}`} wide>
      <p className="text-sm muted">Mark items verified only after confirming them with an independent source.</p>
      {act.error && <Alert kind="error">{act.error}</Alert>}
      {(['team_history', 'achievements', 'stats'] as const).map((k) => (
        <div key={k} className="mt-4"><div className="section-title mb-2">{k.replace('_', ' ')}</div>
          {(x[k] as any[]).length === 0 ? <p className="text-sm muted">None</p> : (x[k] as any[]).map((r) => <label key={r.id} className="flex items-center justify-between gap-2 border-b border-slate-100 py-2 text-sm"><span>{r.team ?? r.title ?? r.label} {r.season ?? r.year ?? r.value}</span><span className="flex items-center gap-2"><VerifiedTag verified={r.verified} /><input type="checkbox" className="h-4 w-4 accent-[#F49A32]" checked={r.verified} onChange={() => toggle(k, r.id)} /></span></label>)}
        </div>
      ))}
      <button className="btn-primary mt-5 w-full" disabled={act.busy} onClick={async () => { const r = await act.run(() => api.updateAthlete(x.id, { team_history: x.team_history, achievements: x.achievements, stats: x.stats })); if (r) onClose(); }}>Save verification</button>
    </Modal>
  );
}

export function AdminGuardians() {
  const { data, loading, reload } = useLoad(async () => ({ consents: await api.listConsents(), athletes: await api.listAthletes() }), []);
  const act = useAction();
  if (loading || !data) return <Spinner />;
  return (
    <div>
      <PageHeader title="Parent & guardian consent" subtitle="Minor accounts stay inactive until a guardian verifies consent from a confirmed email." />
      {act.error && <Alert kind="error">{act.error}</Alert>}
      <Card className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm"><thead className="bg-mist text-left text-xs uppercase tracking-wider text-slate-500"><tr>{['Athlete', 'Guardian', 'Relationship', 'Requested', 'Status', ''].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">{data.consents.map((c) => { const a = data.athletes.find((x) => x.id === c.athlete_id); return (
          <tr key={c.id}><td className="px-4 py-3">{a ? `${a.first_name} ${a.last_name}` : '—'}</td><td className="px-4 py-3">{c.guardian_name}<div className="text-xs muted">{c.guardian_email}</div></td><td className="px-4 py-3">{c.relationship}</td><td className="px-4 py-3">{fmtDate(c.requested_at)}</td><td className="px-4 py-3"><Badge tone={c.status === 'verified' ? 'green' : c.status === 'pending' ? 'amber' : 'slate'}>{c.status}</Badge></td>
            <td className="px-4 py-3">{c.status === 'verified' && <button className="btn-outline btn-sm" onClick={async () => { if (confirm('Revoke this consent? The minor account will be deactivated.')) { await act.run(() => api.revokeConsent(c.id)); reload(); } }}>Revoke</button>}</td></tr>); })}</tbody></table></Card>
    </div>
  );
}

export function AdminAnalysts() {
  const { data, loading, reload } = useLoad(async () => ({ analysts: await api.listAnalysts(), sports: await api.listSports() }), []);
  const [edit, setEdit] = useState<Analyst | null>(null);
  const act = useAction();
  if (loading || !data) return <Spinner />;
  return (
    <div>
      <PageHeader title="Analyst accounts" subtitle="Grant the analyst role in User accounts, then approve and set sport expertise here." />
      {data.analysts.length === 0 && <Empty title="No analysts yet" />}
      <div className="grid gap-3 md:grid-cols-2">{data.analysts.map((a) => (
        <Card key={a.id} className="p-5">
          <div className="flex items-start justify-between gap-2"><div><div className="font-bold text-navy">{a.display_name}</div><div className="text-sm muted">{a.credentials || 'No credentials listed'}</div></div><Badge tone={a.approved ? 'green' : 'amber'}>{a.approved ? 'Approved' : 'Pending'}</Badge></div>
          <div className="mt-2 flex flex-wrap gap-1">{a.sports.map((s) => <Badge key={s}>{s}</Badge>)}</div>
          {a.qualifications.length > 0 && <div className="mt-2 text-xs muted">{a.qualifications.join(' · ')}</div>}
          {a.conflicts.length > 0 && <div className="mt-2 text-xs text-amber-800">Conflicts: {a.conflicts.map((c) => c.program).join(', ')}</div>}
          <div className="mt-3 flex gap-2"><button className="btn-outline btn-sm" onClick={() => setEdit(a)}>Edit</button><button className={a.approved ? 'btn-outline btn-sm' : 'btn-primary btn-sm'} onClick={async () => { await act.run(() => api.saveAnalyst({ ...a, approved: !a.approved })); reload(); }}>{a.approved ? 'Revoke approval' : 'Approve'}</button></div>
        </Card>
      ))}</div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title="Edit analyst">
        {edit && <div className="space-y-3">
          <Field label="Display name"><Input value={edit.display_name} onChange={(e) => setEdit({ ...edit, display_name: e.target.value })} /></Field>
          <Field label="Credentials"><Textarea value={edit.credentials} onChange={(e) => setEdit({ ...edit, credentials: e.target.value })} /></Field>
          <Field label="Sport expertise"><div className="flex flex-wrap gap-2">{data.sports.map((s) => { const on = edit.sports.includes(s.key); return <button key={s.key} type="button" onClick={() => setEdit({ ...edit, sports: on ? edit.sports.filter((x) => x !== s.key) : [...edit.sports, s.key] })} className={`chip px-3 py-1.5 ${on ? 'bg-navy text-white' : 'bg-slate-100'}`}>{s.name}</button>; })}</div></Field>
          <Field label="Qualifications (one per line)"><Textarea value={edit.qualifications.join('\n')} onChange={(e) => setEdit({ ...edit, qualifications: e.target.value.split('\n').filter(Boolean) })} /></Field>
          <button className="btn-primary w-full" onClick={async () => { await act.run(() => api.saveAnalyst(edit)); setEdit(null); reload(); }}>Save</button>
        </div>}
      </Modal>
    </div>
  );
}

export function AdminSports() {
  const { data, loading, reload } = useLoad(() => api.listSports(), []);
  const [edit, setEdit] = useState<{ key: string; name: string; active: boolean; positions: string; levels: string; id?: string } | null>(null);
  const act = useAction();
  if (loading || !data) return <Spinner />;
  return (
    <div>
      <PageHeader title="Sports & positions" subtitle="Add sports without redesigning the application. Activate NexFit assessments per sport once its questionnaire, criteria and weights exist." action={<button className="btn-primary" onClick={() => setEdit({ key: '', name: '', active: false, positions: '', levels: '' })}><Plus className="h-4 w-4" />Add sport</button>} />
      {act.error && <Alert kind="error">{act.error}</Alert>}
      <div className="grid gap-3 md:grid-cols-2">{data.map((s) => (
        <Card key={s.key} className="p-5"><div className="flex items-center justify-between"><div className="font-bold text-navy">{s.name}</div><Badge tone={s.active ? 'green' : 'slate'}>{s.active ? 'Assessments active' : 'Profiles only'}</Badge></div>
          <div className="mt-2 text-xs muted">{s.positions.length} positions · {s.levels.length} levels</div>
          <button className="btn-outline btn-sm mt-3" onClick={() => setEdit({ ...s, positions: s.positions.join('\n'), levels: s.levels.join('\n') })}>Edit</button></Card>
      ))}</div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit sport' : 'Add sport'}>
        {edit && <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); const r = await act.run(() => api.saveSport({ id: edit.id, key: edit.key, name: edit.name, active: edit.active, positions: edit.positions.split('\n').map((x) => x.trim()).filter(Boolean), levels: edit.levels.split('\n').map((x) => x.trim()).filter(Boolean) })); if (r) { setEdit(null); reload(); } }}>
          <Field label="Key" hint="Lowercase identifier, e.g. lacrosse"><Input required pattern="[a-z_]+" disabled={!!edit.id} value={edit.key} onChange={(e) => setEdit({ ...edit, key: e.target.value })} /></Field>
          <Field label="Name"><Input required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Field label="Positions (one per line)"><Textarea rows={5} value={edit.positions} onChange={(e) => setEdit({ ...edit, positions: e.target.value })} /></Field>
          <Field label="Competition levels (one per line)"><Textarea rows={4} value={edit.levels} onChange={(e) => setEdit({ ...edit, levels: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[#F49A32]" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} />NexFit assessments active</label>
          <button className="btn-primary w-full">Save sport</button>
        </form>}
      </Modal>
    </div>
  );
}

const QTYPES: QuestionType[] = ['text', 'textarea', 'select', 'multiselect', 'number'];
export function AdminQuestionnaires() {
  const { data: sports } = useLoad(() => api.listSports(), []);
  const [sport, setSport] = useState('basketball');
  const { data, loading, reload } = useLoad(() => api.getTemplate(sport), [sport]);
  const [t, setT] = useState<QuestionnaireTemplate | null>(null);
  const [openSec, setOpenSec] = useState<string | null>('A');
  const [toast, setToast] = useState<string | null>(null);
  const act = useAction();
  useEffect(() => setT(data ? structuredClone(data) : null), [data]);
  const updSec = (i: number, p: Partial<QSection>) => setT({ ...t!, sections: t!.sections.map((s, j) => (j === i ? { ...s, ...p } : s)) });
  return (
    <div>
      <PageHeader title="Questionnaires" subtitle="Edit questions without code changes. Publishing creates a new version; existing cases keep the version they started with." action={t && <button className="btn-primary" disabled={act.busy} onClick={async () => { const r = await act.run(() => api.saveTemplate(t)); if (r) { setToast(`Published v${r.version}`); reload(); } }}>Publish new version</button>} />
      <div className="mb-4 flex items-center gap-3"><Select className="sm:w-60" value={sport} onChange={(e) => setSport(e.target.value)} options={(sports ?? []).map((s) => ({ value: s.key, label: s.name }))} />{t && <Badge>Current v{t.version}</Badge>}</div>
      {act.error && <div className="mb-4"><Alert kind="error">{act.error}</Alert></div>}
      {loading ? <Spinner /> : !t ? (
        <Empty title="No questionnaire for this sport" action={<button className="btn-primary" onClick={() => setT({ id: '', sport, name: `NexFit ${sport} Questionnaire`, version: 0, active: true, sections: [{ key: 'A', title: 'Athlete information', questions: [] }] })}>Create questionnaire</button>} />
      ) : (
        <div className="space-y-3">
          {t.sections.map((s, i) => (
            <Card key={i} className="p-4">
              <button className="flex w-full items-center justify-between text-left" onClick={() => setOpenSec(openSec === s.key ? null : s.key)}><span className="font-bold text-navy">Section {s.key} — {s.title} <span className="font-normal muted">({s.questions.length})</span></span>{openSec === s.key ? <ChevronUp /> : <ChevronDown />}</button>
              {openSec === s.key && <div className="mt-3 space-y-3">
                <div className="grid gap-2 sm:grid-cols-[80px,1fr]"><Input aria-label="Section key" value={s.key} onChange={(e) => updSec(i, { key: e.target.value })} /><Input aria-label="Section title" value={s.title} onChange={(e) => updSec(i, { title: e.target.value })} /></div>
                <Input placeholder="Section description" value={s.description ?? ''} onChange={(e) => updSec(i, { description: e.target.value })} />
                {s.questions.map((q, k) => (
                  <div key={k} className="rounded-xl bg-mist p-3">
                    <div className="grid gap-2 sm:grid-cols-[1fr,150px]"><Input aria-label="Question label" value={q.label} onChange={(e) => updSec(i, { questions: s.questions.map((x, z) => (z === k ? { ...x, label: e.target.value } : x)) })} /><Select aria-label="Question type" value={q.type} onChange={(e) => updSec(i, { questions: s.questions.map((x, z) => (z === k ? { ...x, type: e.target.value as QuestionType } : x)) })} options={QTYPES} /></div>
                    {(q.type === 'select' || q.type === 'multiselect') && <Textarea className="mt-2" rows={2} placeholder="Options, one per line" value={(q.options ?? []).join('\n')} onChange={(e) => updSec(i, { questions: s.questions.map((x, z) => (z === k ? { ...x, options: e.target.value.split('\n').filter(Boolean) } : x)) })} />}
                    <div className="mt-2 flex flex-wrap items-center gap-4 text-sm">
                      <span className="font-mono text-xs muted">{q.key}</span>
                      <label className="flex items-center gap-1.5"><input type="checkbox" className="accent-[#F49A32]" checked={!!q.required} onChange={(e) => updSec(i, { questions: s.questions.map((x, z) => (z === k ? { ...x, required: e.target.checked } : x)) })} />Required</label>
                      <label className="flex items-center gap-1.5"><input type="checkbox" className="accent-[#F49A32]" checked={!!q.allowNotSure} onChange={(e) => updSec(i, { questions: s.questions.map((x, z) => (z === k ? { ...x, allowNotSure: e.target.checked } : x)) })} />"Not sure" option</label>
                      <button className="ml-auto text-red-600" aria-label="Remove question" onClick={() => updSec(i, { questions: s.questions.filter((_, z) => z !== k) })}><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </div>
                ))}
                <button className="btn-outline btn-sm" onClick={() => updSec(i, { questions: [...s.questions, { key: `${s.key.toLowerCase()}_q${Date.now().toString(36)}`, label: 'New question', type: 'text' }] })}><Plus className="h-4 w-4" />Add question</button>
              </div>}
            </Card>
          ))}
          <button className="btn-outline" onClick={() => setT({ ...t, sections: [...t.sections, { key: String.fromCharCode(65 + t.sections.length), title: 'New section', questions: [] }] })}><Plus className="h-4 w-4" />Add section</button>
        </div>
      )}
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

export function AdminScoring() {
  const sport = 'basketball';
  const { data, loading, reload } = useLoad(async () => ({ criteria: await api.listCriteria(sport), wv: await api.getActiveWeights(sport), versions: await api.listWeightVersions(sport) }), []);
  const [crit, setCrit] = useState<Criterion[]>([]);
  const [w, setW] = useState<Record<string, number>>({});
  const [cls, setCls] = useState<Classification[]>([]);
  const [minCov, setMinCov] = useState(70);
  const [toast, setToast] = useState<string | null>(null);
  const act = useAction();
  useEffect(() => { if (data) { setCrit(data.criteria); setW(data.wv?.weights ?? {}); setCls(data.wv?.classifications ?? []); setMinCov(data.wv?.min_coverage ?? 70); } }, [data]);
  if (loading || !data) return <Spinner />;
  const total = weightsTotal(w);
  const err = validateWeights(Object.fromEntries(crit.map((c) => [c.key, w[c.key] ?? 0])));
  return (
    <div className="space-y-4">
      <PageHeader title="Evaluation criteria & compatibility weights" subtitle="Basketball · classifications are provisional and adjustable. Publishing creates a new version; reports keep the version they were scored with." />
      {act.error && <Alert kind="error">{act.error}</Alert>}
      <Card className="p-5">
        <div className="flex items-center justify-between"><h2 className="font-bold">Category weights</h2><Badge tone={total === 100 ? 'green' : 'red'}>Total {total}%</Badge></div>
        <div className="mt-3 space-y-3">{crit.map((c, i) => (
          <div key={c.key} className="rounded-xl bg-mist p-3">
            <div className="grid gap-2 sm:grid-cols-[1fr,110px]"><Input aria-label="Criterion label" value={c.label} onChange={(e) => setCrit(crit.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} /><div className="flex items-center gap-1"><Input type="number" min={0} max={100} aria-label={`${c.label} weight`} value={w[c.key] ?? 0} onChange={(e) => setW({ ...w, [c.key]: Number(e.target.value) })} /><span>%</span></div></div>
            <Textarea className="mt-2" rows={2} placeholder="Description" value={c.description} onChange={(e) => setCrit(crit.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
            <Textarea className="mt-2" rows={2} placeholder="Evaluation criteria guidance for analysts" value={c.guidance} onChange={(e) => setCrit(crit.map((x, j) => (j === i ? { ...x, guidance: e.target.value } : x)))} />
          </div>
        ))}</div>
        {err && <div className="mt-3"><Alert kind="warn">{err}</Alert></div>}
      </Card>
      <Card className="p-5">
        <h2 className="font-bold">Classifications</h2>
        <div className="mt-3 space-y-2">{cls.map((c, i) => <div key={i} className="grid grid-cols-[90px,1fr,40px] items-center gap-2"><Input type="number" aria-label="Minimum score" value={c.min} onChange={(e) => setCls(cls.map((x, j) => (j === i ? { ...x, min: Number(e.target.value) } : x)))} /><Input aria-label="Label" value={c.label} onChange={(e) => setCls(cls.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} /><button className="text-red-600" aria-label="Remove" onClick={() => setCls(cls.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></button></div>)}</div>
        <button className="btn-outline btn-sm mt-2" onClick={() => setCls([...cls, { min: 0, label: '' }])}><Plus className="h-4 w-4" />Add band</button>
        <div className="mt-4 max-w-xs"><Field label="Minimum assessed coverage (%)" hint="Below this, no overall score is issued."><Input type="number" min={0} max={100} value={minCov} onChange={(e) => setMinCov(Number(e.target.value))} /></Field></div>
      </Card>
      <div className="flex flex-wrap gap-2">
        <button className="btn-outline" disabled={act.busy} onClick={async () => { const ok = await act.run(async () => { await api.saveCriteria(sport, crit); return true; }); if (ok) setToast('Criteria saved'); }}>Save criteria text</button>
        <button className="btn-primary" disabled={!!err || act.busy} onClick={async () => { const r = await act.run(async () => { await api.saveCriteria(sport, crit); return api.publishWeights(sport, Object.fromEntries(crit.map((c) => [c.key, w[c.key] ?? 0])), cls, minCov); }); if (r) { setToast(`Published weights v${r.version}`); reload(); } }}>Publish weights version</button>
      </div>
      <Card className="p-5"><div className="section-title">Version history</div>{data.versions.map((v) => <div key={v.id} className="mt-2 flex justify-between text-sm"><span>v{v.version} {v.active && <Badge tone="green">active</Badge>}</span><span className="muted">{fmtDate(v.created_at)}</span></div>)}</Card>
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

export function AdminPackages() {
  const { data, loading, reload } = useLoad(() => api.listPackages(true), []);
  const [edit, setEdit] = useState<(Package & { price: string; featuresText: string }) | null>(null);
  const act = useAction();
  if (loading || !data) return <Spinner />;
  return (
    <div>
      <PageHeader title="Assessment packages & pricing" subtitle="Price changes apply to new cases immediately — no code changes required." />
      <div className="grid gap-3 md:grid-cols-2">{data.map((p) => (
        <Card key={p.id} className="p-5"><div className="flex items-start justify-between"><div><div className="font-bold text-navy">{p.name}</div><div className="text-sm muted">{p.film_games} game{p.film_games === 1 ? '' : 's'} · {p.self_assessment ? 'self-assessment' : 'analyst reviewed'}</div></div><div className="text-right"><div className="text-xl font-extrabold text-navy">{money(p.price_cents)}</div><Badge tone={p.active ? 'green' : 'slate'}>{p.active ? 'Active' : 'Hidden'}</Badge></div></div>
          <button className="btn-outline btn-sm mt-3" onClick={() => setEdit({ ...p, price: String(p.price_cents / 100), featuresText: p.features.join('\n') })}>Edit</button></Card>
      ))}</div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title="Edit package">
        {edit && <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); const { price, featuresText, ...p } = edit; const r = await act.run(() => api.savePackage({ ...p, price_cents: Math.round(Number(price) * 100), features: featuresText.split('\n').filter(Boolean) })); if (r) { setEdit(null); reload(); } }}>
          {act.error && <Alert kind="error">{act.error}</Alert>}
          <Field label="Name"><Input required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Field label="Price (USD)"><Input type="number" step="0.01" min="0" required value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} /></Field>
          <Field label="Description"><Textarea value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
          <Field label="Features (one per line)"><Textarea rows={5} value={edit.featuresText} onChange={(e) => setEdit({ ...edit, featuresText: e.target.value })} /></Field>
          <Field label="Full games of film required"><Input type="number" min={0} max={4} value={edit.film_games} onChange={(e) => setEdit({ ...edit, film_games: Number(e.target.value) })} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[#F49A32]" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} />Available for purchase</label>
          <button className="btn-primary w-full" disabled={act.busy}>Save package</button>
        </form>}
      </Modal>
    </div>
  );
}

const BLANK_SYS: SystemEntry = { id: '', sport: 'basketball', kind: 'offense', name: '', description: '', responsibilities: '', attributes: '', skills: '', advantages: '', challenges: '', tags: [] };
export function AdminLibrary() {
  const { data, loading, reload } = useLoad(() => api.listLibrary(), []);
  const { data: sports } = useLoad(() => api.listSports(), []);
  const [edit, setEdit] = useState<SystemEntry | null>(null);
  const act = useAction();
  if (loading || !data) return <Spinner />;
  return (
    <div>
      <PageHeader title="Content library" subtitle="Educational system library for every sport." action={<button className="btn-primary" onClick={() => setEdit(BLANK_SYS)}><Plus className="h-4 w-4" />Add system</button>} />
      <Card className="divide-y divide-slate-100">{data.map((e) => <div key={e.id} className="flex items-center justify-between gap-3 p-4"><div><div className="font-semibold text-navy">{e.name}</div><div className="text-xs muted">{e.sport} · {e.kind}</div></div><div className="flex gap-1"><button className="btn-outline btn-sm" onClick={() => setEdit(e)}>Edit</button><button className="btn-ghost btn-sm text-red-600" aria-label="Delete" onClick={async () => { if (confirm(`Delete ${e.name}?`)) { await api.deleteLibraryEntry(e.id); reload(); } }}><Trash2 className="h-4 w-4" /></button></div></div>)}</Card>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit system' : 'Add system'} wide>
        {edit && <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); const r = await act.run(() => api.saveLibraryEntry(edit)); if (r) { setEdit(null); reload(); } }}>
          {act.error && <Alert kind="error">{act.error}</Alert>}
          <div className="grid gap-3 sm:grid-cols-3"><Field label="Name"><Input required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field><Field label="Sport"><Select value={edit.sport} onChange={(e) => setEdit({ ...edit, sport: e.target.value })} options={(sports ?? []).map((s) => ({ value: s.key, label: s.name }))} /></Field><Field label="Kind"><Select value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value as 'offense' })} options={[{ value: 'offense', label: 'Offense' }, { value: 'defense', label: 'Defense' }]} /></Field></div>
          {(['description', 'responsibilities', 'attributes', 'skills', 'advantages', 'challenges'] as const).map((k) => <Field key={k} label={k[0].toUpperCase() + k.slice(1)}><Textarea rows={2} value={edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} /></Field>)}
          <Field label="Tags (comma-separated)" hint="Used only for Discovery educational suggestions."><Input value={edit.tags.join(', ')} onChange={(e) => setEdit({ ...edit, tags: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} /></Field>
          <button className="btn-primary w-full">Save</button>
        </form>}
      </Modal>
    </div>
  );
}

export function AdminPrivacy() {
  const { data, loading, reload } = useLoad(async () => ({ reqs: await api.listPrivacyRequests(), users: await api.listProfiles() }), []);
  if (loading || !data) return <Spinner />;
  return (
    <div>
      <PageHeader title="Privacy requests" subtitle="Data export and account deletion requests." />
      {data.reqs.length === 0 ? <Empty title="No privacy requests" /> : <Card className="divide-y divide-slate-100">{data.reqs.map((r) => { const u = data.users.find((x) => x.id === r.user_id); return <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm"><div><span className="font-semibold">{u?.full_name}</span> <span className="muted">{u?.email}</span><div className="muted">{r.kind} · {fmtDateTime(r.at)}</div></div>{r.status === 'open' ? <button className="btn-outline btn-sm" onClick={async () => { await api.completePrivacy(r.id); reload(); }}>Mark completed</button> : <Badge tone="green">completed</Badge>}</div>; })}</Card>}
      <p className="mt-3 text-xs muted">Deletion must be executed by a server-side function with the service role after identity confirmation; payment records required for tax and legal purposes are retained per the data retention policy.</p>
    </div>
  );
}

export function AdminAudit() {
  const { data, loading } = useLoad(async () => ({ logs: await api.listAuditLogs(), users: await api.listProfiles() }), []);
  if (loading || !data) return <Spinner />;
  return (
    <div>
      <PageHeader title="Audit logs" subtitle="Administrative and security-relevant actions." />
      <Card className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm"><thead className="bg-mist text-left text-xs uppercase tracking-wider text-slate-500"><tr>{['When', 'Actor', 'Action', 'Entity', 'Detail'].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">{data.logs.map((l) => <tr key={l.id}><td className="whitespace-nowrap px-4 py-2.5 muted">{fmtDateTime(l.at)}</td><td className="px-4 py-2.5">{data.users.find((u) => u.id === l.actor_id)?.full_name ?? 'system'}</td><td className="px-4 py-2.5 font-mono text-xs">{l.action}</td><td className="px-4 py-2.5 text-xs">{l.entity}</td><td className="px-4 py-2.5 text-xs muted">{l.detail}</td></tr>)}</tbody></table></Card>
    </div>
  );
}

const FLAG_INFO: Record<keyof FeatureFlags, [string, string]> = {
  payments_simulated: ['Simulated checkout', 'Allows test payments without a processor. Turn off once Stripe Checkout + verified webhooks are live.'],
  nexconnect: ['NexConnect (Phase 3)', 'Athlete social network. Enable only after moderation, abuse reporting, blocking and youth-safety restrictions are operational.'],
  nexcareer: ['NexCareer (Phase 2)', 'Career timeline and opportunities module.'],
  multi_sport_assessments: ['Multi-sport assessments', 'Allow NexFit requests for sports other than basketball (each needs a questionnaire, criteria and weights).'],
};
export function AdminSettings() {
  const { refresh } = useAuth();
  const { data, loading, reload } = useLoad(() => api.getFlags(), []);
  const act = useAction();
  if (loading || !data) return <Spinner />;
  return (
    <div className="space-y-4">
      <PageHeader title="System settings" subtitle="Feature flags keep incomplete modules disabled without structural changes." />
      {act.error && <Alert kind="error">{act.error}</Alert>}
      <Card className="divide-y divide-slate-100">{(Object.keys(FLAG_INFO) as (keyof FeatureFlags)[]).map((k) => (
        <div key={k} className="flex items-center justify-between gap-4 p-4"><div><div className="font-semibold text-navy">{FLAG_INFO[k][0]}</div><div className="text-sm muted">{FLAG_INFO[k][1]}</div></div>
          <button role="switch" aria-checked={!!data[k]} aria-label={FLAG_INFO[k][0]} onClick={async () => { await act.run(() => api.setFlag(k, !data[k])); reload(); refresh(); }} className={`relative h-7 w-12 shrink-0 rounded-full transition ${data[k] ? 'bg-brand' : 'bg-slate-300'}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${data[k] ? 'left-6' : 'left-1'}`} /></button></div>
      ))}</Card>
      <Card className="p-5"><div className="font-semibold text-navy">Data mode</div><p className="text-sm muted">{api.mode === 'demo' ? 'Demo mode — fictional data stored in this browser. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to connect the production database.' : 'Connected to Supabase.'}</p>
        {api.mode === 'demo' && <button className="btn-outline btn-sm mt-3" onClick={() => { if (confirm('Reset all demo data?')) { resetDemo(); location.href = `${import.meta.env.BASE_URL}login`; } }}>Reset demo data</button>}</Card>
    </div>
  );
}
