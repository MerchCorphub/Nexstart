import { Download, Info, ShieldCheck } from 'lucide-react';
import { api } from '@/lib/api';
import type { Report } from '@/lib/types';
import { RECOMMENDATIONS, REPORT_TEXT_SECTIONS } from '@/lib/types';
import { reportPdf, type ReportBundle } from '@/lib/pdf';
import { computeOverall } from '@/lib/scoring';
import { fmtDate } from '@/lib/workflow';
import { Badge, Card, NexFitMark } from './ui';

export async function loadReportBundle(caseId: string, report?: Report | null): Promise<ReportBundle | null> {
  const kase = await api.getCase(caseId);
  if (!kase) return null;
  const r = report ?? (await api.getReport(caseId));
  if (!r) return null;
  const [athlete, pkgs, criteria, wv, analyst, films] = await Promise.all([
    api.getAthlete(kase.athlete_id), api.listPackages(true), api.listCriteria(kase.sport), api.getWeightVersion(r.weight_version_id), api.getCaseAnalyst(caseId).catch(() => null), api.listFilms(caseId),
  ]);
  if (!athlete || !wv) return null;
  return { report: r, kase, athlete, pkg: pkgs.find((p) => p.id === kase.package_id)!, criteria, wv, analyst, films };
}

export function downloadPdf(b: ReportBundle) {
  reportPdf(b).save(`NexFit-${b.kase.case_number}-${b.athlete.last_name || b.athlete.first_name}.pdf`);
}

export function ScoreDial({ value, label }: { value: number | null; label: string | null }) {
  const pct = value ?? 0;
  const r = 52, c = 2 * Math.PI * r;
  return (
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 120 120" className="h-28 w-28 shrink-0" aria-label={value == null ? 'No overall score' : `Overall ${value}`}>
        <circle cx="60" cy="60" r={r} fill="none" stroke="#E5E9EE" strokeWidth="12" />
        {value != null && <circle cx="60" cy="60" r={r} fill="none" stroke="#F49A32" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${(pct / 100) * c} ${c}`} transform="rotate(-90 60 60)" />}
        <text x="60" y="64" textAnchor="middle" className="fill-navy" style={{ font: 'italic 900 28px Inter, sans-serif' }}>{value == null ? '—' : `${Math.round(value)}%`}</text>
        <text x="60" y="80" textAnchor="middle" fill="#64707D" style={{ font: '700 8px Inter, sans-serif', letterSpacing: 1 }}>PROGRAM FIT</text>
      </svg>
      <div><div className="section-title">Compatibility rating</div><div className="text-lg font-bold text-navy">{label ?? 'Not issued'}</div>{value == null && <div className="text-sm muted">Insufficient evidence for an overall score.</div>}</div>
    </div>
  );
}

/** Full report view. `staff` shows draft banners and internal fields. */
export function ReportView({ b, staff = false, onDownload }: { b: ReportBundle; staff?: boolean; onDownload?: () => void }) {
  const { report: r, criteria, wv, kase, athlete, analyst, films } = b;
  const live = computeOverall(r.scores, wv);
  const resp = (k: string) => { const v = kase.responses[k]; return Array.isArray(v) ? v.join(', ') : (v || '—'); };
  return (
    <div className="space-y-4">
      {staff && r.status !== 'published' && <div className="rounded-xl bg-violet-50 px-4 py-2 text-sm font-semibold text-violet-800">Draft preview · v{r.version} · status: {r.status.replace('_', ' ')} · not visible to the athlete</div>}
      <Card className="overflow-hidden">
        <div className="bg-navy px-5 py-6 text-white sm:px-7">
          <div className="flex items-center gap-2"><NexFitMark light className="text-xl" /><span className="text-sm font-semibold text-slate-300">Match Report</span></div>
          <div className="mt-1 text-2xl font-bold text-white">{athlete.first_name} {athlete.last_name}</div>
          <div className="mt-1 text-sm text-slate-300">NexID {athlete.nexid} · {b.pkg.name} · {kase.case_number} · {r.published_at ? `Published ${fmtDate(r.published_at)}` : 'Unpublished'}</div>
        </div>
        <div className="grid gap-5 p-5 sm:p-7 md:grid-cols-[auto,1fr] md:items-center">
          <ScoreDial value={live.overall} label={live.classification} />
          <div>
            <div className="section-title mb-2">Recommendations</div>
            <div className="space-y-1.5">{r.recommendations.length ? r.recommendations.map((x) => <div key={x} className="flex gap-2 text-sm"><span className="chip h-fit bg-navy text-white">{x}</span><span>{RECOMMENDATIONS[x]}</span></div>) : <span className="text-sm muted">None selected yet</span>}</div>
            {r.recommendations.includes('EXPLORE') && <p className="mt-2 text-xs muted">EXPLORE is not an instruction to transfer or leave a team.</p>}
          </div>
        </div>
        {onDownload && <div className="border-t border-slate-100 px-5 py-3 sm:px-7"><button className="btn-primary btn-sm" onClick={onDownload}><Download className="h-4 w-4" />Download PDF</button></div>}
      </Card>

      <Card className="p-5 sm:p-7">
        <h2 className="text-lg font-bold">Compatibility assessment</h2>
        <p className="text-sm muted">Each category scored 0–100 by a qualified analyst. Weighted by scoring version v{wv.version}. Coverage {live.coverage}%.</p>
        <div className="mt-4 space-y-3">
          {criteria.map((cr) => {
            const s = r.scores.find((x) => x.key === cr.key);
            const na = !s || s.not_assessed || s.score == null;
            return (
              <div key={cr.key}>
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="font-semibold text-navy">{cr.label} <span className="font-normal muted">· {wv.weights[cr.key]}%</span></span><span className="flex items-center gap-2">{s?.confidence && <Badge>{s.confidence} confidence</Badge>}<span className="font-bold text-navy">{na ? 'Not assessed' : s!.score}</span></span></div>
                <div className="mt-1 h-2 rounded-full bg-slate-200">{!na && <div className={`h-full rounded-full ${s!.score! >= 70 ? 'bg-emerald-500' : 'bg-brand'}`} style={{ width: `${s!.score}%` }} />}</div>
                {s?.notes && <p className="mt-1 text-sm text-slate-600">{s.notes}</p>}
              </div>
            );
          })}
        </div>
      </Card>

      <Card className="p-5 sm:p-7">
        <h2 className="text-lg font-bold">Athlete-reported information</h2>
        <p className="mb-3 flex items-center gap-1.5 text-xs muted"><Info className="h-3.5 w-3.5" />Reported by the athlete; not independently verified.</p>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          {[['Preferred style', 'b_style'], ['Preferred role', 'b_off_role'], ['Reported team offense', 'c_offense'], ['Reported team defense', 'c_defense'], ['Assigned position (reported)', 'c_assigned_pos'], ['Role clarity', 'd_clarity'], ['Situations to evaluate', 'd_situations'], ['Coach feedback', 'e_feedback']].map(([l, k]) => <div key={k}><dt className="section-title">{l}</dt><dd className="mt-0.5">{resp(k)}</dd></div>)}
        </dl>
      </Card>

      <Card className="p-5 sm:p-7">
        <h2 className="text-lg font-bold">Game film evaluation</h2>
        <div className="mt-2 space-y-1 text-sm muted">{films.map((f, i) => <div key={f.id}>Game {i + 1}: {f.game_date || 'date n/a'} vs {f.opponent} · #{f.jersey} · {f.position}</div>)}</div>
        <div className="mt-4 space-y-4">
          {Object.entries(r.film_eval).filter(([, v]) => v.observation || v.interpretation).map(([area, v]) => (
            <div key={area} className="rounded-xl bg-mist p-4 text-sm">
              <div className="font-semibold text-navy">{area}</div>
              {v.observation && <p className="mt-1"><span className="chip mr-1.5 bg-sky-100 text-sky-800">Observation</span>{v.observation}</p>}
              {v.interpretation && <p className="mt-1.5"><span className="chip mr-1.5 bg-violet-100 text-violet-800">Interpretation</span>{v.interpretation}</p>}
            </div>
          ))}
        </div>
      </Card>

      <Card className="divide-y divide-slate-100">
        {REPORT_TEXT_SECTIONS.filter(([k]) => r.sections[k]).map(([k, label]) => (
          <section key={k} className="p-5 sm:px-7"><h3 className="font-bold">{label}</h3><p className="mt-1 whitespace-pre-line text-[15px] text-slate-700">{r.sections[k]}</p></section>
        ))}
      </Card>

      <Card className="p-5 sm:p-7">
        <h2 className="flex items-center gap-2 text-lg font-bold"><ShieldCheck className="h-5 w-5 text-brand-dark" />Analyst credentials and approval</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="section-title">Analyst</dt><dd>{analyst?.display_name ?? 'NexStart analyst'}</dd></div>
          <div><dt className="section-title">Credentials</dt><dd>{analyst?.credentials || '—'}</dd></div>
          <div><dt className="section-title">Qualifications</dt><dd>{analyst?.qualifications.join('; ') || '—'}</dd></div>
          <div><dt className="section-title">Quality review</dt><dd>{r.status === 'published' ? `Approved · ${fmtDate(r.published_at)}` : 'Pending'}</dd></div>
        </dl>
        <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">The NexFit Compatibility Index and its classifications are provisional. This report is a professional assessment of current fit based on the information and footage provided — not a scientifically validated prediction of future athletic success. NexStart does not guarantee recruitment, scholarships, contracts or roster placement.</p>
      </Card>
    </div>
  );
}
