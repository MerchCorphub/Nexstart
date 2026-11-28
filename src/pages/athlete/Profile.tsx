import { useEffect, useState } from 'react';
import { Eye, Lock, Plus, Trash2, Camera, Pencil } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Alert, Card, Field, Input, PageHeader, Select, Spinner, Tabs, Textarea, Toast, VerifiedTag, useAction, useLoad, Badge } from '@/components/ui';
import type { Athlete, VisibilityField } from '@/lib/types';
import { VISIBILITY_FIELDS } from '@/lib/types';
import { Avatar, profileCompletion } from './Dashboard';

async function resizeImage(file: File, max: number): Promise<string> {
  const img = await createImageBitmap(file);
  const s = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}
const rid = () => crypto.randomUUID();
const VIS_LABEL: Record<VisibilityField, string> = { bio: 'Biography', measurements: 'Height & weight', team_history: 'Team history', achievements: 'Achievements', stats: 'Statistics', highlights: 'Highlight videos', goals: 'Athletic goals' };

export default function Profile() {
  const { athlete, refresh } = useAuth();
  const { data: sports } = useLoad(() => api.listSports(), []);
  const [a, setA] = useState<Athlete | null>(athlete);
  const [tab, setTab] = useState<'edit' | 'preview' | 'privacy'>('edit');
  const [toast, setToast] = useState<string | null>(null);
  const act = useAction();
  useEffect(() => setA(athlete), [athlete]);
  if (!a) return <Spinner />;
  const set = (p: Partial<Athlete>) => setA({ ...a, ...p });
  const sport = sports?.find((s) => s.key === a.primary_sport);
  const comp = profileCompletion(a);
  async function save() {
    const r = await act.run(() => api.updateAthlete(a!.id, a!));
    if (r) { await refresh(); setToast('Profile saved'); }
  }
  async function pick(kind: 'photo_url' | 'cover_url', f?: File) { if (f) set({ [kind]: await resizeImage(f, kind === 'photo_url' ? 320 : 1200) } as Partial<Athlete>); }

  return (
    <div>
      <PageHeader title="NexID" subtitle={<>Your permanent athlete identity · <span className="font-mono text-navy">{a.nexid}</span></>} action={tab !== 'preview' && <button className="btn-primary" onClick={save} disabled={act.busy}>{act.busy ? 'Saving…' : 'Save profile'}</button>} />
      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'edit', label: 'Edit profile' }, { key: 'privacy', label: 'Visibility' }, { key: 'preview', label: 'Member preview' }]} />
      {act.error && <div className="mb-4"><Alert kind="error">{act.error}</Alert></div>}
      {a.is_minor && <div className="mb-4"><Alert kind="info" title="Private by default">Because you're under 18, your profile is private. Your birth date, contact details, school schedule and precise location are never shown to other members.</Alert></div>}

      {tab === 'edit' && (
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <label className="relative block h-28 cursor-pointer bg-navy bg-cover bg-center" style={a.cover_url ? { backgroundImage: `url(${a.cover_url})` } : undefined}>
              <span className="absolute right-3 top-3 chip bg-white/90 text-navy"><Camera className="h-3.5 w-3.5" />Cover photo</span>
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => pick('cover_url', e.target.files?.[0])} />
            </label>
            <div className="-mt-10 flex items-end gap-4 px-5 pb-5">
              <label className="relative cursor-pointer rounded-2xl ring-4 ring-white"><Avatar a={a} size={84} /><span className="absolute -bottom-1 -right-1 rounded-full bg-brand p-1.5 text-navy"><Camera className="h-3.5 w-3.5" /></span><input type="file" accept="image/*" className="sr-only" onChange={(e) => pick('photo_url', e.target.files?.[0])} /></label>
              <div className="pb-1 text-sm"><div className="font-semibold">{comp.pct}% complete</div>{comp.missing.length > 0 && <div className="muted">Next: {comp.missing.slice(0, 2).join(', ')}</div>}</div>
            </div>
          </Card>

          <Card className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="First name"><Input value={a.first_name} onChange={(e) => set({ first_name: e.target.value })} /></Field>
            <Field label="Last name"><Input value={a.last_name} onChange={(e) => set({ last_name: e.target.value })} /></Field>
            <div className="sm:col-span-2"><Field label="Athlete biography"><Textarea rows={4} value={a.bio} onChange={(e) => set({ bio: e.target.value })} placeholder="Who you are as an athlete, in your own words." /></Field></div>
            <Field label="Primary sport"><Select value={a.primary_sport} onChange={(e) => set({ primary_sport: e.target.value })} options={(sports ?? []).map((s) => ({ value: s.key, label: s.name }))} /></Field>
            <Field label="Current competition level"><Select value={a.level} onChange={(e) => set({ level: e.target.value })} options={sport?.levels ?? []} /></Field>
            <Field label="Primary position"><Select value={a.primary_position} onChange={(e) => set({ primary_position: e.target.value })} options={sport?.positions ?? []} /></Field>
            <Field label="Secondary position"><Select placeholder="None" value={a.secondary_position} onChange={(e) => set({ secondary_position: e.target.value })} options={sport?.positions ?? []} /></Field>
            <div className="sm:col-span-2"><Field label="Secondary sports"><div className="flex flex-wrap gap-2">{(sports ?? []).filter((s) => s.key !== a.primary_sport).map((s) => { const on = a.secondary_sports.includes(s.key); return <button type="button" key={s.key} onClick={() => set({ secondary_sports: on ? a.secondary_sports.filter((x) => x !== s.key) : [...a.secondary_sports, s.key] })} className={`chip px-3 py-1.5 text-sm ${on ? 'bg-navy text-white' : 'bg-slate-100'}`}>{s.name}</button>; })}</div></Field></div>
            <Field label="Current team or program"><Input value={a.current_team} onChange={(e) => set({ current_team: e.target.value })} /></Field>
            <Field label="Graduation year"><Input type="number" value={a.grad_year ?? ''} onChange={(e) => set({ grad_year: e.target.value ? Number(e.target.value) : null })} /></Field>
            <Field label="Playing style"><Input value={a.playing_style} onChange={(e) => set({ playing_style: e.target.value })} placeholder="e.g. Downhill playmaking guard" /></Field>
            <div className="grid grid-cols-2 gap-3"><Field label="Height" hint="Optional"><Input value={a.height} onChange={(e) => set({ height: e.target.value })} /></Field><Field label="Weight" hint="Optional"><Input value={a.weight} onChange={(e) => set({ weight: e.target.value })} /></Field></div>
            <div className="sm:col-span-2"><Field label="Athletic goals"><Textarea value={a.goals} onChange={(e) => set({ goals: e.target.value })} /></Field></div>
          </Card>

          <ListEditor title="Team history" rows={a.team_history} onChange={(team_history) => set({ team_history })} blank={() => ({ id: rid(), team: '', season: '', level: '', verified: false })}
            cols={[['team', 'Team / program'], ['season', 'Season'], ['level', 'Level']]} />
          <ListEditor title="Career achievements" rows={a.achievements} onChange={(achievements) => set({ achievements })} blank={() => ({ id: rid(), title: '', year: '', verified: false })} cols={[['title', 'Achievement'], ['year', 'Year']]} />
          <ListEditor title="Statistics" rows={a.stats} onChange={(stats) => set({ stats })} blank={() => ({ id: rid(), label: '', value: '', verified: false })} cols={[['label', 'Statistic'], ['value', 'Value']]} />
          <ListEditor title="Highlight videos" rows={a.highlights} onChange={(highlights) => set({ highlights })} blank={() => ({ id: rid(), title: '', url: '' })} cols={[['title', 'Title'], ['url', 'Link (https://)']]} noVerify />
          <p className="text-xs muted">Information you add is marked <strong>self-reported</strong>. Only NexStart staff can mark items as independently verified; editing a verified item returns it to self-reported.</p>
          <div className="flex justify-end"><button className="btn-primary" onClick={save} disabled={act.busy}>Save profile</button></div>
        </div>
      )}

      {tab === 'privacy' && (
        <Card className="p-5">
          <h2 className="font-bold">What other members can see</h2>
          <p className="mt-1 text-sm muted">NexConnect is not active yet, so nothing is visible to other athletes today. These settings will apply when it launches. Private assessment reports are never part of your profile.</p>
          <div className="mt-4 divide-y divide-slate-100">
            {VISIBILITY_FIELDS.map((f) => (
              <div key={f} className="flex items-center justify-between py-3">
                <span className="font-medium">{VIS_LABEL[f]}</span>
                <div className="flex rounded-lg bg-slate-100 p-1 text-sm">
                  {(['private', 'members'] as const).map((v) => <button key={v} disabled={a.is_minor && v === 'members'} onClick={() => set({ visibility: { ...a.visibility, [f]: v } })} className={`rounded-md px-3 py-1.5 font-semibold disabled:opacity-40 ${a.visibility[f] === v ? 'bg-white text-navy shadow-sm' : 'text-slate-500'}`}>{v === 'private' ? 'Only me' : 'Members'}</button>)}
                </div>
              </div>
            ))}
          </div>
          {a.is_minor && <p className="mt-2 text-xs muted">Member visibility for athletes under 18 will require guardian approval and age-appropriate restrictions.</p>}
          <div className="mt-4 flex justify-end"><button className="btn-primary" onClick={save} disabled={act.busy}>Save visibility</button></div>
        </Card>
      )}

      {tab === 'preview' && <MemberPreview a={a} />}
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

function ListEditor<T extends { id: string; verified?: boolean }>({ title, rows, onChange, blank, cols, noVerify }: { title: string; rows: T[]; onChange: (r: T[]) => void; blank: () => T; cols: [keyof T & string, string][]; noVerify?: boolean }) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between"><h2 className="font-bold">{title}</h2><button className="btn-outline btn-sm" onClick={() => onChange([...rows, blank()])}><Plus className="h-4 w-4" />Add</button></div>
      <div className="mt-3 space-y-3">
        {rows.length === 0 && <p className="text-sm muted">Nothing added yet.</p>}
        {rows.map((r, i) => (
          <div key={r.id} className="rounded-xl bg-mist p-3">
            <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(140px, 1fr))` }}>
              {cols.map(([k, l]) => <Input key={k} aria-label={l} placeholder={l} value={String(r[k] ?? '')} onChange={(e) => onChange(rows.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)))} />)}
            </div>
            <div className="mt-2 flex items-center justify-between">{noVerify ? <span /> : <VerifiedTag verified={!!r.verified} />}<button className="btn-ghost btn-sm text-red-600" onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label="Remove"><Trash2 className="h-4 w-4" /></button></div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function MemberPreview({ a }: { a: Athlete }) {
  const show = (f: VisibilityField) => !a.is_minor && a.visibility[f] === 'members';
  return (
    <div className="mx-auto max-w-[390px]">
      <p className="mb-3 flex items-center gap-2 text-sm muted"><Eye className="h-4 w-4" />How your profile will appear to other members</p>
      <Card className="overflow-hidden">
        <div className="h-24 bg-navy bg-cover bg-center" style={a.cover_url ? { backgroundImage: `url(${a.cover_url})` } : undefined} />
        <div className="-mt-9 px-4 pb-5">
          <div className="w-fit rounded-2xl ring-4 ring-white"><Avatar a={a} size={72} /></div>
          <h2 className="mt-2 text-lg font-bold">{a.first_name} {a.last_name}</h2>
          <p className="text-sm muted">{a.primary_position} · {a.level}{a.current_team && ` · ${a.current_team}`}</p>
          {a.is_minor ? <div className="mt-4 flex items-center gap-2 rounded-xl bg-mist p-3 text-sm"><Lock className="h-4 w-4" />This profile is private.</div> : <>
            {show('bio') && a.bio && <p className="mt-3 text-sm">{a.bio}</p>}
            {show('measurements') && (a.height || a.weight) && <p className="mt-2 text-sm muted">{[a.height, a.weight].filter(Boolean).join(' · ')}</p>}
            {show('team_history') && a.team_history.length > 0 && <Sec t="Team history">{a.team_history.map((t) => <Row key={t.id} l={`${t.team} · ${t.season}`} v={t.verified} />)}</Sec>}
            {show('achievements') && a.achievements.length > 0 && <Sec t="Achievements">{a.achievements.map((t) => <Row key={t.id} l={`${t.title} (${t.year})`} v={t.verified} />)}</Sec>}
            {show('stats') && a.stats.length > 0 && <Sec t="Statistics">{a.stats.map((t) => <Row key={t.id} l={`${t.label}: ${t.value}`} v={t.verified} />)}</Sec>}
            {show('highlights') && a.highlights.length > 0 && <Sec t="Highlights">{a.highlights.map((h) => <a key={h.id} href={h.url} target="_blank" rel="noreferrer noopener" className="block text-sm font-semibold text-brand-dark">{h.title}</a>)}</Sec>}
            {show('goals') && a.goals && <Sec t="Goals"><p className="text-sm">{a.goals}</p></Sec>}
            {VISIBILITY_FIELDS.every((f) => !show(f)) && <p className="mt-4 text-sm muted">You've set every section to "Only me".</p>}
          </>}
          <div className="mt-4"><Badge>NexID {a.nexid}</Badge></div>
        </div>
      </Card>
      <p className="mt-3 flex items-center gap-1 text-xs muted"><Pencil className="h-3 w-3" />Edit visibility in the Visibility tab.</p>
    </div>
  );
}
const Sec = ({ t, children }: { t: string; children: React.ReactNode }) => <div className="mt-4"><div className="section-title mb-1.5">{t}</div><div className="space-y-1.5">{children}</div></div>;
const Row = ({ l, v }: { l: string; v: boolean }) => <div className="flex items-center justify-between gap-2 text-sm"><span>{l}</span><VerifiedTag verified={v} /></div>;
