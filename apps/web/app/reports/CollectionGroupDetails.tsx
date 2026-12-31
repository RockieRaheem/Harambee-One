'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  group_start: string;
  start_date: string;
  end_date: string;
  time_zone: string;
  receipts: number;
  net_collected: number;
  page: number;
  pages: number;
  items: Transaction[];
};

const money = (value: number) =>
  `UGX ${Number(value).toLocaleString('en-UG', { maximumFractionDigits: 0 })}`;
const dateTime = (value: string) =>
  new Intl.DateTimeFormat('en-UG', {
    timeZone: 'Africa/Kampala',
    dateStyle: 'medium',
    timeStyle: 'short',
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
export type CollectionType = 'collections_daily' | 'collections_weekly' | 'collections_monthly';
const periodLabel = (reportType: CollectionType, start: string) => {
  if (reportType === 'collections_daily') return dayLabel(start);
  if (reportType === 'collections_weekly') return `Week of ${dayLabel(start)}`;
  return new Intl.DateTimeFormat('en-UG', {
    timeZone: 'Africa/Kampala',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${start}T12:00:00Z`));
};

export default function CollectionGroupDetails({
  baseUrl,
  groupStart,
  reportType,
  onClose,
}: {
  baseUrl: string;
  groupStart: string;
  reportType: CollectionType;
  onClose: () => void;
}) {
  const [page, setPage] = useState(1);
  const [details, setDetails] = useState<Details | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const controls = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ));
      if (!controls.length) return;
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      } else if (!dialogRef.current.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [onClose]);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError('');
      try {
        const url = new URL(baseUrl, window.location.origin);
        url.pathname += '/details';
        url.searchParams.set('group_start', groupStart);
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
              : 'The transactions for this period could not be loaded.',
          );
        }
        if (!controller.signal.aborted) setDetails(body as Details);
      } catch (reason) {
        if (!controller.signal.aborted) {
          setError(
            reason instanceof Error
              ? reason.message
              : 'The transactions for this period could not be loaded.',
          );
          setDetails(null);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [baseUrl, groupStart, page, retry]);

  useEffect(() => {
    dialogRef.current?.scrollTo(0, 0);
  }, [page]);

  return createPortal(
    <div className="report-day-overlay no-print" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={dialogRef} id="report-day-dialog" className="report-day-details" role="dialog" aria-modal="true" aria-labelledby="report-day-title" aria-describedby="report-day-description" tabIndex={-1}>
      <header className="report-day-heading">
        <div>
          <span className="eyebrow">Collections detail</span>
          <h3 id="report-day-title">{periodLabel(reportType, groupStart)}</h3>
          <p id="report-day-description">Only transactions within the selected report dates are shown. Dates and times use Uganda time (EAT). Refunds and reversals reduce the net total.</p>
        </div>
        <button ref={closeRef} type="button" className="btn" onClick={onClose} aria-label="Close collection details">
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
            <span>{details.start_date} to {details.end_date}</span>
          </div>
          {details.items.length ? (
            <div className="table-wrap">
              <table className="data-table report-day-table">
                <thead><tr><th>When (Uganda)</th><th>Transaction</th><th>Payer</th><th>Learner account</th><th>Channel & reference</th><th>Amount in report</th></tr></thead>
                <tbody>
                  {details.items.map(item => (
                    <tr key={item.id}>
                      <td data-label="When (Uganda)">{dateTime(item.received_at)}</td>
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
          ) : <p className="report-day-state">No transactions match this period and the current report filters.</p>}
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
    </div>,
    document.body,
  );
}
