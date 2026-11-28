import { Link } from 'react-router-dom';
import { ArrowRight, Check, ClipboardList, Film, Gauge, IdCard, LineChart, Lock, Search, ShieldCheck, UserCheck, Users, Briefcase } from 'lucide-react';
import { api } from '@/lib/api';
import { NexFitMark, useLoad } from '@/components/ui';
import { money } from '@/lib/workflow';
import { useState } from 'react';

function HeroVisual() {
  const bars: [string, number][] = [['Offensive compatibility', 65], ['Defensive compatibility', 85], ['Position compatibility', 70], ['Role compatibility', 60], ['Skill readiness', 80]];
  return (
    <div className="relative mx-auto w-full max-w-[340px]">
      <div className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-brand/25 blur-2xl" />
      <div className="overflow-hidden rounded-[2.2rem] border-[6px] border-navy-600 bg-white shadow-2xl">
        <div className="flex h-11 items-center justify-center bg-navy"><NexFitMark light className="text-lg" /></div>
        <div className="relative">
          <img src={`${import.meta.env.BASE_URL}images/hero-athlete.jpg`} alt="Basketball athlete" className="h-36 w-full object-cover" />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-navy/90 to-transparent px-4 pb-2 pt-8"><div className="text-sm font-bold text-white">NexFit™ Match Report</div><div className="text-[11px] text-slate-300">Sample · fictional athlete · Basketball | PG</div></div>
        </div>
        <div className="p-4">
          <div className="flex items-center gap-3">
            <svg viewBox="0 0 120 120" className="h-20 w-20 shrink-0" aria-hidden><circle cx="60" cy="60" r="50" fill="none" stroke="#E5E9EE" strokeWidth="12" /><circle cx="60" cy="60" r="50" fill="none" stroke="#F49A32" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${0.72 * 314} 314`} transform="rotate(-90 60 60)" /><text x="60" y="64" textAnchor="middle" fill="#101E32" style={{ font: 'italic 900 26px Inter, sans-serif' }}>72%</text><text x="60" y="80" textAnchor="middle" fill="#64707D" style={{ font: '700 8px Inter, sans-serif' }}>PROGRAM FIT</text></svg>
            <div><div className="text-xs font-semibold text-slate-500">Compatibility rating</div><div className="font-bold text-navy">Compatible with Adjustments</div></div>
          </div>
          <div className="mt-3 space-y-1.5">{bars.map(([l, v]) => (
            <div key={l} className="flex items-center gap-2 text-[11px]"><span className="w-32 shrink-0 text-slate-700">{l}</span><div className="h-1.5 flex-1 rounded-full bg-slate-200"><div className={`h-full rounded-full ${v >= 70 ? 'bg-emerald-500' : 'bg-brand'}`} style={{ width: `${v}%` }} /></div><span className="w-7 text-right font-semibold">{v}%</span></div>
          ))}</div>
          <div className="mt-3 rounded-lg bg-brand py-2 text-center text-xs font-bold text-white">View Full Report (PDF)</div>
        </div>
      </div>
    </div>
  );
}

const FAQ = [
  ['Who is NexStart for?', 'Athletes age 13 and older, from high school through collegiate, amateur and professional competition — and the parents and guardians who support them. Basketball assessments are available first; more sports are coming.'],
  ['Do coaches or programs see my report?', 'No. Your NexFit report is private. Coaches and programs have no automatic access. Only you (and a verified guardian for athletes under 18) can choose to share it.'],
  ['Who reviews my film?', 'Approved professional analysts with declared sport expertise. Analysts must disclose any conflict of interest with your current program, and only see cases assigned to them. Every report passes an administrator quality review before you see it.'],
  ['Is the Compatibility Index a prediction?', 'No. It is a structured, evidence-based professional assessment of current fit. It is not a scientifically validated prediction of future athletic success, and categories without enough evidence are marked "not assessed" rather than scored.'],
  ['Will NexStart tell me to transfer?', 'No. Recommendations are STAY, ADJUST, DEVELOP, REALIGN or EXPLORE. EXPLORE means considering other playing environments — never an instruction to leave a team.'],
  ['What about athletes under 18?', 'Minor accounts stay inactive until a parent or guardian verifies consent. Minor profiles are private by default, and we never display exact birth dates, contact details, school schedules or precise locations.'],
  ['What is the difference between Discovery and Program Match?', 'Discovery ($49) is a self-assessment based on your questionnaire answers — it is not reviewed by an analyst. Program Match and Advanced include independent professional film review.'],
  ['Does NexStart guarantee scholarships or recruitment?', 'No. NexStart does not guarantee recruitment, scholarships, professional contracts or roster placement.'],
];

export default function Landing() {
  const { data: pkgs } = useLoad(() => api.listPackages(), []);
  const { data: sports } = useLoad(() => api.listSports(), []);
  const [open, setOpen] = useState<number | null>(0);
  return (
    <main>
      {/* Hero */}
      <section className="relative overflow-hidden bg-navy">
        <img src={`${import.meta.env.BASE_URL}images/ball.jpg`} alt="" className="pointer-events-none absolute right-0 top-0 hidden h-44 opacity-60 md:block" style={{ maskImage: "radial-gradient(ellipse at 75% 30%, black 35%, transparent 72%)", WebkitMaskImage: "radial-gradient(ellipse at 75% 30%, black 35%, transparent 72%)" }} />
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 sm:px-6 md:grid-cols-2 md:py-20">
          <div>
            <span className="chip bg-white/10 text-brand">Athlete-first · Independent · Private</span>
            <h1 className="mt-4 text-4xl font-black italic leading-tight text-white sm:text-5xl">Your Next Level <span className="text-brand">Starts Here.</span></h1>
            <p className="mt-5 text-lg font-semibold text-white">Answer a simple question:</p>
            <p className="text-2xl font-black italic text-brand sm:text-3xl">Are you in the right program for your game?</p>
            <p className="mt-4 max-w-lg text-[17px] text-slate-300">Get an independent, professional assessment of your fit, role and opportunities. NexStart helps athletes understand their athletic identity, evaluate program compatibility and manage their careers — on their terms.</p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link to="/register" className="btn-primary">Create free athlete profile <ArrowRight className="h-4 w-4" /></Link>
              <Link to="/register?next=/app/nexfit/new" className="btn border border-white/25 text-white hover:bg-white/10">Request a NexFit assessment</Link>
            </div>
            <p className="mt-4 text-sm text-slate-400">Already a member? <Link to="/login" className="font-semibold text-white underline-offset-2 hover:underline">Log in</Link></p>
          </div>
          <HeroVisual />
        </div>
      </section>

      {/* Platform */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="max-w-2xl"><div className="section-title text-brand-dark">The athlete-first platform</div><h2 className="mt-2 text-3xl font-bold">One athlete. One identity. Unlimited possibilities.</h2><p className="mt-3 text-slate-600">You are the customer — not coaches or programs. Your identity belongs to you, your assessments stay private, and your future is yours to manage.</p></div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            [<IdCard key="i" />, 'NexID', 'A permanent athletic identity that follows you through your career, with verified and self-reported information clearly separated.'],
            [<Gauge key="g" />, 'NexFit', 'Independent Player-Program Match Reports from professional analysts — the first fully operational NexStart service.'],
            [<Film key="f" />, 'NexGame', 'Submit authorized game film with timestamps and concerns for professional evaluation.'],
            [<LineChart key="l" />, 'NexLevel', 'Turn assessment findings into measurable development goals and track your progress.'],
            [<Users key="u" />, 'NexConnect', 'A private, moderated athlete network — launching only after youth-safety controls are in place.', true],
            [<Briefcase key="b" />, 'NexCareer', 'A career timeline for team history, milestones and transition planning.', true],
          ].map(([icon, t, d, soon]) => (
            <div key={t as string} className="card p-5"><div className="flex items-center justify-between"><div className="rounded-xl bg-brand-light p-2.5 text-brand-dark">{icon}</div>{soon && <span className="chip bg-slate-100 text-slate-600">Coming soon</span>}</div><h3 className="mt-3 font-bold">{t}</h3><p className="mt-1 text-sm text-slate-600">{d}</p></div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="scroll-mt-20 bg-mist py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="section-title text-brand-dark">How NexFit works</div><h2 className="mt-2 text-3xl font-bold">From questionnaire to professional report</h2>
          <div className="mt-6 flex snap-x gap-2 overflow-x-auto pb-2">{['Create Account', 'Choose Package', 'Player Profile', 'Player Questionnaire', 'Program Questionnaire', 'Player Concerns', 'Upload Game Film', 'Payment', 'Evaluation (Analyst)', 'Receive NexFit Report'].map((t, i, a) => <div key={t} className="flex shrink-0 snap-start items-center gap-2"><span className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-center text-xs font-semibold text-navy">{t}</span>{i < a.length - 1 && <ArrowRight className="h-4 w-4 text-brand" />}</div>)}</div>
          <ol className="mt-8 grid gap-4 md:grid-cols-4">
            {[
              [<ClipboardList key="1" />, 'Tell us your game', 'Complete a six-section questionnaire about your identity, program, concerns and goals. Save and resume any time.'],
              [<Film key="2" />, 'Submit film', 'Upload one or two authorized full-game videos or approved links, with timestamps you want reviewed.'],
              [<Search key="3" />, 'Professional review', 'A qualified analyst — with no declared conflict with your program — scores seven compatibility categories with evidence.'],
              [<ShieldCheck key="4" />, 'Quality-reviewed report', 'An administrator reviews every report before it is published privately to you, with a downloadable PDF.'],
            ].map(([icon, t, d], idx) => (
              <li key={t as string} className="card p-5"><div className="flex items-center gap-3"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-navy text-sm font-bold text-white">{idx + 1}</span><span className="text-brand-dark">{icon}</span></div><h3 className="mt-3 font-bold">{t}</h3><p className="mt-1 text-sm text-slate-600">{d}</p></li>
            ))}
          </ol>
          <div className="mt-6 grid gap-3 sm:grid-cols-5">
            {[['STAY', 'Continue with the current program.'], ['ADJUST', 'Change the approach to current responsibilities.'], ['DEVELOP', 'Improve specific skills within the program.'], ['REALIGN', 'Clarify role and expectations constructively.'], ['EXPLORE', 'Consider evaluating alternative environments.']].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-white p-3 text-sm"><div className="font-extrabold text-navy">{k}</div><div className="mt-0.5 text-slate-600">{v}</div></div>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-500">EXPLORE is never an automatic instruction to transfer or leave a team.</p>
          <figure className="mt-10">
            <div className="section-title text-brand-dark">The NexFit app ecosystem & player journey</div>
            <a href={`${import.meta.env.BASE_URL}images/nexfit-journey.jpg`} target="_blank" rel="noopener" className="mt-3 block overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><img src={`${import.meta.env.BASE_URL}images/nexfit-journey.jpg`} alt="NexFit application screens: registration, assessment request, questionnaire, film submission, payment, status, report, analyst workspace and administrator dashboard" loading="lazy" className="w-full" /></a>
            <figcaption className="mt-2 text-xs text-slate-500">Create account → choose package → player profile → questionnaires → upload game film → payment → analyst evaluation → receive your NexFit report. Tap to enlarge.</figcaption>
          </figure>
        </div>
      </section>

      {/* Sports */}
      <section id="sports" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6">
        <div className="section-title text-brand-dark">Supported sports</div><h2 className="mt-2 text-3xl font-bold">Built for every sport. Starting with basketball.</h2>
        <div className="mt-6 flex flex-wrap gap-2">
          {(sports ?? []).map((s) => <span key={s.key} className={`chip px-4 py-2 text-sm ${s.active ? 'bg-navy text-white' : 'bg-slate-100 text-slate-600'}`}>{s.name}{s.active ? ' · NexFit available' : ' · profiles now, assessments soon'}</span>)}
        </div>
        <p className="mt-4 text-sm text-slate-600">For male and female athletes across all sports. Learn the systems analysts evaluate in our <Link to="/library" className="font-semibold text-brand-dark underline-offset-2 hover:underline">basketball system library</Link>.</p>
      </section>

      {/* Pricing */}
      <section id="pricing" className="scroll-mt-20 bg-navy py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="section-title text-brand">Pricing</div><h2 className="mt-2 text-3xl font-bold text-white">Start free. Upgrade when you need answers.</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-5">
            <div className="card flex flex-col p-5"><div className="font-bold">Free Athlete Membership</div><div className="mt-2 text-3xl font-extrabold text-navy">$0</div><ul className="mt-4 flex-1 space-y-2 text-sm">{['NexID profile', 'Career history', 'Basic development tracking'].map((f) => <li key={f} className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-brand-dark" />{f}</li>)}</ul><Link to="/register" className="btn-outline mt-5">Create free profile</Link></div>
            {(pkgs ?? []).map((p) => (
              <div key={p.id} className={`card flex flex-col p-5 ${p.code === 'program_match' ? 'ring-2 ring-brand' : ''}`}>
                <div className="flex items-start justify-between gap-2"><div className="font-bold">{p.name}</div>{p.code === 'program_match' && <span className="chip bg-brand text-navy">Popular</span>}</div>
                <div className="mt-2 text-3xl font-extrabold text-navy">{money(p.price_cents)}</div>
                <p className="mt-1 text-xs text-slate-500">{p.description}</p>
                <ul className="mt-4 flex-1 space-y-2 text-sm">{p.features.map((f) => <li key={f} className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-brand-dark" />{f}</li>)}</ul>
                <Link to="/register?next=/app/nexfit/new" className={p.code === 'program_match' ? 'btn-primary mt-5' : 'btn-outline mt-5'}>Choose</Link>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-slate-400">NexFit Discovery is a self-assessment product, not an independently reviewed film evaluation. Reassessment requires a previous published NexFit report.</p>
        </div>
      </section>

      {/* Trust */}
      <section className="mx-auto grid max-w-6xl gap-4 px-4 py-16 sm:px-6 md:grid-cols-3">
        {[[<Lock key="a" />, 'Private by default', 'Reports stay private unless you, or your verified guardian, explicitly share them.'], [<UserCheck key="b" />, 'Youth safety first', 'Guardian consent before minor accounts activate. No public contact details for minors.'], [<ShieldCheck key="c" />, 'Independent analysts', 'Conflict-of-interest disclosure, assigned-case-only access, and administrator quality review.']].map(([i, t, d]) => (
          <div key={t as string} className="flex gap-4"><div className="h-fit rounded-xl bg-navy p-2.5 text-brand">{i}</div><div><h3 className="font-bold">{t}</h3><p className="mt-1 text-sm text-slate-600">{d}</p></div></div>
        ))}
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 bg-mist py-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <div className="section-title text-brand-dark">FAQ</div><h2 className="mt-2 text-3xl font-bold">Frequently asked questions</h2>
          <div className="mt-6 space-y-2">
            {FAQ.map(([q, a], i) => (
              <div key={q} className="card">
                <button className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left font-semibold text-navy" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>{q}<span className="text-xl text-brand-dark">{open === i ? '−' : '+'}</span></button>
                {open === i && <p className="px-5 pb-4 text-sm text-slate-600">{a}</p>}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 text-center sm:px-6">
        <h2 className="text-3xl font-bold">The athlete comes first.</h2>
        <p className="mx-auto mt-2 max-w-xl text-slate-600">Their identity belongs to them. Their future is theirs to manage.</p>
        <Link to="/register" className="btn-primary mt-6">Create your free NexID</Link>
      </section>
    </main>
  );
}
