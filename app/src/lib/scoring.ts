// NexFit Compatibility Index — configurable weighted scoring engine.
// Mirrored server-side by public.compute_nexfit_overall() in the Supabase migration.
import type { CategoryScore, Classification, WeightVersion } from './types';

export function weightsTotal(weights: Record<string, number>): number {
  return Math.round(Object.values(weights).reduce((a, b) => a + (Number(b) || 0), 0) * 100) / 100;
}

export function validateWeights(weights: Record<string, number>): string | null {
  for (const [k, v] of Object.entries(weights)) {
    if (!Number.isFinite(v) || v < 0) return `Weight for "${k}" must be a non-negative number.`;
  }
  const t = weightsTotal(weights);
  return t === 100 ? null : `Weights total ${t}%. They must equal exactly 100%.`;
}

export function isAssessed(s: CategoryScore | undefined): s is CategoryScore & { score: number } {
  return !!s && !s.not_assessed && typeof s.score === 'number' && Number.isFinite(s.score);
}

export interface OverallResult {
  overall: number | null; // null = insufficient evidence; never 0 as a stand-in
  coverage: number; // % of total weight assessed
  assessedKeys: string[];
  notAssessedKeys: string[];
  classification: string | null;
  insufficient: boolean;
}

/**
 * Overall = Σ(category score × weight). Categories marked "not assessed" are excluded (never scored as 0).
 * When some categories are not assessed, the overall is computed over the assessed weight only and the
 * coverage is reported. If coverage falls below the version's minimum, no overall score is produced.
 */
export function computeOverall(scores: CategoryScore[], wv: Pick<WeightVersion, 'weights' | 'classifications' | 'min_coverage'>): OverallResult {
  const byKey = new Map(scores.map((s) => [s.key, s]));
  const assessedKeys: string[] = [];
  const notAssessedKeys: string[] = [];
  let weighted = 0;
  let assessedWeight = 0;
  for (const [key, w] of Object.entries(wv.weights)) {
    const s = byKey.get(key);
    if (isAssessed(s)) {
      const score = Math.max(0, Math.min(100, s.score));
      weighted += score * (w / 100);
      assessedWeight += w;
      assessedKeys.push(key);
    } else notAssessedKeys.push(key);
  }
  const coverage = Math.round(assessedWeight * 100) / 100;
  if (assessedWeight === 0 || coverage < wv.min_coverage) {
    return { overall: null, coverage, assessedKeys, notAssessedKeys, classification: null, insufficient: true };
  }
  const overall = Math.round(((weighted * 100) / assessedWeight) * 10) / 10;
  return { overall, coverage, assessedKeys, notAssessedKeys, classification: classify(overall, wv.classifications), insufficient: false };
}

export function classify(score: number, classes: Classification[]): string {
  const sorted = [...classes].sort((a, b) => b.min - a.min);
  return (sorted.find((c) => score >= c.min) ?? sorted[sorted.length - 1]).label;
}

/** Returns a list of problems that block an analyst from submitting a draft. */
export function scoringProblems(scores: CategoryScore[], wv: Pick<WeightVersion, 'weights'>): string[] {
  const out: string[] = [];
  const byKey = new Map(scores.map((s) => [s.key, s]));
  for (const key of Object.keys(wv.weights)) {
    const s = byKey.get(key);
    if (!s || (!s.not_assessed && s.score == null)) { out.push(`"${key}" needs a score or must be marked not assessed.`); continue; }
    if (s.not_assessed) { if (!s.notes.trim()) out.push(`"${key}" is not assessed — explain why in the notes.`); continue; }
    if (s.score! < 0 || s.score! > 100) out.push(`"${key}" score must be between 0 and 100.`);
    if (!s.confidence) out.push(`"${key}" needs a confidence level.`);
    if (!s.notes.trim()) out.push(`"${key}" needs analyst notes supporting the score.`);
  }
  return out;
}
