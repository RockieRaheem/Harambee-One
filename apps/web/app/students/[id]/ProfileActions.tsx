'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRightLeft, LoaderCircle, X } from 'lucide-react';
import { AcademicPeriod, getSelectedPeriod } from '@/lib/period';
import { clientFetch as fetch } from '@/lib/api/client';

const API = '/api/backend';
const money = (value: string | number) => `UGX ${Number(value).toLocaleString('en-UG')}`;

type Group = { id: string; name: string; streams: { id: string; name: string }[] };
type MovePreview = {
  source_label: string;
  target_label: string;
  period_label: string;
  account_balance: string;
  posted_fee_total: string;
  posted_requirement_total: string;
  fee_count: number;
  requirement_count: number;
  billing_message: string;
  review_token: string;
};

async function bodyOf(response: Response): Promise<Record<string, unknown>> {
  return response.json().catch(() => ({}));
}

function responseError(body: Record<string, unknown>, fallback: string): string {
  return typeof body.detail === 'string' ? body.detail : fallback;
}

export default function ProfileActions({ studentId, schoolId, currentStatus }: { studentId: string; schoolId: string; currentStatus: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [groups, setGroups] = useState<Group[]>([]);
  const [period, setPeriod] = useState<AcademicPeriod | null>(null);
  const [classId, setClassId] = useState('');
  const [streamId, setStreamId] = useState('');
  const [preview, setPreview] = useState<MovePreview | null>(null);
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [requestKey, setRequestKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const streams = useMemo(() => groups.find(group => group.id === classId)?.streams ?? [], [groups, classId]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([fetch(`${API}/api/v1/schools/${schoolId}/classes`), getSelectedPeriod()])
      .then(async ([response, selectedPeriod]) => {
        const body = await bodyOf(response);
        if (!response.ok) throw new Error(responseError(body, 'Classes could not be loaded.'));
        if (active) {
          setGroups(body as unknown as Group[]);
          setPeriod(selectedPeriod);
        }
      })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Move setup could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [open, schoolId]);

  function close() {
    if (saving) return;
    setOpen(false);
    setPreview(null);
    setReason('');
    setConfirmed(false);
    setError('');
  }

  function changeTarget(nextClassId: string, nextStreamId: string) {
    setClassId(nextClassId);
    setStreamId(nextStreamId);
    setPreview(null);
    setConfirmed(false);
    setError('');
  }

  async function changeStatus(value: string) {
    setError('');
    const response = await fetch(`${API}/api/v1/students/${studentId}/status`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: value }),
    });
    if (!response.ok) { setError('Status could not be updated.'); return; }
    router.refresh();
  }

  async function review() {
    if (!period || !classId) return;
    setLoading(true);
    setError('');
    const query = new URLSearchParams({ period_id: period.id, class_id: classId });
    if (streamId) query.set('stream_id', streamId);
    try {
      const response = await fetch(`${API}/api/v1/students/${studentId}/movement-preview?${query}`);
      const body = await bodyOf(response);
      if (!response.ok) throw new Error(responseError(body, 'Movement review could not be loaded.'));
      setPreview(body as MovePreview);
      setRequestKey(crypto.randomUUID());
      setConfirmed(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Movement review could not be loaded.');
    } finally {
      setLoading(false);
    }
  }

  async function save() {
    if (!preview || !period || !confirmed || reason.trim().length < 10) return;
    setSaving(true);
    setError('');
    try {
      const response = await fetch(`${API}/api/v1/students/${studentId}/transfer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          class_id: classId, stream_id: streamId || null, period_id: period.id,
          academic_year: period.academic_year, term: period.sequence,
          reason: reason.trim(), review_token: preview.review_token,
          review_confirmed: true, request_key: requestKey,
        }),
      });
      const body = await bodyOf(response);
      if (!response.ok) {
        if (response.status === 409) { setPreview(null); setConfirmed(false); }
        throw new Error(responseError(body, 'Movement could not be saved.'));
      }
      setOpen(false);
      setPreview(null);
      setReason('');
      setConfirmed(false);
      setNotice('Placement moved and recorded. Existing charges were preserved; review the new class billing before collecting more.');
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Movement could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  return <>
    <div className="page-actions">
      <select className="select-control" aria-label="Learner status" value={currentStatus} onChange={event => void changeStatus(event.target.value)}>
        <option value="active">Active</option><option value="withdrawn">Withdrawn</option><option value="completed">Completed</option><option value="transferred">Transferred out</option><option value="archived">Archived</option>
      </select>
      {currentStatus === 'active' && <button type="button" className="btn primary" onClick={() => setOpen(true)}><ArrowRightLeft size={15}/>Move learner</button>}
    </div>
    {!open && error && <div className="form-error" role="alert">{error}</div>}
    {notice && <div className="success-banner" role="status">{notice} <Link href="/fees">Review fees</Link> · <Link href="/requirements">Review requirements</Link><button type="button" onClick={() => setNotice('')} aria-label="Dismiss"><X size={15}/></button></div>}
    {open && <div className="modal-backdrop"><section className="modal placement-move-modal" role="dialog" aria-modal="true" aria-labelledby="move-title">
      <header><div><span>Controlled placement</span><h2 id="move-title">Move learner</h2><p>Review the effect on the learner account before confirming.</p></div><button type="button" onClick={close} disabled={saving} aria-label="Close movement"><X size={20}/></button></header>
      <div className="modal-form">
        {period && <p className="muted">Selected term: {period.name} · {period.academic_year}</p>}
        <label>New class<select required value={classId} disabled={loading || saving} onChange={event => changeTarget(event.target.value, '')}><option value="">Select class</option>{groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}</select></label>
        <label>New stream<select value={streamId} disabled={loading || saving || !classId} onChange={event => changeTarget(classId, event.target.value)}><option value="">No stream</option>{streams.map(stream => <option key={stream.id} value={stream.id}>{stream.name}</option>)}</select></label>
        {!preview && <p className="muted">Existing payments, fees, and requirements will remain on the learner account. A move cannot silently replace them.</p>}
        {preview && <section className="movement-review" aria-label="Movement impact">
          <h3>Review this change</h3>
          <p><strong>{preview.source_label}</strong> → <strong>{preview.target_label}</strong></p>
          <p>{preview.period_label}</p>
          <div className="movement-review-grid"><div><span>Account balance</span><strong>{money(preview.account_balance)}</strong></div><div><span>Posted fees retained</span><strong>{money(preview.posted_fee_total)}</strong></div><div><span>Posted requirements retained</span><strong>{money(preview.posted_requirement_total)}</strong></div></div>
          <p>{preview.billing_message}</p>
          <label>Reason for the move<textarea value={reason} onChange={event => setReason(event.target.value)} minLength={10} maxLength={500} required placeholder="Explain the approved class or stream change"/></label>
          <label className="check-row"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)}/>I reviewed the placement and understand that existing charges stay on the account.</label>
        </section>}
        {error && <div className="form-error" role="alert">{error}</div>}
        <footer><button type="button" className="btn" onClick={close} disabled={saving}>Cancel</button>{preview ? <button type="button" className="btn primary" onClick={() => void save()} disabled={saving || !confirmed || reason.trim().length < 10}>{saving ? <><LoaderCircle className="spin"/>Saving…</> : 'Confirm move'}</button> : <button type="button" className="btn primary" onClick={() => void review()} disabled={loading || !classId || !period}>{loading ? <><LoaderCircle className="spin"/>Loading…</> : 'Review impact'}</button>}</footer>
      </div>
    </section></div>}
  </>;
}
