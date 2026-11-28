// NexFit Discovery — SELF-ASSESSMENT ONLY. Builds a preliminary playing-style profile from the athlete's own
// answers and suggests systems to learn about. It never produces a compatibility score or STAY/EXPLORE
// recommendation; those require independent professional review.
import type { AssessmentCase, SystemEntry } from './types';

const STYLE_TAGS: Record<string, string[]> = {
  'Floor general / playmaker': ['passing', 'on-ball', 'creator', 'iq'],
  'Scorer / shot creator': ['on-ball', 'creator', 'shooting'],
  'Three-and-D': ['shooting', 'spacing', 'off-ball', 'switch'],
  'Slasher / downhill attacker': ['downhill', 'slasher', 'finisher', 'fast'],
  'Post / interior scorer': ['post', 'slow'],
  'Rim protector / rebounder': ['rim', 'length', 'post'],
  'Glue / versatile defender': ['versatile', 'switch', 'communication'],
  'Stretch big': ['spacing', 'shooting', 'screener'],
};
const ROLE_TAGS: Record<string, string[]> = {
  'Primary ball handler': ['on-ball', 'creator'], 'Secondary creator': ['balanced', 'creator'], 'Spot-up shooter': ['shooting', 'spacing'],
  'Cutter / off-ball mover': ['off-ball', 'cutter'], 'Screener / roller': ['screener'], 'Post-up option': ['post'], 'Transition finisher': ['fast', 'finisher'],
};

export interface DiscoveryProfile {
  headline: string;
  traits: { label: string; value: string }[];
  strengths: string;
  improve: string;
  suggestions: { entry: SystemEntry; reason: string }[];
  questionsToConsider: string[];
}

export function buildDiscovery(c: AssessmentCase, library: SystemEntry[]): DiscoveryProfile {
  const r = c.responses as Record<string, string | string[]>;
  const s = (k: string) => (Array.isArray(r[k]) ? (r[k] as string[]).join(', ') : (r[k] as string) || '—');
  const tags = new Set<string>([...(STYLE_TAGS[s('b_style')] ?? []), ...(ROLE_TAGS[s('b_off_role')] ?? [])]);
  const pace = s('b_pace');
  if (pace.startsWith('Fast')) tags.add('fast'); else if (pace.startsWith('Slow')) tags.add('slow'); else tags.add('balanced');
  if (s('b_onoff') === 'Mostly on-ball') tags.add('on-ball'); else if (s('b_onoff') === 'Mostly off-ball') tags.add('off-ball');
  if (['Strong', 'Elite'].includes(s('b_shoot'))) tags.add('shooting');
  if (['Strong', 'Elite'].includes(s('b_pass'))) tags.add('passing');
  const def = (r.b_def as string[]) ?? [];
  if (def.includes('On-ball pressure') || def.includes('Deflections / steals')) tags.add('pressure');
  if (def.includes('Switching multiple positions')) tags.add('switch');
  if (def.includes('Rim protection')) tags.add('rim');

  const scored = library.map((e) => { const hits = e.tags.filter((t) => tags.has(t)); return { entry: e, hits }; })
    .filter((x) => x.hits.length > 0).sort((a, b) => b.hits.length - a.hits.length);
  const pick = (kind: 'offense' | 'defense', n: number) => scored.filter((x) => x.entry.kind === kind).slice(0, n)
    .map((x) => ({ entry: x.entry, reason: `Often uses traits you described: ${x.hits.join(', ')}.` }));

  const current = s('c_offense');
  const q = [
    current !== '—' && current !== 'Not sure' ? `Your team runs ${current}. Which of its typical responsibilities match the role you described ("${s('b_off_role')}")?` : 'Ask your coaching staff which offensive system the team uses — it changes what your role requires.',
    `You prefer a ${pace.toLowerCase()} pace; your team plays ${s('c_pace').toLowerCase()}. How often do you get to play at your preferred speed?`,
    `Role clarity: you rated it "${s('d_clarity')}". What one question could you ask your coach to make it clearer?`,
  ];
  return {
    headline: `${s('b_style')} · prefers ${s('b_off_role').toLowerCase()}`,
    traits: [
      { label: 'Playing style', value: s('b_style') }, { label: 'Offensive role', value: s('b_off_role') }, { label: 'Ball-handling', value: s('b_handle') },
      { label: 'Shooting', value: s('b_shoot') }, { label: 'Passing', value: s('b_pass') }, { label: 'Defensive strengths', value: s('b_def') },
      { label: 'Preferred pace', value: s('b_pace') }, { label: 'On/off-ball', value: s('b_onoff') },
    ],
    strengths: s('b_strengths'), improve: s('b_improve'),
    suggestions: [...pick('offense', 3), ...pick('defense', 2)],
    questionsToConsider: q,
  };
}
