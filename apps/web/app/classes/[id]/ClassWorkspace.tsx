'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, BookOpen, ClipboardList, CreditCard, Layers3, Search, Users, CalendarClock } from 'lucide-react';
import { PageHeader, SectionHeader } from '@/components/ui';
import { clientFetch as fetch } from '@/lib/api/client';
import { getPrimarySchool } from '@/lib/school';
import { getSelectedPeriod, type AcademicPeriod } from '@/lib/period';

type Stream = { id: string; name: string };
type AcademicClass = {
  id: string;
  name: string;
  level: string;
  canonical_code: string | null;
  student_count: number;
  draft_fee_count: number;
  published_fee_count: number;
  draft_requirement_count: number;
  published_requirement_count: number;
  streams: Stream[];
};
type Learner = {
  id: string;
  admission_no: string;
  full_name: string;
  status: string;
  stream_name: string | null;
};

export default function ClassWorkspace({ classId }: { classId: string }) {
  const [classroom, setClassroom] = useState<AcademicClass | null>(null);
  const [period, setPeriod] = useState<AcademicPeriod | null>(null);
  const [learners, setLearners] = useState<Learner[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [streamFilter, setStreamFilter] = useState('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [school, selectedPeriod] = await Promise.all([getPrimarySchool(), getSelectedPeriod()]);
      const [classesResponse, learnersResponse] = await Promise.all([
        fetch(`/api/backend/api/v1/schools/${school.id}/classes`, { cache: 'no-store' }),
        fetch(`/api/backend/api/v1/classes/${classId}/roster?period_id=${encodeURIComponent(selectedPeriod.id)}`, { cache: 'no-store' }),
      ]);
      if (!classesResponse.ok) throw new Error('The class structure could not be loaded.');
      const classes = await classesResponse.json() as AcademicClass[];
      const selectedClass = classes.find(item => item.id === classId);
      if (!selectedClass) throw new Error('This class was not found in your school section.');
      if (!learnersResponse.ok) throw new Error('The learner roster could not be loaded. Your role may not have learner access.');
      const roster = await learnersResponse.json() as { items: Learner[] };
      setClassroom(selectedClass);
      setPeriod(selectedPeriod);
      setLearners(roster.items);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The class could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [classId]);

  useEffect(() => { void load(); }, [load]);

  const visible = useMemo(() => {
    const search = query.trim().toLowerCase();
    return learners.filter(item =>
      (streamFilter === 'all' || (streamFilter === 'none' ? !item.stream_name : item.stream_name === streamFilter))
      && (!search || `${item.full_name} ${item.admission_no}`.toLowerCase().includes(search))
    );
  }, [learners, query, streamFilter]);
  const unstreamed = learners.filter(item => !item.stream_name).length;

  if (loading && !classroom) return <div className="page-state"><h1>Opening class…</h1><p>Loading the current-term learner roster.</p></div>;
  if (error && !classroom) return <div className="page-state"><h1>Class unavailable</h1><p role="alert">{error}</p><button className="btn" onClick={() => void load()}>Try again</button><Link className="btn" href="/classes">Back to classes</Link></div>;
  if (!classroom || !period) return null;

  return <>
    <PageHeader eyebrow="Bursar · Class workspace" title={classroom.name} description={`${period.name} · ${period.academic_year_name} · ${classroom.canonical_code ? `Code ${classroom.canonical_code}` : 'Custom class'}`} actions={<Link className="btn" href="/classes"><ArrowLeft size={16}/>All classes</Link>}/>
    {error && <div className="form-error page-error" role="alert">{error}<button onClick={() => void load()}>Retry</button></div>}
    <div className="class-workspace-intro">
      <div><span>Current term</span><strong>{learners.length}</strong><small>learners placed here, including inactive accounts</small></div>
      <div><span>Streams</span><strong>{classroom.streams.length}</strong><small>{unstreamed ? `${unstreamed} learner(s) without a stream` : 'All current learners assigned to streams'}</small></div>
      <div><span>Historical footprint</span><strong>{classroom.student_count}</strong><small>distinct learners ever placed here; history is retained</small></div>
    </div>
    <section className="panel class-workspace-panel">
      <SectionHeader title="Learners in this class" subtitle={`Current placement in ${period.name}, ${period.academic_year_name}. Open a learner to review their full account and placement history.`}/>
      <div className="class-roster-filters">
        <label><Search size={16}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search name or admission number" aria-label="Search class learners"/></label>
        <select value={streamFilter} onChange={event => setStreamFilter(event.target.value)} aria-label="Filter by stream"><option value="all">All streams</option>{classroom.streams.map(stream => <option value={stream.name} key={stream.id}>{stream.name}</option>)}{unstreamed > 0 && <option value="none">No stream</option>}</select>
        <span>{visible.length} of {learners.length} learners</span>
      </div>
      <div className="table-wrap"><table className="data-table"><thead><tr><th>Learner</th><th>Admission number</th><th>Stream</th><th>Status</th><th>Account</th></tr></thead><tbody>
        {visible.map(item => <tr key={item.id}><td className="entity"><Link href={`/students/${item.id}`}><strong>{item.full_name}</strong></Link></td><td>{item.admission_no}</td><td>{item.stream_name ?? 'No stream'}</td><td>{item.status.replaceAll('_', ' ')}</td><td><Link className="text-button" href={`/students/${item.id}`}>View learner →</Link></td></tr>)}
        {!visible.length && <tr><td colSpan={5}><div className="empty-register"><Users/><strong>{learners.length ? 'No learners match your search' : 'No learners placed in this class this term'}</strong><span>{learners.length ? 'Try a different name or stream.' : 'Register or review learner placements in the student registry. Prior-term learners are not moved automatically.'}</span></div></td></tr>}
      </tbody></table></div>
    </section>
    <section className="panel class-workspace-panel">
      <SectionHeader title="Class setup & bursar work" subtitle="Term-specific fees and requirements are reviewed in their own workspaces; older records remain on the learner accounts."/>
      <div className="class-activity-grid">
        <Link href={`/fees?class=${encodeURIComponent(classroom.id)}`}><CreditCard size={20}/><strong>Fees & billing</strong><span>{classroom.published_fee_count} published · {classroom.draft_fee_count} draft plan(s) across periods</span><small>Review this term’s plan and posting →</small></Link>
        <Link href={`/requirements?class=${encodeURIComponent(classroom.id)}`}><ClipboardList size={20}/><strong>Requirements</strong><span>{classroom.published_requirement_count} published · {classroom.draft_requirement_count} draft requirement(s) across periods</span><small>Review this term’s assignments →</small></Link>
        <Link href="/payments"><BookOpen size={20}/><strong>Payments</strong><span>Receive and allocate payments to learner accounts.</span><small>Open payment desk →</small></Link>
        <Link href="/transfers"><Layers3 size={20}/><strong>Placements & transfers</strong><span>Move learners with review; old fees, requirements and payments stay in history.</span><small>Review movements →</small></Link>
        <Link href="/rollover"><CalendarClock size={20}/><strong>Next-term rollover</strong><span>Review each learner before placing them in another term or class.</span><small>Open rollover review →</small></Link>
      </div>
    </section>
  </>;
}
