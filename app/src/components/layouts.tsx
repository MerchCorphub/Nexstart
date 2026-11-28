import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell, BookOpen, Briefcase, ClipboardCheck, CreditCard, FileText, Film, Flag, Gauge, Home, IdCard, LayoutGrid, LineChart, LogOut, Menu,
  MoreHorizontal, Scale, Settings, ShieldAlert, ShieldCheck, Trophy, Users, UserCog, X, ListChecks, Layers, Lock, History, Inbox,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { api } from '@/lib/api';
import { Logo, Spinner, useLoad } from './ui';
import type { Role } from '@/lib/types';

export interface NavItem { to: string; label: string; icon: ReactNode; soon?: boolean; end?: boolean }

export function DemoBanner() {
  if (api.mode !== 'demo') return null;
  return <div className="bg-brand px-4 py-1.5 text-center text-xs font-semibold text-white safe-top">Demo mode · fictional data stored only in this browser · no real payments</div>;
}

export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { profile, loading, is } = useAuth();
  const loc = useLocation();
  if (loading) return <Spinner />;
  if (!profile) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (!is(...roles)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function useUnread() {
  const { profile } = useAuth();
  const loc = useLocation();
  const { data } = useLoad(() => (profile ? api.listNotifications() : Promise.resolve([])), [profile?.id, loc.pathname]);
  return (data ?? []).filter((n) => !n.read).length;
}

function SideNav({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  return (
    <nav className="space-y-0.5">
      {items.map((i) => i.soon ? (
        <div key={i.to} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] text-slate-400" aria-disabled>
          {i.icon}<span className="flex-1">{i.label}</span><span className="chip bg-white/10 text-[10px] text-slate-300">Soon</span>
        </div>
      ) : (
        <NavLink key={i.to} to={i.to} end={i.end} onClick={onNavigate}
          className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition ${isActive ? 'bg-brand text-white' : 'text-slate-200 hover:bg-white/10 hover:text-white'}`}>
          {i.icon}<span>{i.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

function UserFooter() {
  const { profile } = useAuth();
  const nav = useNavigate();
  return (
    <div className="border-t border-white/10 pt-4">
      <div className="mb-2 truncate px-3 text-sm text-slate-300">{profile?.full_name}<div className="truncate text-xs text-slate-400">{profile?.email}</div></div>
      <button className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] text-slate-200 hover:bg-white/10" onClick={async () => { await api.signOut(); nav('/'); }}>
        <LogOut className="h-5 w-5" />Sign out
      </button>
    </div>
  );
}

/** Athlete / guardian shell: fixed bottom navigation on mobile, sidebar on desktop. */
export function AthleteShell({ sidebar, bottom, more }: { sidebar: NavItem[]; bottom: NavItem[]; more: NavItem[] }) {
  const unread = useUnread();
  const [moreOpen, setMoreOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setMoreOpen(false), [loc.pathname]);
  return (
    <div className="min-h-screen bg-mist">
      <DemoBanner />
      <div className="lg:flex">
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-navy p-4 lg:flex">
          <Link to="/app" className="mb-6 px-2 pt-1"><Logo light /></Link>
          <div className="flex-1 overflow-y-auto"><SideNav items={sidebar} /></div>
          <UserFooter />
        </aside>
        <div className="min-w-0 flex-1">
          <header className="safe-top sticky top-0 z-30 flex h-14 items-center justify-between bg-navy px-4 lg:hidden">
            <Link to="/app"><Logo size="sm" light /></Link>
            <div className="flex items-center gap-1">
              <Link to="/app/notifications" className="btn-sm btn relative text-white hover:bg-white/10" aria-label="Notifications"><Bell className="h-5 w-5" />{unread > 0 && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-brand ring-2 ring-navy" />}</Link>
              <button className="btn-sm btn text-white hover:bg-white/10" aria-label="More" onClick={() => setMoreOpen(true)}><MoreHorizontal className="h-5 w-5" /></button>
            </div>
          </header>
          <div className="hidden justify-end px-8 pt-5 lg:flex">
            <Link to="/app/notifications" className="btn-outline btn-sm relative"><Bell className="h-4 w-4" />Notifications{unread > 0 && <span className="chip bg-brand text-navy">{unread}</span>}</Link>
          </div>
          <main className="pb-nav mx-auto w-full max-w-5xl px-4 pt-5 sm:px-6 lg:px-8"><Outlet /></main>
        </div>
      </div>
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white lg:hidden" aria-label="Primary">
        <div className="mx-auto grid max-w-lg" style={{ gridTemplateColumns: `repeat(${bottom.length}, minmax(0, 1fr))` }}>
          {bottom.map((i) => (
            <NavLink key={i.to} to={i.to} end={i.end} className={({ isActive }) => `flex min-h-[60px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${isActive ? 'text-brand-dark' : 'text-slate-500'}`}>
              {({ isActive }) => <><span className={`rounded-full px-3 py-1 ${isActive ? 'bg-brand-light' : ''}`}>{i.icon}</span>{i.label}</>}
            </NavLink>
          ))}
        </div>
      </nav>
      {moreOpen && (
        <div className="fixed inset-0 z-50 bg-navy/50 lg:hidden" onClick={() => setMoreOpen(false)}>
          <div className="safe-bottom absolute inset-x-0 bottom-0 rounded-t-2xl bg-navy p-4" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between"><span className="font-semibold text-white">More</span><button className="text-slate-300" onClick={() => setMoreOpen(false)} aria-label="Close"><X /></button></div>
            <SideNav items={more} />
            <div className="mt-3"><UserFooter /></div>
          </div>
        </div>
      )}
    </div>
  );
}

export function AthleteLayout() {
  const { flags, profile, athlete } = useAuth();
  if (profile && athlete?.status === 'pending_consent') return <Navigate to="/pending-consent" replace />;
  const i = 'h-5 w-5';
  const network: NavItem = flags.nexconnect ? { to: '/app/network', label: 'Network', icon: <Users className={i} /> } : { to: '/app/nexlevel', label: 'NexLevel', icon: <LineChart className={i} /> };
  const bottom: NavItem[] = [
    { to: '/app', label: 'Home', icon: <Home className={i} />, end: true }, network,
    { to: '/app/nexfit', label: 'NexFit', icon: <Gauge className={i} /> }, { to: '/app/nexgame', label: 'NexGame', icon: <Film className={i} /> },
    { to: '/app/profile', label: 'Profile', icon: <IdCard className={i} /> },
  ];
  const modules: NavItem[] = [
    { to: '/app', label: 'Home', icon: <Home className={i} />, end: true },
    { to: '/app/profile', label: 'NexID', icon: <IdCard className={i} /> },
    { to: '/app/nexfit', label: 'NexFit', icon: <Gauge className={i} /> },
    { to: '/app/nexgame', label: 'NexGame', icon: <Film className={i} /> },
    { to: '/app/nexlevel', label: 'NexLevel', icon: <LineChart className={i} /> },
    flags.nexconnect ? { to: '/app/network', label: 'NexConnect', icon: <Users className={i} /> } : { to: '/app/network', label: 'NexConnect', icon: <Users className={i} />, soon: true },
    flags.nexcareer ? { to: '/app/career', label: 'NexCareer', icon: <Briefcase className={i} /> } : { to: '/app/career', label: 'NexCareer', icon: <Briefcase className={i} />, soon: true },
    { to: '/app/library', label: 'System library', icon: <BookOpen className={i} /> },
  ];
  const account: NavItem[] = [{ to: '/app/notifications', label: 'Notifications', icon: <Bell className={i} /> }, { to: '/app/account', label: 'Account & privacy', icon: <Settings className={i} /> }];
  const more = [...modules.filter((m) => !bottom.some((b) => b.to === m.to)), ...account];
  return <AthleteShell sidebar={[...modules, ...account]} bottom={bottom} more={more} />;
}

export function GuardianLayout() {
  const i = 'h-5 w-5';
  const items: NavItem[] = [
    { to: '/guardian', label: 'Home', icon: <Home className={i} />, end: true }, { to: '/app/nexfit', label: 'NexFit', icon: <Gauge className={i} /> },
    { to: '/app/library', label: 'Library', icon: <BookOpen className={i} /> }, { to: '/app/notifications', label: 'Alerts', icon: <Bell className={i} /> },
    { to: '/app/account', label: 'Account', icon: <Settings className={i} /> },
  ];
  return <AthleteShell sidebar={items} bottom={items} more={items} />;
}

/** Professional sidebar layout for analysts and administrators. */
export function StaffLayout({ kind }: { kind: 'admin' | 'analyst' }) {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const { is } = useAuth();
  useEffect(() => setOpen(false), [loc.pathname]);
  const i = 'h-5 w-5';
  const items: NavItem[] = kind === 'analyst' ? [
    { to: '/analyst', label: 'Case queue', icon: <Inbox className={i} />, end: true },
    { to: '/analyst/history', label: 'Completed', icon: <History className={i} /> },
    { to: '/analyst/library', label: 'System library', icon: <BookOpen className={i} /> },
    { to: '/analyst/profile', label: 'Profile & conflicts', icon: <ShieldCheck className={i} /> },
    { to: '/analyst/notifications', label: 'Notifications', icon: <Bell className={i} /> },
  ] : [
    { to: '/admin', label: 'Dashboard', icon: <LayoutGrid className={i} />, end: true },
    { to: '/admin/cases', label: 'Assessments', icon: <ClipboardCheck className={i} /> },
    { to: '/admin/users', label: 'User accounts', icon: <UserCog className={i} /> },
    { to: '/admin/guardians', label: 'Guardians & consent', icon: <ShieldCheck className={i} /> },
    { to: '/admin/analysts', label: 'Analysts', icon: <Users className={i} /> },
    { to: '/admin/sports', label: 'Sports & positions', icon: <Trophy className={i} /> },
    { to: '/admin/questionnaires', label: 'Questionnaires', icon: <ListChecks className={i} /> },
    { to: '/admin/scoring', label: 'Criteria & weights', icon: <Scale className={i} /> },
    { to: '/admin/packages', label: 'Packages & pricing', icon: <Layers className={i} /> },
    { to: '/admin/payments', label: 'Payments & refunds', icon: <CreditCard className={i} /> },
    { to: '/admin/library', label: 'Content library', icon: <BookOpen className={i} /> },
    { to: '/admin/privacy', label: 'Privacy requests', icon: <Lock className={i} /> },
    { to: '/admin/audit', label: 'Audit logs', icon: <FileText className={i} /> },
    { to: '/admin/settings', label: 'System settings', icon: <Settings className={i} /> },
    { to: '/admin/moderation', label: 'Moderation', icon: <ShieldAlert className={i} />, soon: true },
    { to: '/admin/support', label: 'Customer support', icon: <Flag className={i} />, soon: true },
  ];
  const extra: NavItem[] = kind === 'admin' && is('analyst') ? [{ to: '/analyst', label: 'Analyst portal', icon: <Inbox className={i} /> }] : [];
  return (
    <div className="min-h-screen bg-mist">
      <DemoBanner />
      <div className="lg:flex">
        <aside className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-navy p-4 transition-transform lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
          <div className="mb-6 flex items-center justify-between px-2 pt-1">
            <Link to={`/${kind}`}><Logo light /></Link>
            <button className="text-slate-300 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X /></button>
          </div>
          <div className="mb-3 px-3 text-[11px] font-semibold uppercase tracking-wider text-brand">{kind === 'admin' ? 'Administrator' : 'Professional analyst'}</div>
          <div className="flex-1 overflow-y-auto"><SideNav items={[...items, ...extra]} /></div>
          <UserFooter />
        </aside>
        {open && <div className="fixed inset-0 z-40 bg-navy/50 lg:hidden" onClick={() => setOpen(false)} />}
        <div className="min-w-0 flex-1">
          <header className="safe-top sticky top-0 z-30 flex h-14 items-center gap-3 bg-navy px-4 lg:hidden">
            <button className="btn btn-sm text-white hover:bg-white/10" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
            <Logo size="sm" light />
          </header>
          <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8"><Outlet /></main>
        </div>
      </div>
    </div>
  );
}

export function PublicLayout() {
  const { profile, home } = useAuth();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => { setOpen(false); if (!loc.hash) window.scrollTo(0, 0); }, [loc.pathname, loc.hash]);
  const B = import.meta.env.BASE_URL;
  const links = [[`${B}#how`, 'How it works'], [`${B}#pricing`, 'Pricing'], [`${B}#sports`, 'Sports'], [`${B}#faq`, 'FAQ'], [`${B}about`, 'About']];
  return (
    <div className="min-h-screen bg-white">
      <DemoBanner />
      <header className="safe-top sticky top-0 z-40 bg-navy">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/"><Logo light /></Link>
          <nav className="hidden items-center gap-6 md:flex">{links.map(([to, l]) => <a key={to} href={to} className="text-[15px] font-medium text-slate-200 hover:text-brand">{l}</a>)}</nav>
          <div className="hidden items-center gap-2 md:flex">
            {profile ? <Link to={home} className="btn-primary">Open dashboard</Link> : <><Link to="/login" className="btn text-white hover:bg-white/10">Log in</Link><Link to="/register" className="btn-primary">Create free profile</Link></>}
          </div>
          <button className="btn btn-sm text-white md:hidden" onClick={() => setOpen(!open)} aria-label="Menu">{open ? <X /> : <Menu />}</button>
        </div>
        {open && (
          <div className="border-t border-white/10 px-4 pb-4 md:hidden">
            {links.map(([to, l]) => <a key={to} href={to} onClick={() => setOpen(false)} className="block py-3 font-medium text-white">{l}</a>)}
            <div className="mt-2 grid gap-2">{profile ? <Link to={home} className="btn-primary">Open dashboard</Link> : <><Link to="/register" className="btn-primary">Create free profile</Link><Link to="/login" className="btn-outline">Log in</Link></>}</div>
          </div>
        )}
      </header>
      <Outlet />
      <footer className="bg-navy text-slate-300">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-4">
          <div className="md:col-span-2"><Logo light /><p className="mt-3 max-w-sm text-sm">Your Next Level Starts Here. One Athlete. One Identity. Unlimited Possibilities.</p><p className="mt-4 text-xs text-slate-400">NexStart is an independent, athlete-first platform. It does not guarantee recruitment, scholarships, professional contracts or roster placement.</p></div>
          <div className="space-y-2 text-sm"><div className="font-semibold text-white">Platform</div><Link className="block hover:text-white" to="/register">Create free athlete profile</Link><Link className="block hover:text-white" to="/register?next=/app/nexfit/new">Request a NexFit assessment</Link><Link className="block hover:text-white" to="/library">System library</Link><Link className="block hover:text-white" to="/guardian/register">Parents & guardians</Link></div>
          <div className="space-y-2 text-sm"><div className="font-semibold text-white">Company</div><Link className="block hover:text-white" to="/about">About NexStart</Link><Link className="block hover:text-white" to="/contact">Contact & support</Link><Link className="block hover:text-white" to="/privacy">Privacy policy</Link><Link className="block hover:text-white" to="/terms">Terms of service</Link><Link className="block hover:text-white" to="/youth-safety">Youth safety policy</Link></div>
        </div>
        <div className="border-t border-white/10 py-5 text-center text-xs text-slate-400">© {new Date().getFullYear()} NexStart™ · NexStart.app</div>
      </footer>
    </div>
  );
}
