import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowUpRight, HandHeart, ReceiptText } from 'lucide-react';
import PortalShell from '@/components/PortalShell';
import { authorizedBackendFetch } from '@/lib/api/server';

type Profile = { display_name: string; show_public_name: boolean };
type Contribution = {
  id: string;
  public_reference: string;
  campaign_code: string;
  amount: string;
  currency: string;
  status: string;
  created_at: string;
  verified_at: string | null;
  receipt_available: boolean;
};

const money = (value: number | string) => `UGX ${Number(value).toLocaleString('en-UG')}`;

export default async function DonorPage() {
  const [profileResponse, contributionResponse] = await Promise.all([
    authorizedBackendFetch('/api/v1/donor/profile'),
    authorizedBackendFetch('/api/v1/support/donor/contributions'),
  ]);

  if (profileResponse.status === 401) redirect('/login?error=session_expired&next=/donor');
  if (profileResponse.status === 403 || profileResponse.status === 404) redirect('/welcome');
  if (!profileResponse.ok) {
    return (
      <PortalShell label="Donor workspace">
        <div className="portal-empty" role="alert">
          <HandHeart />
          <h2>We could not load your donor workspace</h2>
          <p>Your account is safe. The service may be temporarily unavailable.</p>
          <Link className="btn primary" href="/donor">Try again</Link>
        </div>
      </PortalShell>
    );
  }

  const profile: Profile = await profileResponse.json();
  if (!contributionResponse.ok) {
    return (
      <PortalShell label="Donor workspace">
        <div className="portal-empty" role="alert">
          <ReceiptText />
          <h2>Contribution history is temporarily unavailable</h2>
          <p>We cannot confirm your giving history right now. No records have been changed.</p>
          <Link className="btn primary" href="/donor">Try again</Link>
        </div>
      </PortalShell>
    );
  }
  const contributions: Contribution[] = await contributionResponse.json();
  const verified = contributions
    .filter(item => item.status === 'verified')
    .reduce((sum, item) => sum + Number(item.amount), 0);
  const receipts = contributions.filter(item => item.receipt_available).length;

  return (
    <PortalShell label="Donor workspace">
      <div className="donor-home">
        <section className="portal-intro">
          <span>Welcome, {profile.display_name}</span>
          <h1>Every contribution has a clear path.</h1>
          <p>See what the school has verified, follow your support, and keep your receipts together.</p>
          <Link className="btn primary" href="/support">Explore campaigns <ArrowUpRight size={16} /></Link>
        </section>

        <section className="donor-summary" aria-label="Your giving at a glance">
          <article>
            <HandHeart aria-hidden="true" />
            <span>Verified support</span>
            <strong>{money(verified)}</strong>
            <small>{contributions.length} contribution{contributions.length === 1 ? '' : 's'} recorded</small>
          </article>
          <article>
            <ReceiptText aria-hidden="true" />
            <span>Official receipts</span>
            <strong>{receipts}</strong>
            <small>Issued only after the school confirms settlement</small>
          </article>
        </section>

        {contributions.length ? (
          <section className="portal-list">
            <header>
              <div>
                <h2>Contribution history</h2>
                <p>Pending support is not counted as verified until the school confirms it.</p>
              </div>
              <Link className="btn" href="/support">Support another campaign</Link>
            </header>
            {contributions.map(item => (
              <article key={item.id}>
                <div>
                  <strong>{item.campaign_code}</strong>
                  <small>{item.public_reference} · {new Date(item.created_at).toLocaleDateString('en-UG')}</small>
                </div>
                <b>{money(item.amount)}</b>
                <span className={`status ${item.status}`}>{item.status.replaceAll('_', ' ')}</span>
                {item.receipt_available
                  ? <Link className="btn compact" href={`/donor/receipts/${item.id}`}>View receipt</Link>
                  : <small>Awaiting school verification</small>}
              </article>
            ))}
          </section>
        ) : (
          <div className="portal-empty">
            <HandHeart />
            <h2>Start with a verified campaign</h2>
            <p>Choose a school-approved need and follow what happens after you give.</p>
            <Link className="btn primary" href="/support">Browse campaigns</Link>
          </div>
        )}
      </div>
    </PortalShell>
  );
}
