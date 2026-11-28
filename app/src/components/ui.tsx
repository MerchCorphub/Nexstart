import { useEffect, useState, type ReactNode, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Info, Loader2, X, ShieldCheck, UserRound } from 'lucide-react';
import type { CaseStatus } from '@/lib/types';
import { STATUS_LABEL } from '@/lib/workflow';

export function Logo({ light = false, size = 'md' }: { light?: boolean; size?: 'sm' | 'md' | 'lg' }) {
  const cls = { sm: 'text-[22px]', md: 'text-[26px]', lg: 'text-4xl' }[size];
  return (
    <span className={`inline-flex items-start font-black italic leading-none tracking-tight ${cls} ${light ? 'text-white' : 'text-navy'}`} aria-label="NexStart">
      Nex<span className={light ? 'text-white' : 'text-navy'}>Start</span><span className="ml-0.5 text-[0.4em] font-bold not-italic text-brand">™</span>
    </span>
  );
}

/** NexFit™ product wordmark — "Fit" in athletic orange, as in the brand mockups. */
export function NexFitMark({ light = false, className = '' }: { light?: boolean; className?: string }) {
  return <span className={`inline-flex items-start font-black italic leading-none tracking-tight ${light ? 'text-white' : 'text-navy'} ${className}`}>Nex<span className="text-brand">Fit</span><span className="ml-0.5 text-[0.4em] font-bold not-italic text-brand">™</span></span>;
}

/** Numbered step circles connected by a line (brand questionnaire stepper). */
export function StepDots({ total, current, done = [], onPick, labels }: { total: number; current: number; done?: boolean[]; onPick?: (i: number) => void; labels?: string[] }) {
  return (
    <div className="flex items-center" role="list">
      {Array.from({ length: total }, (_, i) => {
        const active = i === current, complete = done[i] || i < current;
        return (
          <div key={i} className="flex flex-1 items-center last:flex-none" role="listitem">
            <button type="button" onClick={() => onPick?.(i)} disabled={!onPick} aria-label={labels?.[i] ?? `Step ${i + 1}`} aria-current={active ? 'step' : undefined}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold transition ${active ? 'border-brand bg-brand text-white ring-4 ring-brand/20' : complete ? 'border-brand bg-brand text-white' : 'border-slate-300 bg-white text-slate-500'}`}>{i + 1}</button>
            {i < total - 1 && <div className={`mx-1 h-0.5 flex-1 rounded ${i < current || done[i] ? 'bg-brand' : 'bg-slate-200'}`} />}
          </div>
        );
      })}
    </div>
  );
}

export function Card({ children, className = '', ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`card ${className}`} {...rest}>{children}</div>;
}

export function Field({ label, hint, error, children, required }: { label: string; hint?: string; error?: string; children: ReactNode; required?: boolean }) {
  return (
    <label className="block">
      <span className="label">{label}{required && <span className="text-brand-dark"> *</span>}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs muted">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}
export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={`input ${p.className ?? ''}`} />;
export const Textarea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea rows={3} {...p} className={`input ${p.className ?? ''}`} />;
export function Select({ options, placeholder = 'Select…', ...p }: SelectHTMLAttributes<HTMLSelectElement> & { options: (string | { value: string; label: string })[]; placeholder?: string }) {
  return (
    <select {...p} className={`input appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 20 20%22 fill=%22%23263442%22><path d=%22M5.5 7.5l4.5 4.5 4.5-4.5%22 stroke=%22%23263442%22 stroke-width=%221.5%22 fill=%22none%22/></svg>')] bg-[length:18px] bg-[right_12px_center] bg-no-repeat pr-10 ${p.className ?? ''}`}>
      <option value="">{placeholder}</option>
      {options.map((o) => typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return <div className="flex items-center justify-center gap-2 py-16 text-slate-500" role="status"><Loader2 className="h-5 w-5 animate-spin" />{label}…</div>;
}

export function Alert({ kind = 'info', children, title }: { kind?: 'info' | 'error' | 'success' | 'warn'; children: ReactNode; title?: string }) {
  const s = { info: 'bg-sky-50 border-sky-200 text-sky-900', error: 'bg-red-50 border-red-200 text-red-900', success: 'bg-emerald-50 border-emerald-200 text-emerald-900', warn: 'bg-amber-50 border-amber-200 text-amber-900' }[kind];
  const Icon = kind === 'error' ? AlertCircle : kind === 'success' ? CheckCircle2 : Info;
  return (
    <div className={`flex gap-3 rounded-xl border px-4 py-3 text-sm ${s}`} role={kind === 'error' ? 'alert' : 'status'}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div>{title && <div className="font-semibold">{title}</div>}{children}</div>
    </div>
  );
}

const STATUS_TONE: Partial<Record<CaseStatus, string>> = {
  draft: 'bg-slate-100 text-slate-700', awaiting_payment: 'bg-amber-100 text-amber-800', awaiting_information: 'bg-amber-100 text-amber-800',
  submitted: 'bg-sky-100 text-sky-800', analyst_assigned: 'bg-sky-100 text-sky-800', under_review: 'bg-indigo-100 text-indigo-800',
  draft_report_completed: 'bg-indigo-100 text-indigo-800', quality_review: 'bg-violet-100 text-violet-800', revision_required: 'bg-orange-100 text-orange-800',
  report_published: 'bg-emerald-100 text-emerald-800', completed: 'bg-emerald-100 text-emerald-800', cancelled: 'bg-slate-200 text-slate-600', refunded: 'bg-slate-200 text-slate-600',
};
export const StatusBadge = ({ status }: { status: CaseStatus }) => <span className={`chip ${STATUS_TONE[status] ?? 'bg-slate-100'}`}>{STATUS_LABEL[status]}</span>;
export const Badge = ({ children, tone = 'slate' }: { children: ReactNode; tone?: 'slate' | 'orange' | 'green' | 'navy' | 'amber' | 'red' }) => {
  const t = { slate: 'bg-slate-100 text-slate-700', orange: 'bg-brand-light text-[#9A5A0E]', green: 'bg-emerald-100 text-emerald-800', navy: 'bg-navy text-white', amber: 'bg-amber-100 text-amber-800', red: 'bg-red-100 text-red-800' }[tone];
  return <span className={`chip ${t}`}>{children}</span>;
};
export const VerifiedTag = ({ verified }: { verified: boolean }) => verified
  ? <span className="chip bg-emerald-50 text-emerald-700" title="Independently verified"><ShieldCheck className="h-3 w-3" />Verified</span>
  : <span className="chip bg-slate-100 text-slate-500" title="Self-reported by the athlete"><UserRound className="h-3 w-3" />Self-reported</span>;

export function PageHeader({ title, subtitle, action, back }: { title: string; subtitle?: ReactNode; action?: ReactNode; back?: { to: string; label: string } }) {
  return (
    <div className="mb-5">
      {back && <Link to={back.to} className="mb-2 inline-block text-sm font-medium text-slate-500 hover:text-navy">← {back.label}</Link>}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0"><h1 className="text-2xl font-bold sm:text-[26px]">{title}</h1>{subtitle && <p className="mt-1 text-[15px] muted">{subtitle}</p>}</div>
        {action}
      </div>
    </div>
  );
}

export function Empty({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-10 text-center">
      {icon && <div className="mb-3 rounded-2xl bg-mist p-3 text-navy">{icon}</div>}
      <h3 className="font-semibold">{title}</h3>
      {children && <p className="mt-1 max-w-sm text-sm muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy/50 sm:items-center sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal aria-label={title} className={`safe-bottom max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'}`} onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold">{title}</h2><button className="btn-ghost btn-sm" onClick={onClose} aria-label="Close"><X className="h-5 w-5" /></button></div>
        {children}
      </div>
    </div>
  );
}

export function ProgressBar({ value, className = '' }: { value: number; className?: string }) {
  return <div className={`h-2 overflow-hidden rounded-full bg-slate-200 ${className}`} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-brand transition-all" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>;
}

export function Stat({ label, value, hint, icon }: { label: string; value: ReactNode; hint?: string; icon?: ReactNode }) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between"><span className="text-sm muted">{label}</span>{icon && <span className="text-slate-400">{icon}</span>}</div>
      <div className="mt-1 text-2xl font-bold text-navy">{value}</div>
      {hint && <div className="mt-0.5 text-xs muted">{hint}</div>}
    </Card>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { key: T; label: string; badge?: ReactNode }[]; value: T; onChange: (k: T) => void }) {
  return (
    <div className="-mx-4 mb-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <div className="flex w-max gap-1 rounded-xl bg-slate-200/60 p-1" role="tablist">
        {tabs.map((t) => (
          <button key={t.key} role="tab" aria-selected={value === t.key} onClick={() => onChange(t.key)}
            className={`flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-sm font-semibold transition ${value === t.key ? 'bg-white text-navy shadow-sm' : 'text-slate-600 hover:text-navy'}`}>
            {t.label}{t.badge}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Minimal async-data hook with reload. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [n, setN] = useState(0);
  const depsKey = JSON.stringify(deps);
  const [lastKey, setLastKey] = useState(depsKey);
  // New deps (e.g. a different case id) clear old data; a plain reload keeps the current view mounted.
  if (lastKey !== depsKey) { setLastKey(depsKey); setData(null); setLoading(true); }
  useEffect(() => {
    let live = true; if (data === null) setLoading(true);
    fn().then((d) => { if (live) { setData(d); setError(null); } }).catch((e) => live && setError(e.message ?? String(e))).finally(() => live && setLoading(false));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n]);
  return { data, error, loading, reload: () => setN((x) => x + 1), setData };
}

/** Wraps an action with busy + error state. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run<T>(fn: () => Promise<T>): Promise<T | undefined> {
    setBusy(true); setError(null);
    try { return await fn(); } catch (e: any) { setError(e?.message ?? String(e)); return undefined; } finally { setBusy(false); }
  }
  return { busy, error, run, setError };
}

export function Toast({ message, onDone }: { message: string | null; onDone: () => void }) {
  useEffect(() => { if (!message) return; const t = setTimeout(onDone, 2600); return () => clearTimeout(t); }, [message, onDone]);
  if (!message) return null;
  return <div className="fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 lg:bottom-6"><div className="rounded-xl bg-navy px-4 py-2.5 text-sm font-medium text-white shadow-lg">{message}</div></div>;
}
