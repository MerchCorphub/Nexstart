// Professional downloadable NexFit report PDF, generated client-side from a published report only.
import { jsPDF } from 'jspdf';
import type { Analyst, AssessmentCase, Athlete, Criterion, Evidence, FilmSubmission, Package, Report, WeightVersion } from './types';
import { RECOMMENDATIONS, REPORT_TEXT_SECTIONS } from './types';
import { fmtDate } from './workflow';

const NAVY: [number, number, number] = [16, 30, 50];
const ORANGE: [number, number, number] = [244, 154, 50];
const GRAY: [number, number, number] = [100, 112, 125];

export interface ReportBundle {
  report: Report; kase: AssessmentCase; athlete: Athlete; pkg: Package; criteria: Criterion[]; wv: WeightVersion;
  analyst: Analyst | null; films: FilmSubmission[]; evidence?: Evidence[];
}

export function reportPdf(b: ReportBundle): jsPDF {
  const { report: r, kase: c, athlete: a, pkg, criteria, wv, analyst, films } = b;
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 54;
  let y = 0;
  const footer = () => {
    const n = doc.getNumberOfPages();
    for (let i = 2; i <= n; i++) {
      doc.setPage(i); doc.setFontSize(8); doc.setTextColor(...GRAY);
      doc.text(`NexStart · NexFit Player-Program Match Report · ${c.case_number} · Private & confidential`, M, H - 28);
      doc.text(`Page ${i - 1} of ${n - 1}`, W - M, H - 28, { align: 'right' });
    }
  };
  const ensure = (h: number) => { if (y + h > H - 60) { doc.addPage(); y = M; } };
  const heading = (num: number, t: string) => {
    ensure(90); y += 8;
    doc.setFillColor(...ORANGE); doc.rect(M, y, 3, 16, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...NAVY); doc.text(`${num}. ${t}`, M + 10, y + 12); y += 28;
  };
  const para = (t: string, size = 10) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(size); doc.setTextColor(38, 52, 66);
    for (const line of doc.splitTextToSize(t || '—', W - 2 * M)) { ensure(14); doc.text(line, M, y); y += size * 1.45; }
    y += 4;
  };
  const kv = (rows: [string, string][]) => {
    for (const [k, v] of rows) { ensure(16); doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(...GRAY); doc.text(k, M, y); doc.setFont('helvetica', 'normal'); doc.setTextColor(38, 52, 66); const lines = doc.splitTextToSize(v || '—', W - 2 * M - 170); doc.text(lines, M + 170, y); y += 14 * lines.length; }
    y += 4;
  };
  const resp = (k: string) => { const v = c.responses[k]; return Array.isArray(v) ? v.join(', ') : (v ?? ''); };

  // 1. Cover
  doc.setFillColor(...NAVY); doc.rect(0, 0, W, H, 'F');
  doc.setFillColor(...ORANGE); doc.rect(M, 140, 60, 5, 'F');
  doc.setFont('helvetica', 'bolditalic'); doc.setFontSize(34); doc.setTextColor(255, 255, 255); doc.text('Nex', M, 190); doc.setTextColor(...ORANGE); doc.text('Fit', M + doc.getTextWidth('Nex'), 190); doc.setFontSize(10); doc.text('TM', M + doc.getTextWidth('NexFit') * 34 / 10 + 2, 176);
  doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold');
  doc.setFontSize(18); doc.text('Player-Program Match Report', M, 220);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(12); doc.setTextColor(200, 210, 222);
  doc.text(`${a.first_name} ${a.last_name}`, M, 280); doc.text(`NexID ${a.nexid}`, M, 298); doc.text(`${pkg.name} · ${c.case_number}`, M, 316); doc.text(`Published ${fmtDate(r.published_at)}`, M, 334);
  if (r.overall != null) { doc.setTextColor(...ORANGE); doc.setFont('helvetica', 'bolditalic'); doc.setFontSize(54); doc.text(`${r.overall}%`, M, 430); doc.setFontSize(13); doc.setTextColor(255, 255, 255); doc.text(r.classification ?? '', M, 452); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(200, 210, 222); doc.text('NexFit Compatibility Index (0–100) · provisional classification', M, 468); }
  else { doc.setFontSize(12); doc.setTextColor(255, 255, 255); doc.text('Overall score not issued — insufficient evidence across categories.', M, 430); }
  doc.setFontSize(8.5); doc.setTextColor(170, 180, 195);
  doc.text(doc.splitTextToSize('Private and confidential. Prepared for the athlete and authorized guardian only. Not a scientifically validated prediction of future athletic success. NexStart does not guarantee recruitment, scholarships, contracts or roster placement.', W - 2 * M), M, H - 90);
  doc.setFont('helvetica', 'bolditalic'); doc.setFontSize(16); doc.setTextColor(255, 255, 255); doc.text('NexStart', M, H - 50); doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...ORANGE); doc.text('NexStart.app · Your Next Level Starts Here.', M + 80, H - 50);

  doc.addPage(); y = M;
  heading(2, 'Athlete information');
  kv([['Athlete', `${a.first_name} ${a.last_name}`], ['NexID', a.nexid], ['Sport', c.sport], ['Competition level', resp('a_level') || a.level], ['Primary / secondary position', `${resp('a_primary_pos')} / ${resp('a_secondary_pos')}`], ['Current program', a.current_team], ['Experience', `${resp('a_years')} years`], ['Average minutes', resp('a_minutes')]]);
  heading(3, 'Assessment purpose'); para(r.sections.purpose ?? '');
  heading(4, 'Athlete-reported concerns');
  para('The following is reported by the athlete and has not been independently verified.', 8.5);
  kv([['Role clarity', resp('d_clarity')], ['Playing time', resp('d_minutes')], ['Position', resp('d_position')], ['Situations to evaluate', resp('d_situations')], ['Coach feedback received', resp('e_feedback')]]);
  heading(5, 'Athlete identity profile');
  kv([['Preferred style', resp('b_style')], ['Preferred offensive role', resp('b_off_role')], ['Handle / shooting / passing', `${resp('b_handle')} / ${resp('b_shoot')} / ${resp('b_pass')}`], ['Defensive strengths', resp('b_def')], ['Preferred pace', resp('b_pace')], ['Self-identified strengths', resp('b_strengths')], ['Self-identified improvements', resp('b_improve')]]);
  heading(6, 'Observed program identity'); para(r.sections.observed_program ?? '');
  kv([['Reported offense / defense', `${resp('c_offense')} / ${resp('c_defense')}`], ['Reported assigned position', resp('c_assigned_pos')]]);
  heading(7, 'Game film evaluation');
  kv(films.map((f, i) => [`Game ${i + 1}`, `${f.game_date || 'Date n/a'} vs ${f.opponent} · #${f.jersey} · ${f.position} · ${f.minutes || '?'} min`]));
  for (const [area, v] of Object.entries(r.film_eval)) {
    if (!v.observation && !v.interpretation) continue;
    ensure(30); doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...NAVY); doc.text(area, M, y); y += 14;
    if (v.observation) para(`Observation: ${v.observation}`, 9.5);
    if (v.interpretation) para(`Analyst interpretation: ${v.interpretation}`, 9.5);
  }
  heading(8, 'Compatibility assessment');
  ensure(20); doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(...GRAY);
  doc.text('Category', M, y); doc.text('Weight', M + 250, y); doc.text('Score', M + 305, y); doc.text('Confidence', M + 355, y);
  doc.setDrawColor(220, 225, 230); doc.line(M, y + 5, W - M, y + 5); y += 18;
  for (const cr of criteria) {
    const s = r.scores.find((x) => x.key === cr.key);
    ensure(16); doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(38, 52, 66);
    doc.text(cr.label, M, y); doc.text(`${wv.weights[cr.key] ?? 0}%`, M + 250, y);
    doc.text(s?.not_assessed || s?.score == null ? 'Not assessed' : String(s.score), M + 305, y); doc.text(s?.confidence ?? '—', M + 355, y); y += 15;
  }
  y += 4;
  para(r.overall != null ? `Overall NexFit Compatibility Index: ${r.overall} — ${r.classification}. Assessed weight coverage: ${r.coverage}%.` : `No overall index issued: only ${r.coverage}% of category weight could be assessed (minimum ${wv.min_coverage}%).`, 10);
  for (const s of r.scores) { const cr = criteria.find((x) => x.key === s.key); if (s.notes) para(`${cr?.label ?? s.key}: ${s.notes}`, 9); }
  heading(9, 'Player strengths'); para(r.sections.strengths ?? '');
  heading(10, 'Skill development needs'); para(r.sections.skill_needs ?? '');
  heading(11, 'Assigned role analysis'); para(r.sections.role_analysis ?? '');
  heading(12, 'Recommended playing environments'); para(r.sections.environments ?? '');
  heading(13, 'Analyst findings'); para(r.sections.findings ?? '');
  for (const rec of r.recommendations) para(`${rec} — ${RECOMMENDATIONS[rec]}`, 10);
  if (r.recommendations.includes('EXPLORE')) para('A recommendation to explore alternatives is not an instruction to transfer or leave a team.', 8.5);
  heading(14, 'Recommended next steps'); para(r.sections.next_steps ?? '');
  heading(15, 'Development action plan'); para(r.sections.action_plan ?? '');
  heading(16, 'Assessment limitations');
  para(r.sections.limitations ?? '');
  para('This report reflects a professional assessment of the information and footage provided at the time of review. The NexFit Compatibility Index and its classifications are provisional and not a scientifically validated prediction of future athletic success. Categories without sufficient evidence are marked "not assessed" and excluded from the overall index.', 8.5);
  heading(17, 'Analyst credentials and approval');
  kv([['Analyst', analyst?.display_name ?? 'NexStart analyst'], ['Credentials', analyst?.credentials ?? ''], ['Qualifications', (analyst?.qualifications ?? []).join('; ')], ['Quality review', `Approved by NexStart administration · ${fmtDate(r.published_at)}`], ['Report version', `v${r.version}`], ['Scoring weights', `${c.sport} v${wv.version}`]]);
  void REPORT_TEXT_SECTIONS;
  footer();
  return doc;
}
