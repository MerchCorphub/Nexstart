import { describe, expect, it } from 'vitest';
import { computeOverall, validateWeights, classify, scoringProblems } from './scoring';
import { BASKETBALL_WEIGHTS, DEFAULT_CLASSIFICATIONS } from '@/data/content';
import type { CategoryScore } from './types';

const wv = { weights: BASKETBALL_WEIGHTS, classifications: DEFAULT_CLASSIFICATIONS, min_coverage: 70 };
const s = (key: string, score: number | null, na = false): CategoryScore => ({ key, score, not_assessed: na, confidence: 'medium', notes: 'n', criteria_used: '' });

describe('NexFit Compatibility Index', () => {
  it('default basketball weights total 100%', () => {
    expect(validateWeights(BASKETBALL_WEIGHTS)).toBeNull();
    expect(validateWeights({ ...BASKETBALL_WEIGHTS, offense: 25 })).toMatch(/105/);
  });

  it('overall = Σ score × weight', () => {
    const scores = [s('offense', 80), s('defense', 70), s('position', 90), s('role', 60), s('readiness', 75), s('coaching', 85), s('development', 65)];
    // 80*.2 + 70*.15 + 90*.15 + 60*.15 + 75*.15 + 85*.1 + 65*.1 = 16+10.5+13.5+9+11.25+8.5+6.5 = 75.25
    const r = computeOverall(scores, wv);
    expect(r.overall).toBe(75.3);
    expect(r.coverage).toBe(100);
    expect(r.classification).toBe('Compatible with adjustments');
  });

  it('not-assessed categories are excluded, never scored as zero', () => {
    const scores = [s('offense', 80), s('defense', null, true), s('position', 80), s('role', 80), s('readiness', 80), s('coaching', 80), s('development', 80)];
    const r = computeOverall(scores, wv);
    expect(r.overall).toBe(80);
    expect(r.coverage).toBe(85);
    expect(r.notAssessedKeys).toEqual(['defense']);
  });

  it('insufficient evidence produces no overall score', () => {
    const scores = [s('offense', 95), s('defense', null, true), s('position', null, true), s('role', null, true)];
    const r = computeOverall(scores, wv);
    expect(r.overall).toBeNull();
    expect(r.insufficient).toBe(true);
    expect(r.classification).toBeNull();
  });

  it('classifies band edges', () => {
    expect(classify(90, DEFAULT_CLASSIFICATIONS)).toBe('Exceptional fit');
    expect(classify(89.9, DEFAULT_CLASSIFICATIONS)).toBe('Strong fit');
    expect(classify(49, DEFAULT_CLASSIFICATIONS)).toBe('Low observed compatibility');
  });

  it('requires notes and confidence before submission', () => {
    const p = scoringProblems([{ key: 'offense', score: 70, not_assessed: false, confidence: null, notes: '', criteria_used: '' }], wv);
    expect(p.some((x) => x.includes('confidence'))).toBe(true);
    expect(p.some((x) => x.includes('notes'))).toBe(true);
    expect(p.some((x) => x.includes('defense'))).toBe(true);
  });
});
