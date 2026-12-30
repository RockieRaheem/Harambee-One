'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { ArrowRight, CalendarClock, Check, FileText, History, LockKeyhole, RefreshCw, Scale, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/ui';
import { clientFetch as fetch } from '@/lib/api/client';
import { getPrimarySchool, type School } from '@/lib/school';
import './governance.css';

const POLICY_API = '/api/backend/api/v1/data-governance/retention-policy';

type RetentionPolicy = {
  configured: boolean;
  version?: number;
  inactive_learner_months?: number;
  policy_reference?: string;
  lawful_basis?: string;
  approved_by?: string;
  approved_at?: string;
};

async function responseError(response: Response, fallback: string): Promise<string> {
  const body = await response.json().catch(() => null) as { detail?: unknown } | null;
  return typeof body?.detail === 'string' ? body.detail : fallback;
}

export default function Governance() {
  const [policy, setPolicy] = useState<RetentionPolicy | null>(null);
  const [role, setRole] = useState<School['role']>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [readError, setReadError] = useState('');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setReadError('');
    try {
      const [school, response] = await Promise.all([
        getPrimarySchool(),
        fetch(POLICY_API, { cache: 'no-store' }),
      ]);
      if (!response.ok) throw new Error(await responseError(response, 'The retention policy could not be loaded.'));
      setRole(school.role);
      setPolicy(await response.json() as RetentionPolicy);
    } catch (error) {
      setReadError(error instanceof Error ? error.message : 'The retention policy could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || role !== 'owner' || policy === null) return;
    setSaving(true);
    setFormError('');
    setNotice('');
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch(POLICY_API, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inactive_learner_months: Number(form.get('inactive_learner_months')),
          policy_reference: String(form.get('policy_reference') || '').trim(),
          lawful_basis: String(form.get('lawful_basis') || '').trim(),
        }),
      });
      if (!response.ok) throw new Error(await responseError(response, 'The policy could not be activated. Please review the fields and try again.'));
      setPolicy(await response.json() as RetentionPolicy);
      setNotice('The new policy version is active. Learner records still require an individual human eligibility review.');
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'The policy could not be activated.');
    } finally {
      setSaving(false);
    }
  }

  return <main className="governance-page">
    <PageHeader
      eyebrow="Data governance · Institutional authority"
      title="Retention policy"
      description="Set when inactive learner records may be reviewed. The school approves the period; HarambeeOne never deletes learner data automatically."
    />

    <div className="governance-intro">
      <div className="governance-intro-icon"><ShieldCheck size={24} aria-hidden="true" /></div>
      <div>
        <span className="governance-eyebrow">A controlled starting point</span>
        <h2>Review eligibility, not automatic deletion.</h2>
        <p>The policy sets the earliest review point. Legal holds, balances, guardian access and other safeguards are checked for each learner before any owner-authorised action.</p>
      </div>
    </div>

    {readError && <div className="governance-load-error" role="alert">
      <div><strong>Policy unavailable</strong><p>{readError}</p></div>
      <button type="button" onClick={() => void load()}><RefreshCw size={15} /> Retry</button>
    </div>}

    {loading && <section className="governance-loading" role="status">Loading the school’s retention policy…</section>}

    {!loading && !readError && policy && <>
      <div className="governance-grid">
        <section className="governance-card governance-current" aria-labelledby="current-policy-heading">
          <div className="governance-card-head">
            <div><span className="governance-eyebrow">Current school decision</span><h2 id="current-policy-heading">Active policy</h2></div>
            <span className={policy.configured ? 'governance-pill active' : 'governance-pill pending'}>
              {policy.configured ? <><Check size={14} /> Version {policy.version}</> : <><LockKeyhole size={14} /> Not configured</>}
            </span>
          </div>
          {policy.configured ? <>
            <div className="governance-period">
              <CalendarClock size={22} aria-hidden="true" />
              <div><span>Inactive learner review begins after</span><strong>{policy.inactive_learner_months} months</strong></div>
            </div>
            <dl className="governance-facts">
              <div><dt>Approved reference</dt><dd>{policy.policy_reference}</dd></div>
              <div><dt>Documented lawful basis</dt><dd>{policy.lawful_basis}</dd></div>
              <div><dt>Approved by</dt><dd>{policy.approved_by || 'School owner'}</dd></div>
              <div><dt>Activated</dt><dd>{policy.approved_at ? new Date(policy.approved_at).toLocaleString('en-UG') : 'Not recorded'}</dd></div>
            </dl>
            <p className="governance-current-note"><History size={15} aria-hidden="true" /> Replacing this policy creates another permanent version; earlier decisions remain in the audit history.</p>
          </> : <div className="governance-empty">
            <LockKeyhole size={25} aria-hidden="true" />
            <strong>Reviews are blocked until a policy is approved.</strong>
            <p>No retention period has been set. The school owner can enter an approved period and authority reference alongside.</p>
            {role === 'owner' && <a href="#policy-editor">Set up the policy <ArrowRight size={15} /></a>}
          </div>}
        </section>

        <section className="governance-card governance-editor" id="policy-editor" aria-labelledby="policy-editor-heading">
          <div className="governance-card-head">
            <div><span className="governance-eyebrow">Owner action</span><h2 id="policy-editor-heading">{policy.configured ? 'Create a revised version' : 'Activate a policy'}</h2></div>
            <FileText size={20} aria-hidden="true" />
          </div>
          {role === 'owner' ? <>
            <p className="governance-editor-intro">Use only a period and lawful basis approved by your school or legal adviser. This action requires recent two-step verification.</p>
            <form className="governance-form" key={policy.version ?? 'new'} onSubmit={submit}>
              <div className="governance-field">
                <label htmlFor="retention-months">Inactive period before review <span>Months</span></label>
                <input id="retention-months" name="inactive_learner_months" type="number" inputMode="numeric" min={1} max={240} step={1} required defaultValue={policy.inactive_learner_months ?? ''} placeholder="Enter approved number of months" />
                <small>This starts from the learner’s inactive-status date. It does not trigger deletion.</small>
              </div>
              <div className="governance-field">
                <label htmlFor="retention-reference">Policy or authority reference</label>
                <input id="retention-reference" name="policy_reference" required minLength={3} maxLength={160} defaultValue={policy.policy_reference ?? ''} placeholder="For example, an approved policy code or board minute" />
                <small>Use a reference your school can find again during an audit.</small>
              </div>
              <div className="governance-field">
                <label htmlFor="retention-basis">Documented lawful basis</label>
                <textarea id="retention-basis" name="lawful_basis" rows={4} required minLength={20} maxLength={500} defaultValue={policy.lawful_basis ?? ''} placeholder="Describe why the school needs this period and the authority that approved it." />
                <small>Keep individual learner details out of this school-wide policy.</small>
              </div>
              <label className="governance-confirm"><input type="checkbox" required /><span>I confirm these details match the school’s approved retention decision.</span></label>
              {formError && <div className="governance-form-error" role="alert">{formError}</div>}
              {notice && <div className="governance-form-success" role="status"><Check size={17} />{notice}</div>}
              <button className="governance-submit" type="submit" disabled={saving}><ShieldCheck size={17} />{saving ? 'Activating version…' : policy.configured ? 'Activate revised version' : 'Activate policy'}</button>
            </form>
          </> : <div className="governance-readonly"><LockKeyhole size={21} /><strong>Owner approval required</strong><p>You can read the active policy, but only the school owner can create a new version.</p></div>}
        </section>
      </div>

      <section className="governance-guardrails" aria-labelledby="guardrails-heading">
        <div className="governance-guardrails-head"><Scale size={20} aria-hidden="true" /><div><span className="governance-eyebrow">Before any learner action</span><h2 id="guardrails-heading">Four checks remain in place</h2></div></div>
        <div className="governance-guardrail-grid">
          <div><span>01</span><strong>Inactive status and time</strong><p>The learner must be inactive and the approved period must have elapsed.</p></div>
          <div><span>02</span><strong>No active legal hold</strong><p>A hold pauses the process, regardless of age.</p></div>
          <div><span>03</span><strong>Clear account and access</strong><p>Non-zero balances and active guardian access block action.</p></div>
          <div><span>04</span><strong>Support history review</strong><p>Any referral or campaign needs a separate safeguarding decision.</p></div>
        </div>
        <p className="governance-evidence-note"><History size={16} aria-hidden="true" /> Financial history, receipts, audits and policy versions remain preserved. No action is automatic.</p>
      </section>
    </>}
  </main>;
}
