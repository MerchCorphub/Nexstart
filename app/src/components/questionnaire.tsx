import { useState } from 'react';
import type { Answer, QuestionnaireTemplate, Question } from '@/lib/types';
import { sectionProgress } from '@/lib/workflow';
import { Input, Select, StepDots, Textarea } from './ui';

export function QuestionInput({ q, value, onChange, disabled }: { q: Question; value: Answer | undefined; onChange: (v: Answer) => void; disabled?: boolean }) {
  const opts = [...(q.options ?? []), ...(q.allowNotSure && !(q.options ?? []).includes('Not sure') ? ['Not sure'] : [])];
  const id = `q_${q.key}`;
  if (q.type === 'textarea') return <Textarea id={id} disabled={disabled} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />;
  if (q.type === 'number') return <Input id={id} type="number" min={0} inputMode="numeric" disabled={disabled} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />;
  if (q.type === 'select') return (
    <>
      <Select id={id} disabled={disabled} options={opts} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
      {q.allowNotSure && <button type="button" disabled={disabled} className={`mt-1.5 chip ${value === 'Not sure' ? 'bg-navy text-white' : 'bg-slate-100 text-slate-600'}`} onClick={() => onChange('Not sure')}>Not sure</button>}
    </>
  );
  if (q.type === 'multiselect') {
    const arr = Array.isArray(value) ? value : [];
    return (
      <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
        {opts.map((o) => { const on = arr.includes(o); return (
          <label key={o} className={`flex min-h-[46px] cursor-pointer items-center gap-3 px-3.5 text-[15px] ${on ? 'bg-brand-light/50' : ''}`}>
            <input type="checkbox" disabled={disabled} checked={on} onChange={() => onChange(on ? arr.filter((x) => x !== o) : [...arr, o])} className="h-5 w-5 rounded accent-[#F49A32]" />{o}
          </label>); })}
      </div>
    );
  }
  return <Input id={id} disabled={disabled} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />;
}

export function QuestionnaireForm({ template, responses, onChange, readOnly }: { template: QuestionnaireTemplate; responses: Record<string, Answer>; onChange?: (r: Record<string, Answer>) => void; readOnly?: boolean }) {
  const [idx, setIdx] = useState(0);
  const prog = sectionProgress(template, responses);
  const s = template.sections[idx];
  return (
    <div>
      <div className="mb-5 text-center">
        <div className="font-bold text-navy">NexFit Application</div>
        <div className="text-sm font-semibold text-brand-dark">Step {idx + 1} of {template.sections.length} — {s.title}</div>
      </div>
      <div className="mx-auto mb-6 max-w-md"><StepDots total={template.sections.length} current={idx} done={prog.map((p) => p.answered === p.total)} onPick={setIdx} labels={template.sections.map((x) => x.title)} /></div>
      {s.description && <p className="mb-4 text-sm muted">{s.description}</p>}
      <div className="space-y-5">
        {s.questions.map((q) => (
          <div key={q.key}>
            <label htmlFor={`q_${q.key}`} className="label">{q.label}{q.required && <span className="text-brand-dark"> *</span>}</label>
            {q.help && <p className="-mt-1 mb-1.5 text-xs muted">{q.help}</p>}
            {readOnly ? <div className="rounded-xl bg-mist px-3.5 py-2.5 text-[15px]">{(Array.isArray(responses[q.key]) ? (responses[q.key] as string[]).join(', ') : (responses[q.key] as string)) || <span className="muted">—</span>}</div>
              : <QuestionInput q={q} value={responses[q.key]} onChange={(v) => onChange?.({ ...responses, [q.key]: v })} />}
          </div>
        ))}
      </div>
      <div className="mt-6 flex justify-between gap-3">
        <button className="btn-outline flex-1 sm:flex-none" disabled={idx === 0} onClick={() => { setIdx(idx - 1); scrollTo({ top: 0, behavior: 'smooth' }); }}>Back</button>
        <button className="btn-primary flex-1 sm:flex-none" disabled={idx === template.sections.length - 1} onClick={() => { setIdx(idx + 1); scrollTo({ top: 0, behavior: 'smooth' }); }}>Next</button>
      </div>
    </div>
  );
}
