'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, ArrowUpRight, Check, Clipboard, Database, Fingerprint, History, Link2, ShieldCheck } from 'lucide-react';
import { FilterSearch, PageHeader, RegisterFilters } from '@/components/ui';
import { getPrimarySchool } from '@/lib/school';
import { clientFetch as fetch } from '@/lib/api/client';
import './audit.css';

const API = '/api/backend/api/v1/audit-events';
const PAGE_SIZE = 100;
type StellarPayment = {
  transaction_hash: string; ledger: number | null; transaction_time: string | null;
  kind: 'related_stellar_donation'; pledge_status: string;
};
type AuditEvent = {
  id: string; entity_type: string; entity_id: string; action: string;
  actor: string; summary: string; occurred_at: string;
  event_fingerprint: string; stellar_payment: StellarPayment | null;
};
type Summary = { total_events: number; verified_stellar_donations: number };

function label(value: string) { return value.replaceAll('_', ' '); }
function explorer(hash: string) { return `https://stellar.expert/explorer/testnet/tx/${hash}`; }

export default function AuditClient() {
  const [schoolId, setSchoolId] = useState('');
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('all');
  const [action, setAction] = useState('all');
  const [period, setPeriod] = useState('all');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [copied, setCopied] = useState('');

  const load = useCallback(async (id: string) => {
    const [eventResponse, summaryResponse] = await Promise.all([
      fetch(`${API}?school_id=${id}&limit=${PAGE_SIZE}`, { cache: 'no-store' }),
      fetch(`${API}/summary?school_id=${id}`, { cache: 'no-store' }),
    ]);
    if (!eventResponse.ok || !summaryResponse.ok) throw new Error('The audit service could not load this school’s records.');
    const next = await eventResponse.json() as AuditEvent[];
    setEvents(next);
    setHasMore(next.length === PAGE_SIZE);
    setSummary(await summaryResponse.json() as Summary);
  }, []);

  async function loadOlder() {
    const last = events.at(-1);
    if (!last || loadingMore || !hasMore) return;
    setLoadingMore(true);
    setError('');
    try {
      const response = await fetch(
        `${API}?school_id=${schoolId}&limit=${PAGE_SIZE}&before=${last.id}`,
        { cache: 'no-store' }
      );
      if (!response.ok) throw new Error('Older events could not be loaded.');
      const next = await response.json() as AuditEvent[];
      setEvents(current => [...current, ...next]);
      setHasMore(next.length === PAGE_SIZE);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Older events could not be loaded.');
    } finally {
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    let active = true;
    getPrimarySchool().then(async school => {
      if (!active) return;
      setSchoolId(school.id);
      await load(school.id);
    }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : 'Audit service is unavailable.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [load]);

  const selected = events.find(event => event.id === selectedId) || null;
  const types = Array.from(new Set(events.map(event => event.entity_type))).sort();
  const actions = Array.from(new Set(events.map(event => event.action))).sort();
  const visible = useMemo(() => events.filter(event => {
    const age = Date.now() - new Date(event.occurred_at).getTime();
    const inPeriod = period === 'all' || age <= Number(period) * 86_400_000;
    return (kind === 'all' || event.entity_type === kind) &&
      (action === 'all' || event.action === action) && inPeriod &&
      `${event.summary} ${event.actor} ${event.entity_type} ${event.entity_id} ${event.id} ${event.event_fingerprint}`
        .toLowerCase().includes(query.toLowerCase());
  }), [action, events, kind, period, query]);
  const today = events.filter(event => new Date(event.occurred_at).toDateString() === new Date().toDateString()).length;

  async function copy(value: string, field: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(field);
      window.setTimeout(() => setCopied(''), 1800);
    } catch { setError('Copy failed. Select the full value shown and copy it manually.'); }
  }

  return <main className="audit-workspace">
    <PageHeader eyebrow="Governance · school evidence" title="Audit trail" description="Find a school action, inspect its full fingerprint, and open a verified donation on Stellar in one click." />
    <section className="audit-hero">
      <div className="audit-hero-icon"><Fingerprint size={24} /></div>
      <div><span className="audit-kicker">Private history · clear evidence</span><h2>Know what happened, and where its proof lives.</h2>
        <p>School changes are recorded in an append-only database. Confirmed Stellar donations have a public Testnet transaction you can inspect. Other audit events are not on-chain; their fingerprints are shown for private review.</p></div>
    </section>
    {error && <div className="audit-alert" role="alert">{error}</div>}
    <div className="audit-metrics">
      <div><History size={18}/><span>School events</span><strong>{summary?.total_events ?? '—'}</strong><small>All database audit events</small></div>
      <div><Link2 size={18}/><span>Stellar donations</span><strong>{summary?.verified_stellar_donations ?? '—'}</strong><small>Confirmed Testnet payments</small></div>
      <div><Activity size={18}/><span>Activity today</span><strong>{loading ? '—' : today}</strong><small>In the loaded events</small></div>
      <div><ShieldCheck size={18}/><span>Audit storage</span><strong>Append-only</strong><small>Updates and deletes blocked</small></div>
    </div>
    <section className="audit-register">
      <div className="audit-register-heading">
        <div><span className="audit-kicker">Event register</span><h2>School activity</h2>
          <p>Showing {events.length} of {summary?.total_events ?? '—'} newest events. Select a row for full evidence; load older events below.</p></div>
        <button type="button" className="audit-refresh" disabled={!schoolId || loading} onClick={() => { setError(''); void load(schoolId).catch(() => setError('Could not refresh the audit trail.')); }}>Refresh</button>
      </div>
      <RegisterFilters shown={visible.length} total={events.length} active={Boolean(query || kind !== 'all' || action !== 'all' || period !== 'all')} onReset={() => { setQuery(''); setKind('all'); setAction('all'); setPeriod('all'); }}>
        <FilterSearch value={query} onChange={setQuery} placeholder="Search action, actor, ID or fingerprint" />
        <select className="select-control" value={kind} aria-label="Record type" onChange={event => setKind(event.target.value)}><option value="all">All record types</option>{types.map(type => <option key={type} value={type}>{label(type)}</option>)}</select>
        <select className="select-control" value={action} aria-label="Action" onChange={event => setAction(event.target.value)}><option value="all">All actions</option>{actions.map(value => <option key={value} value={value}>{label(value)}</option>)}</select>
        <select className="select-control" value={period} aria-label="Time range" onChange={event => setPeriod(event.target.value)}><option value="all">Any time</option><option value="1">Last 24 hours</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select>
      </RegisterFilters>
      <div className="audit-layout">
        <div className="audit-list" role="list" aria-label="Audit events">
          {visible.map(event => <button className={`audit-row ${selectedId === event.id ? 'selected' : ''}`} type="button" role="listitem" key={event.id} onClick={() => { setSelectedId(event.id); setError(''); }}>
            <span className="audit-row-icon">{event.stellar_payment ? <Link2 size={17}/> : <Database size={17}/>}</span>
            <span className="audit-row-main"><strong>{event.summary}</strong><small>{label(event.entity_type)} · {label(event.action)}</small></span>
            <span className="audit-row-end"><time dateTime={event.occurred_at}>{new Date(event.occurred_at).toLocaleString('en-UG')}</time><span className={`audit-proof-state ${event.stellar_payment ? 'onchain' : ''}`}>{event.stellar_payment ? 'Related Stellar payment' : 'Database event'}</span></span>
          </button>)}
          {!visible.length && <div className="audit-empty"><History size={28}/><strong>No matching events</strong><p>Try another filter or load older events.</p></div>}
          {hasMore && <button className="audit-load-more" type="button" disabled={loadingMore} onClick={() => void loadOlder()}>{loadingMore ? 'Loading older events…' : 'Load older events'}</button>}
        </div>
        <aside className="audit-detail" aria-label="Audit evidence details">
          {selected ? <><div className="audit-detail-top"><span className="audit-kicker">Selected event</span><h3>{selected.summary}</h3><p>{new Date(selected.occurred_at).toLocaleString('en-UG')} · {label(selected.action)}</p></div>
            <div className="audit-detail-body">
              <div className="audit-field"><span>Record type</span><strong>{label(selected.entity_type)}</strong></div>
              <div className="audit-field"><span>Actor</span><strong>{selected.actor}</strong></div>
              <div className="audit-field"><span>Full record ID</span><code>{selected.entity_id}</code><button type="button" onClick={() => void copy(selected.entity_id, 'record')}>{copied === 'record' ? <Check size={14}/> : <Clipboard size={14}/>} {copied === 'record' ? 'Copied' : 'Copy'}</button></div>
              <div className="audit-field"><span>Audit event ID</span><code>{selected.id}</code></div>
              <div className="audit-field"><span>Private SHA-256 event fingerprint</span><code>{selected.event_fingerprint}</code><button type="button" onClick={() => void copy(selected.event_fingerprint, 'fingerprint')}>{copied === 'fingerprint' ? 'Copied' : 'Copy fingerprint'}</button><small>This is calculated from the database record, not anchored on Stellar.</small></div>
              {selected.stellar_payment ? <div className="audit-chain-proof">
                <span className="audit-proof-state onchain">Related verified Stellar donation</span>
                <p>This transaction proves the related XLM payment, not the audit event itself. The school’s private learner details are not on-chain.</p>
                <div className="audit-field"><span>School pledge status</span><strong>{label(selected.stellar_payment.pledge_status)}</strong>{selected.stellar_payment.pledge_status === 'reversed' && <small>The school reversed the account credit; the original Testnet transfer remains visible.</small>}</div>
                <div className="audit-field"><span>Testnet ledger</span><strong>{selected.stellar_payment.ledger ?? 'Not recorded'}</strong></div>
                <div className="audit-field"><span>Full transaction hash</span><code>{selected.stellar_payment.transaction_hash}</code><button type="button" onClick={() => void copy(selected.stellar_payment!.transaction_hash, 'transaction')}>{copied === 'transaction' ? 'Copied' : 'Copy hash'}</button></div>
                <a className="audit-explorer" href={explorer(selected.stellar_payment.transaction_hash)} target="_blank" rel="noopener noreferrer">View payment on Stellar Testnet <ArrowUpRight size={15}/></a>
              </div> : <div className="audit-chain-empty"><Database size={18}/><div><strong>Database audit evidence</strong><p>No Stellar transaction is associated with this event. The audit row is append-only, but it is not an on-chain record.</p></div></div>}
            </div></> : <div className="audit-detail-placeholder"><Fingerprint size={28}/><strong>Select an event</strong><p>Its full identifiers, private fingerprint and any related Stellar payment will appear here.</p></div>}
        </aside>
      </div>
    </section>
  </main>;
}
