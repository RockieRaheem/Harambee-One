'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, RefreshCw, X } from 'lucide-react';
import { clientFetch as fetch } from '@/lib/api/client';

type Allocation = {
  student_id: string;
  learner: string;
  admission_no: string;
  amount: number;
};
type Transaction = {
  id: string;
  received_at: string;
  receipt_no: string;
  source_reference: string;
  payer_name: string | null;
  channel: string;
  transaction_type: 'receipt' | 'refund' | 'reversal';
  original_receipt_no: string | null;
  receipt_amount: number;
  amount: number;
  allocations: Allocation[];
};
type Details = {
  day: string;
  time_zone: string;
  receipts: number;
  net_collected: number;
  page: number;
  pages: number;
  items: Transaction[];
};

const money = (value: number) =>
  `UGX ${Number(value).toLocaleString('en-UG', { maximumFractionDigits: 0 })}`;
const time = (value: string) =>
  new Intl.DateTimeFormat('en-UG', {
    timeZone: 'Africa/Kampala',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
const dayLabel = (value: string) =>
  new Intl.DateTimeFormat('en-UG', {
    timeZone: 'Africa/Kampala',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${value}T12:00:00Z`));
const readable = (value: string) => value.replaceAll('_', ' ');

export default function DailyCollectionDetails({
  baseUrl,
  day,
  onClose,
}: {
  baseUrl: string;
  day: string;
  onClose: () => void;
}) {
  const [page, setPage] = useState(1);
  const [details, setDetails] = useState<Details | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError('');
      try {
        const url = new URL(baseUrl, window.location.origin);
        url.pathname += '/details';
        url.searchParams.set('day', day);
        url.searchParams.set('page', String(page));
        const response = await fetch(url.toString(), {
          cache: 'no-store',
          signal: controller.signal,
        });
        const body = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(
            typeof body?.detail === 'string'
              ? body.detail
              : 'The transactions for this day could not be loaded.',
          );
        }
        if (!controller.signal.aborted) setDetails(body as Details);
      } catch (reason) {
        if (!controller.signal.aborted) {
          setError(
            reason instanceof Error
              ? reason.message
              : 'The transactions for this day could not be loaded.',
          );
          setDetails(null);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [baseUrl, day, page, retry]);

  return (
    <section id="report-day-details" className="panel report-day-details no-print" aria-label={`Transactions on ${dayLabel(day)}`}>
      <header className="report-day-heading">
        <div>
          <span className="eyebrow">Daily collections detail</span>
          <h3>{dayLabel(day)}</h3>
          <p>Times shown in Uganda time (EAT). Refunds and reversals reduce the net total.</p>
        </div>
        <button type="button" className="btn" onClick={onClose} aria-label="Close day details">
          <X size={16} /> Close
        </button>
      </header>
      {loading && <div className="report-day-state" role="status"><RefreshCw className="spin" size={18} /> Loading transactions…</div>}
      {error && <div className="report-day-state report-day-error" role="alert">{error}<button type="button" className="text-button" onClick={() => setRetry(value => value + 1)}>Try again</button></div>}
      {details && !loading && (
        <>
          <div className="report-day-summary">
            <span>{details.receipts.toLocaleString('en-UG')} transaction{details.receipts === 1 ? '' : 's'}</span>
            <strong>{money(details.net_collected)} net collected</strong>
          </div>
          {details.items.length ? (
            <div className="table-wrap">
              <table className="data-table report-day-table">
                <thead><tr><th>Time</th><th>Transaction</th><th>Payer</th><th>Learner account</th><th>Channel & reference</th><th>Amount in report</th></tr></thead>
                <tbody>
                  {details.items.map(item => (
                    <tr key={item.id}>
                      <td data-label="Time">{time(item.received_at)}</td>
                      <td data-label="Transaction" className="entity"><strong>{item.receipt_no}</strong><small>{readable(item.transaction_type)}{item.original_receipt_no ? ` · Corrects ${item.original_receipt_no}` : ''}</small></td>
                      <td data-label="Payer">{item.payer_name || 'Not recorded'}</td>
                      <td data-label="Learner account">
                        <div className="report-day-learners">
                          {item.allocations.map(allocation => (
                            <span key={allocation.student_id}>
                              <Link href={`/students/${allocation.student_id}`}>{allocation.learner}</Link>
                              <small>{allocation.admission_no} · {money(allocation.amount)}</small>
                            </span>
                          ))}
                        </div>
                      </td>
                      <td data-label="Channel & reference" className="entity"><strong>{readable(item.channel)}</strong><small>{item.source_reference}</small></td>
                      <td data-label="Amount in report" className="amount"><strong>{money(item.amount)}</strong>{item.amount !== item.receipt_amount && <small>Full transaction: {money(item.receipt_amount)}</small>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="report-day-state">No transactions match this day and the current report filters.</p>}
          {details.pages > 1 && (
            <nav className="report-day-pages" aria-label="Transaction pages">
              <button type="button" className="btn" disabled={page <= 1} onClick={() => setPage(value => value - 1)}><ArrowLeft size={15} /> Previous</button>
              <span>Page {page} of {details.pages}</span>
              <button type="button" className="btn" disabled={page >= details.pages} onClick={() => setPage(value => value + 1)}>Next <ArrowRight size={15} /></button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
