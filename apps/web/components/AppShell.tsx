'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AlertTriangle, ArrowRightLeft, BarChart3, Bell, BookOpen, CalendarDays, ChevronDown, ClipboardCheck, ExternalLink, FileUp, GraduationCap, HandHeart, LayoutDashboard, ListChecks, LogOut, Menu, PlugZap, ReceiptText, RefreshCw, Settings, ShieldCheck, Users, WalletCards, X } from 'lucide-react';
import { useState } from 'react';
import { useEffect } from 'react';
import { clearPrimarySchool, getPrimarySchool, SchoolLoadError } from '@/lib/school';
import { AcademicPeriod, clearPeriods, getAcademicPeriods, getSelectedPeriod, selectPeriod } from '@/lib/period';
import { getDashboardBootstrap } from '@/lib/dashboard';
import { createClient } from '@/lib/supabase/client';
import { signOutAndRedirect } from '@/lib/sign-out';
import { getPilotStatus, type PilotStatus } from '@/lib/pilot';
import NotificationIndicator from '@/components/NotificationIndicator';

const navGroups = [
  { label: 'Daily work', collapsible: false, items: [
    { label: 'Overview', href: '/dashboard', icon: LayoutDashboard },
    { label: 'Learners', href: '/students', icon: Users },
    { label: 'Class billing', href: '/fees', icon: ReceiptText },
    { label: 'Requirements', href: '/requirements', icon: ClipboardCheck },
    { label: 'Payments & receipts', href: '/payments', icon: WalletCards },
    { label: 'Reconciliation', href: '/reconciliation', icon: ListChecks },
    { label: 'Overdue accounts', href: '/arrears', icon: AlertTriangle },
    { label: 'Reports', href: '/reports', icon: BarChart3 },
  ]},
  { label: 'Setup & transitions', collapsible: true, items: [
    { label: 'Import learners', href: '/students/import', icon: FileUp },
    { label: 'Classes & streams', href: '/classes', icon: BookOpen },
    { label: 'Academic periods', href: '/periods', icon: CalendarDays },
    { label: 'Learner rollover', href: '/rollover', icon: GraduationCap },
    { label: 'Section transfers', href: '/transfers', icon: ArrowRightLeft },
  ]},
  { label: 'School controls', collapsible: true, items: [
    { label: 'Activity inbox', href: '/notifications', icon: Bell },
    { label: 'Controlled reopening', href: '/reopening', icon: RefreshCw },
    { label: 'Staff access', href: '/institution/access', icon: Users },
    { label: 'Connected systems', href: '/integrations', icon: PlugZap },
    { label: 'Audit trail', href: '/audit', icon: ShieldCheck },
    { label: 'Data governance', href: '/governance', icon: ShieldCheck },
  ]},
  { label: 'Learner support', collapsible: true, items: [
    { label: 'Manage campaigns', href: '/support-admin', icon: HandHeart },
    { label: 'Outcome evidence', href: '/support-admin/outcomes', icon: ClipboardCheck },
    { label: 'Public donor portal', href: '/support', icon: ExternalLink },
  ]},
] as const;
const navHrefs = navGroups.flatMap(group => group.items.map(item => item.href));

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const authRoute = pathname === '/login' || pathname === '/signup' || pathname === '/forgot-password' || pathname === '/reset-password' || pathname === '/onboarding' || pathname.startsWith('/auth/') || pathname.startsWith('/mfa/');
  const publicRoute = pathname === '/support' || pathname.startsWith('/support/');
  const portalRoute = pathname === '/workspace' || pathname === '/welcome' || pathname === '/notifications' || pathname === '/guardian' || pathname.startsWith('/guardian/') || pathname === '/donor' || pathname.startsWith('/donor/') || pathname.startsWith('/staff/accept');
  const periodsRoute = pathname === '/periods';
  const dashboardRoute = pathname === '/dashboard';
  const [open, setOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [schoolName, setSchoolName] = useState('Set up institution');
  const [userName, setUserName] = useState('Bursar');
  const [userEmail, setUserEmail] = useState('');
  const [userRole, setUserRole] = useState('Staff');
  const [userOpen, setUserOpen] = useState(false);
  const [periods, setPeriods] = useState<AcademicPeriod[]>([]);
  const [periodId, setPeriodId] = useState('');
  const [workspaceRevision, setWorkspaceRevision] = useState(0);
  const [pilotStatus, setPilotStatus] = useState<PilotStatus|null>(null);
  useEffect(() => {
    if (authRoute || publicRoute || portalRoute) return;
    const workspace = dashboardRoute
      ? getDashboardBootstrap().then(result => [result.school, result.periods] as const)
      : Promise.all([getPrimarySchool(), getAcademicPeriods()]);
    workspace.then(async ([school, rows]) => {
      setSchoolName(school.unit_name ?? school.name); if (school.role) setUserRole(school.role);
      setPeriods(rows);
      if (rows.length) setPeriodId((await getSelectedPeriod()).id);
      void getPilotStatus().then(setPilotStatus).catch(() => setPilotStatus(null));
    }).catch(reason => {
      if (reason instanceof SchoolLoadError && reason.status === 401) {
        clearPrimarySchool();
        clearPeriods();
        router.replace('/login?error=session_expired');
      } else if (reason instanceof SchoolLoadError && (reason.status === 403 || reason.status === 404) && !periodsRoute) {
        router.replace('/onboarding');
      }
    });
    const supabase = createClient();
    const applySession = (session: Awaited<ReturnType<typeof supabase.auth.getSession>>['data']['session']) => {
      if (session?.user) {
        setUserName(String(session.user.user_metadata.full_name || session.user.email?.split('@')[0] || 'Bursar'));
        setUserEmail(session.user.email ?? '');
      }
    };
    void supabase.auth.getSession().then(({ data }) => applySession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => applySession(session));
    return () => data.subscription.unsubscribe();
  }, [authRoute, dashboardRoute, periodsRoute, portalRoute, publicRoute, router]);

  const selectedNavHref = navHrefs.filter(href => pathname === href || pathname.startsWith(`${href}/`)).sort((a, b) => b.length - a.length)[0];
  useEffect(() => {
    const activeGroup = navGroups.find(group => group.collapsible && group.items.some(item => item.href === selectedNavHref));
    if (activeGroup) setExpandedGroups(current => ({ ...current, [activeGroup.label]: true }));
  }, [selectedNavHref]);

  async function signOut() {
    await signOutAndRedirect();
  }

  async function changePeriod(value: string) {
    await selectPeriod(value);
    setPeriodId(value);
    setWorkspaceRevision(revision => revision + 1);
  }

  if (authRoute || publicRoute || portalRoute) return <>{children}</>;
  const initials = userName.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'BU';
  return <div className="app-shell">
    {open && <button className="nav-scrim" aria-label="Close navigation" onClick={() => setOpen(false)} />}
    <aside className={`sidebar ${open ? 'is-open' : ''}`}>
      <div className="institution">
        <Image src="/harambeeone-logo.png" width={42} height={42} alt="HarambeeOne" priority />
        <div><strong>HarambeeOne</strong><span>Bursar workspace</span></div>
        <button className="sidebar-close" onClick={() => setOpen(false)} aria-label="Close navigation"><X size={20} /></button>
      </div>
      <Link href="/workspace" className="school-switcher"><span className="school-mark">{schoolName.slice(0, 2).toUpperCase()}</span><span><small>Current school section</small><strong>{schoolName}</strong></span><ChevronDown size={16} /></Link>
      <nav className="primary-nav" aria-label="Primary navigation">
        {navGroups.map(group => {
          const expanded = !group.collapsible || Boolean(expandedGroups[group.label]);
          const labelId = `nav-${group.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
          return <section className="nav-group" key={group.label} aria-labelledby={labelId}>
            {group.collapsible
              ? <button type="button" id={labelId} className="nav-group-toggle" aria-expanded={expanded} onClick={() => setExpandedGroups(current => ({ ...current, [group.label]: !expanded }))}>{group.label}<ChevronDown size={15}/></button>
              : <span className="nav-label" id={labelId}>{group.label}</span>}
            {expanded && <div className="nav-group-items">{group.items.map(({ label, href, icon: Icon }) => {
              const active = selectedNavHref === href;
              return <Link className={active ? 'active' : ''} aria-current={active ? 'page' : undefined} href={href} key={href} prefetch={!group.collapsible} onClick={() => setOpen(false)}><Icon size={17} strokeWidth={1.8} /><span>{label}</span></Link>;
            })}</div>}
          </section>;
        })}
      </nav>
      <div className="sidebar-foot"><div className="sidebar-tools"><Link href="/institution"><Settings size={17} /> Institution settings</Link><Link href="/security"><ShieldCheck size={17}/> Account security</Link></div></div>
    </aside>
    <div className="workspace">
      <header className="top-nav">
        <button className="menu-button" onClick={() => setOpen(true)} aria-label="Open navigation"><Menu size={22} /></button>
        <div className="mobile-brand"><GraduationCap size={20} /><strong>HarambeeOne</strong></div>
        <div className="workspace-label"><span>School finance</span><strong>Bursar workspace</strong></div>
        {periods.length ? <label className="term-selector"><span>Academic period</span><select aria-label="Selected academic period" value={periodId} onChange={event => changePeriod(event.target.value)}>{periods.map(period => <option value={period.id} key={period.id}>{period.name} · {period.academic_year_name}{period.is_operational ? ' · Current' : ''}</option>)}</select><ChevronDown size={15} /></label> : <Link className="term-selector period-setup" href="/periods"><span>Academic period</span><strong>Set up calendar</strong><ChevronDown size={15}/></Link>}
        <NotificationIndicator/>
        {['owner', 'bursar', 'cashier'].includes(userRole) && <Link className="quick-action" href="/payments"><ReceiptText size={17} /> Record payment</Link>}
        <div className="user-area"><button className="user-menu" onClick={() => setUserOpen(value => !value)} aria-expanded={userOpen}><span>{initials}</span><div><strong>{userName}</strong><small>{userEmail || `${userRole} · Active`}</small></div><ChevronDown size={14} /></button>{userOpen && <div className="user-dropdown"><div><strong>{userName}</strong><span>{userEmail || userRole}</span></div><button onClick={signOut}><LogOut size={16}/>Sign out</button></div>}</div>
      </header>
      {pilotStatus?.restricted && <section className="pilot-banner" role="status" aria-label="Restricted real-data pilot">
        <ShieldCheck size={18}/>
        <div><strong>Restricted real-data pilot</strong><span>Core learner and bursar workflows are available. AI, public campaigns, external integrations, bulk CSV exports and provider messaging are disabled to reduce exposure while controls are being validated.</span></div>
      </section>}
      <main className="page-canvas" key={workspaceRevision}>{children}</main>
    </div>
  </div>;
}
