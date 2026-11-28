import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Mail, LifeBuoy } from 'lucide-react';
import { api } from '@/lib/api';
import { useLoad, Spinner, Badge } from '@/components/ui';
import { useState } from 'react';

function Doc({ title, updated, children }: { title: string; updated?: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold">{title}</h1>
      {updated && <p className="mt-1 text-sm muted">Draft for legal review · last updated {updated}</p>}
      <div className="prose-sm mt-6 space-y-4 text-[15px] leading-relaxed text-charcoal [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc">{children}</div>
    </main>
  );
}

const DRAFT = <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">This policy is a working draft prepared for the Phase 1 build. It must be reviewed by qualified counsel before NexStart accepts real customer payments or minor athlete data.</div>;

export const About = () => (
  <Doc title="About NexStart">
    <p className="text-lg">NexStart is an independent, athlete-first platform that helps athletes understand their athletic identity, evaluate program compatibility, improve performance and manage their athletic careers.</p>
    <p>The athlete or parent is our customer. Coaches and athletic programs are not, and they never receive automatic access to private athlete assessments. That independence is the point: when you ask whether your program is the right fit for your game, the answer should come from someone working for you.</p>
    <h2>What we believe</h2>
    <p><strong>The athlete comes first. Their identity belongs to them. Their future is theirs to manage.</strong></p>
    <h2>What we don't do</h2>
    <ul><li>We don't guarantee recruitment, scholarships, professional contracts or roster placement.</li><li>We don't publish coach ratings.</li><li>We don't treat a recommendation to explore other environments as an instruction to transfer.</li><li>We don't generate definitive recommendations from questionnaire answers alone.</li></ul>
    <p><Link to="/register" className="btn-primary">Create your free profile</Link></p>
  </Doc>
);

export const Contact = () => (
  <Doc title="Contact & support">
    <p>We're here for athletes, parents and guardians.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <a href="mailto:support@nexstart.app" className="card flex items-center gap-3 p-4 hover:border-brand"><Mail className="text-brand-dark" /><div><div className="font-semibold">Support</div><div className="text-sm muted">support@nexstart.app</div></div></a>
      <a href="mailto:safety@nexstart.app" className="card flex items-center gap-3 p-4 hover:border-brand"><LifeBuoy className="text-brand-dark" /><div><div className="font-semibold">Youth safety & privacy</div><div className="text-sm muted">safety@nexstart.app</div></div></a>
    </div>
    <p className="text-sm muted">Signed-in members can request a data export or account deletion from Account & privacy.</p>
  </Doc>
);

export const Privacy = () => (
  <Doc title="Privacy policy" updated="November 28, 2026">
    {DRAFT}
    <h2>Information we collect</h2>
    <p>Account details (name, email, date of birth, country and general region), athletic profile information, questionnaire responses, game footage you are authorized to submit, analyst evaluations, payment records (we never store card numbers; payments are processed by our payment provider) and usage information needed to operate the service.</p>
    <h2>How we use it</h2>
    <p>To provide your NexID profile, deliver NexFit assessments, support your development tracking, process payments, keep the platform safe and meet legal obligations. We do not sell personal information.</p>
    <h2>Who can see your information</h2>
    <ul><li>You, and for athletes under 18, a verified parent or guardian.</li><li>The professional analyst assigned to your case, only while it is assigned.</li><li>Authorized NexStart administrators, for operations, quality review and support — all actions are audit-logged.</li><li>Anyone you explicitly choose to share a report with.</li></ul>
    <p>Coaches and programs have no automatic access to private assessments.</p>
    <h2>Minors</h2><p>See our <Link to="/youth-safety" className="font-semibold text-brand-dark">Youth safety policy</Link>.</p>
    <h2>Your choices</h2><p>You can preview and control profile visibility, download a copy of your data and request account deletion from Account & privacy.</p>
    <h2>Storage & security</h2><p>Data is protected with role-based access controls, database row-level security, private file storage and time-limited file access links.</p>
  </Doc>
);

export const Terms = () => (
  <Doc title="Terms of service" updated="November 28, 2026">
    {DRAFT}
    <h2>The service</h2><p>NexStart provides athletic identity profiles, independent program-compatibility assessments (NexFit), film submission and development tracking.</p>
    <h2>Nature of assessments</h2><p>NexFit reports are professional opinions based on the information and footage provided. The NexFit Compatibility Index is not a scientifically validated prediction of future athletic success. NexFit Discovery is a self-assessment and is not reviewed by an analyst.</p>
    <h2>No guarantees</h2><p>NexStart does not guarantee recruitment, scholarships, professional contracts or roster placement. A recommendation to EXPLORE alternatives is not an instruction to transfer or leave a team.</p>
    <h2>Footage</h2><p>You may only submit footage you or your guardian are authorized to submit, and you confirm that authorization for each video.</p>
    <h2>Conduct</h2><p>Harassment, public coach ratings and publishing another person's private assessment without authorization are prohibited.</p>
    <h2>Payments & refunds</h2><p>Prices are shown before checkout. Refunds are handled by our support team in accordance with the refund policy published at launch.</p>
  </Doc>
);

export const YouthSafety = () => (
  <Doc title="Youth safety policy" updated="November 28, 2026">
    {DRAFT}
    <ul>
      <li>NexStart currently supports athletes age 13 and older. We check age eligibility before collecting other information.</li>
      <li>Accounts for athletes under 18 are not activated until a parent or guardian verifies consent from a confirmed email account.</li>
      <li>Guardians can manage linked minor accounts, purchase assessments, view authorized reports and revoke consent at any time.</li>
      <li>Minor profiles are private by default. We never publicly display a minor's exact birth date, personal contact information, school schedule or precise location.</li>
      <li>Messaging and public posting are not available. Social features will launch only after content moderation, abuse reporting, blocking and age-appropriate interaction restrictions are in place.</li>
      <li>Analysts must declare conflicts of interest and can only access cases assigned to them.</li>
      <li>Report safety concerns to safety@nexstart.app.</li>
    </ul>
  </Doc>
);

export function PublicLibrary() {
  const { data, loading } = useLoad(() => api.listLibrary('basketball'), []);
  return <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6"><SystemLibraryView entries={data} loading={loading} /></main>;
}

export function SystemLibraryView({ entries, loading }: { entries: Awaited<ReturnType<typeof api.listLibrary>> | null; loading: boolean }) {
  const [kind, setKind] = useState<'offense' | 'defense'>('offense');
  const [openId, setOpenId] = useState<string | null>(null);
  if (loading) return <Spinner />;
  const list = (entries ?? []).filter((e) => e.kind === kind);
  return (
    <div>
      <h1 className="text-2xl font-bold sm:text-3xl">Basketball system library</h1>
      <p className="mt-1 muted">Educational descriptions of the systems NexFit analysts evaluate. Understanding them helps you answer the questionnaire and read your report.</p>
      <div className="mt-5 flex gap-2">{(['offense', 'defense'] as const).map((k) => <button key={k} onClick={() => setKind(k)} className={`btn-sm btn ${kind === k ? 'bg-navy text-white' : 'bg-white border border-slate-300'}`}>{k === 'offense' ? 'Offensive systems' : 'Defensive systems'}</button>)}</div>
      <div className="mt-4 space-y-2">
        {list.map((e) => (
          <div key={e.id} className="card">
            <button className="flex w-full items-center justify-between px-5 py-4 text-left" onClick={() => setOpenId(openId === e.id ? null : e.id)} aria-expanded={openId === e.id}>
              <div><div className="font-bold text-navy">{e.name}</div><div className="text-sm muted line-clamp-1">{e.description}</div></div><span className="ml-3 text-xl text-brand-dark">{openId === e.id ? '−' : '+'}</span>
            </button>
            {openId === e.id && (
              <dl className="grid gap-4 border-t border-slate-100 px-5 py-4 text-sm sm:grid-cols-2">
                {[['System description', e.description], ['Typical player responsibilities', e.responsibilities], ['Beneficial player attributes', e.attributes], ['Common skill requirements', e.skills], ['Advantages', e.advantages], ['Potential compatibility challenges', e.challenges]].map(([t, v]) => <div key={t}><dt className="section-title">{t}</dt><dd className="mt-1 text-charcoal">{v}</dd></div>)}
                <div className="sm:col-span-2 flex flex-wrap gap-1">{e.tags.map((t) => <Badge key={t}>{t}</Badge>)}</div>
              </dl>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
