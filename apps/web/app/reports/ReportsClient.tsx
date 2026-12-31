'use client';

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Download, FileSpreadsheet, Printer, RefreshCw } from 'lucide-react';
import { MetricCard, PageHeader, SectionHeader, Status } from '@/components/ui';
import { clientFetch as fetch } from '@/lib/api/client';
import { getSelectedPeriod, type AcademicPeriod } from '@/lib/period';
import { getPrimarySchool, type School } from '@/lib/school';
import { getPilotStatus, pilotBlocks, type PilotStatus } from '@/lib/pilot';
import CollectionGroupDetails, { type CollectionType } from './CollectionGroupDetails';

const API = '/api/backend';
type ReportOption = { key:string; title:string; description:string };
type StreamOption = { id:string; name:string };
type ClassOption = { id:string; name:string; streams:StreamOption[] };
type Catalog = { reports:ReportOption[]; classes:ClassOption[] };
type Column = { key:string; label:string; format:'text'|'money'|'number'|'date'|'status' };
type Metric = { label:string; value:string|number; format:'money'|'number'; note?:string };
type Report = { report_type:string; title:string; description:string; start_date:string; end_date:string; generated_at:string; columns:Column[]; rows:Record<string,string|number|null>[]; metrics:Metric[]; row_count:number; amount_column:Column|null; note?:string|null };
type AppliedFilters = { reportType:string; start:string; end:string; classId:string; streamId:string; channel:string; sortBy:string; sortOrder:'asc'|'desc'; minAmount:string; maxAmount:string };

const money = (value:string|number|null|undefined) => `UGX ${Number(value ?? 0).toLocaleString('en-UG', {maximumFractionDigits:0})}`;
const channels = [['cash','Cash'],['bank_transfer','Bank transfer'],['mobile_money','Mobile money'],['schoolpay','SchoolPay'],['card','Card'],['other','Other']];
const isCollectionReport = (type:string):type is CollectionType =>
  type==='collections_daily'||type==='collections_weekly'||type==='collections_monthly';
function displayValue(column:Column, value:string|number|null) {
  if (column.format === 'money') return money(value);
  if (column.format === 'number') return Number(value ?? 0).toLocaleString('en-UG');
  if (column.format === 'date' && value) return new Date(`${String(value)}T00:00:00`).toLocaleDateString('en-UG');
  return value === null || value === '' ? '—' : String(value);
}

export default function ReportsClient() {
  const [school,setSchool] = useState<School|null>(null), [period,setPeriod] = useState<AcademicPeriod|null>(null);
  const [catalog,setCatalog] = useState<Catalog|null>(null), [reportType,setReportType] = useState('collections_daily');
  const [report,setReport] = useState<Report|null>(null), [start,setStart] = useState(''), [end,setEnd] = useState('');
  const [classId,setClassId] = useState(''), [streamId,setStreamId] = useState(''), [channel,setChannel] = useState('');
  const [sortBy,setSortBy] = useState(''), [sortOrder,setSortOrder] = useState<'asc'|'desc'>('desc');
  const [minAmount,setMinAmount] = useState(''), [maxAmount,setMaxAmount] = useState('');
  const [applied,setApplied] = useState<AppliedFilters|null>(null);
  const [loading,setLoading] = useState(true), [exporting,setExporting] = useState(false), [error,setError] = useState('');
  const [pilotStatus,setPilotStatus] = useState<PilotStatus|null>(null);
  const [selectedGroup,setSelectedGroup] = useState<string|null>(null);
  const reportRequest = useRef(0);
  const closeGroup = useCallback(()=>setSelectedGroup(null),[]);

  const reportUrl = useCallback((kind:string, exportCsv=false) => {
    if (!school || !period || !applied) return '';
    const params = new URLSearchParams({school_id:school.id,period_id:period.id,start_date:applied.start,end_date:applied.end,sort_order:applied.sortOrder});
    if (applied.classId) params.set('class_id',applied.classId);
    if (applied.streamId) params.set('stream_id',applied.streamId);
    if (applied.channel) params.set('channel',applied.channel);
    if (applied.sortBy) params.set('sort_by',applied.sortBy);
    if (applied.minAmount) params.set('min_amount',applied.minAmount);
    if (applied.maxAmount) params.set('max_amount',applied.maxAmount);
    return `${API}/api/v1/reports/centre/${kind}${exportCsv ? '/export.csv' : ''}?${params}`;
  },[applied,period,school]);

  const loadReport = useCallback(async (kind:string) => {
    const url = reportUrl(kind); if (!url) return;
    const request = ++reportRequest.current;
    setLoading(true); setError(''); setSelectedGroup(null); setReport(null);
    try {
      const response = await fetch(url,{cache:'no-store'});
      const body = await response.json().catch(() => null) as Report|{detail?:string}|null;
      if (!response.ok) throw new Error((body as {detail?:string}|null)?.detail ?? 'The report could not be generated.');
      if (request===reportRequest.current) setReport(body as Report);
    } catch (reason) { if (request===reportRequest.current) setError(reason instanceof Error ? reason.message : 'The report could not be generated.'); }
    finally { if (request===reportRequest.current) setLoading(false); }
  },[reportUrl]);

  useEffect(() => {
    Promise.all([getPrimarySchool(),getSelectedPeriod(),getPilotStatus()]).then(async ([currentSchool,currentPeriod,currentPilotStatus]) => {
      setPilotStatus(currentPilotStatus);
      setSchool(currentSchool); setPeriod(currentPeriod); setStart(currentPeriod.opening_date); setEnd(currentPeriod.closing_date);
      const response = await fetch(`${API}/api/v1/reports/centre?school_id=${currentSchool.id}`,{cache:'no-store'});
      const body = await response.json().catch(() => null) as Catalog|{detail?:string}|null;
      if (!response.ok) throw new Error((body as {detail?:string}|null)?.detail ?? 'Report options could not be loaded.');
      setCatalog(body as Catalog);
      setApplied({reportType:'collections_daily',start:currentPeriod.opening_date,end:currentPeriod.closing_date,classId:'',streamId:'',channel:'',sortBy:'',sortOrder:'desc',minAmount:'',maxAmount:''});
    }).catch(reason => { setError(reason instanceof Error ? reason.message : 'The report centre is unavailable.'); setLoading(false); });
  },[]);
  useEffect(() => { if (school && period && catalog && applied) void loadReport(applied.reportType); },[applied,catalog,loadReport,period,school]);
  const selectedClass = useMemo(() => catalog?.classes.find(item => item.id === classId) ?? null,[catalog,classId]);
  const sortChoices = report?.report_type===reportType ? report.columns : [];
  const filtersDirty = Boolean(applied && (
    reportType!==applied.reportType || start!==applied.start || end!==applied.end ||
    classId!==applied.classId || streamId!==applied.streamId || channel!==applied.channel ||
    sortBy!==applied.sortBy || sortOrder!==applied.sortOrder ||
    minAmount!==applied.minAmount || maxAmount!==applied.maxAmount
  ));
  function generate(event:FormEvent) {
    event.preventDefault();
    if (minAmount!=='' && maxAmount!=='' && Number(minAmount)>Number(maxAmount)) {
      setError('Minimum amount must not exceed maximum amount.');
      return;
    }
    setError('');
    setApplied({reportType,start,end,classId,streamId,channel,sortBy,sortOrder,minAmount,maxAmount});
  }
  async function exportCsv() {
    const url=reportUrl(report?.report_type??'',true); if (!url || !report) return; setExporting(true); setError('');
    try {
      const response=await fetch(url,{cache:'no-store'}); if (!response.ok) { const body=await response.json().catch(()=>null) as {detail?:string}|null; throw new Error(body?.detail ?? 'The CSV export could not be prepared.'); }
      const blobUrl=URL.createObjectURL(await response.blob()), link=document.createElement('a'); link.href=blobUrl; link.download=`harambeeone-${report.report_type}-${report.start_date}-${report.end_date}.csv`; link.click(); URL.revokeObjectURL(blobUrl);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'The CSV export could not be prepared.'); }
    finally { setExporting(false); }
  }

  const exportBlocked = pilotBlocks(pilotStatus,'bulk_export');
  return <div className="report-centre"><PageHeader eyebrow="Finance · Management reporting" title="Bursar report centre" description="Operational and control reports calculated from the same learner ledger, payment, reconciliation and cash-up records." actions={<div className="page-actions no-print"><button className="btn" disabled={!report||filtersDirty||exporting||exportBlocked} title={exportBlocked?'CSV export is disabled during the restricted pilot.':filtersDirty?'Generate the report with your new filters first.':undefined} onClick={()=>void exportCsv()}><Download size={16}/>{exporting?'Preparing…':'Download CSV'}</button><button className="btn primary" disabled={!report||filtersDirty} title={filtersDirty?'Generate the report with your new filters first.':undefined} onClick={()=>window.print()}><Printer size={16}/>Print report</button></div>}/>
    {exportBlocked&&<div className="pilot-restriction" role="note"><strong>Bulk export is disabled for this pilot.</strong>You can review reports on screen and print a controlled copy, but downloadable CSV files remain unavailable.</div>}
    {error&&<div className="form-error page-error" role="alert">{error}</div>}
    <form className="panel report-control no-print" onSubmit={generate}><div className="report-picker">
      <label><span>Report</span><select className="select-control" value={reportType} onChange={event=>{setReportType(event.target.value);setSortBy('');setSortOrder('desc');setMinAmount('');setMaxAmount('');}}>{catalog?.reports.map(item=><option value={item.key} key={item.key}>{item.title}</option>)}</select></label>
      <label><span>From</span><input className="select-control" type="date" value={start} max={end} onChange={event=>setStart(event.target.value)} required/></label>
      <label><span>To</span><input className="select-control" type="date" value={end} min={start} onChange={event=>setEnd(event.target.value)} required/></label>
      <label><span>Class</span><select className="select-control" value={classId} onChange={event=>{setClassId(event.target.value);setStreamId('');}}><option value="">All classes</option>{catalog?.classes.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
      <label><span>Stream</span><select className="select-control" value={streamId} disabled={!selectedClass} onChange={event=>setStreamId(event.target.value)}><option value="">All streams</option>{selectedClass?.streams.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
      <label><span>Channel</span><select className="select-control" value={channel} onChange={event=>setChannel(event.target.value)}><option value="">All channels</option>{channels.map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label>
      <label><span>Sort by</span><select className="select-control" value={sortBy} onChange={event=>setSortBy(event.target.value)}><option value="">Default order</option>{sortChoices.map(item=><option value={item.key} key={item.key}>{item.label}</option>)}</select></label>
      <label><span>Order</span><select className="select-control" value={sortOrder} onChange={event=>setSortOrder(event.target.value as 'asc'|'desc')}><option value="desc">High to low / newest</option><option value="asc">Low to high / oldest</option></select></label>
      <label><span>Minimum amount (UGX)</span><input className="select-control" type="number" step="0.01" value={minAmount} onChange={event=>setMinAmount(event.target.value)} placeholder="No minimum"/></label>
      <label><span>Maximum amount (UGX)</span><input className="select-control" type="number" step="0.01" value={maxAmount} onChange={event=>setMaxAmount(event.target.value)} placeholder="No maximum"/></label>
      <button className="btn primary" type="submit" disabled={loading}><RefreshCw size={15}/>{loading?'Generating…':'Generate'}</button>
    </div>{filtersDirty&&<p className="report-pending-hint" role="status">Filters changed. Select Generate to update the report before printing or exporting.</p>}</form>
    {report&&<><header className="report-print-heading"><small>{school?.name} · {period?.academic_year_name} · {period?.name}</small><h2>{report.title}</h2><p>{report.description}</p><time>{new Date(report.generated_at).toLocaleString('en-UG')}</time></header>
      <section className="metric-grid report-metrics">{report.metrics.slice(0,4).map((metric,index)=><MetricCard key={metric.label} icon={FileSpreadsheet} label={metric.label} value={metric.format==='money'?money(metric.value):Number(metric.value).toLocaleString('en-UG')} note={metric.note||`${report.start_date} to ${report.end_date}`} tone={index===0?'green':index===2?'amber':index===3?'blue':undefined}/>)}</section>
      {report.note&&<div className="notice report-note">{report.note}</div>}
      <p className="report-amount-hint no-print">Dated reports open newest first. Amount limits use each row&apos;s <strong>{report.amount_column?.label??'amount'}</strong>; summary cards retain the full date, class and channel scope. The table and CSV reflect the limits.</p>
      <section className="panel report-register">
        <SectionHeader title={report.title} subtitle={`${report.row_count.toLocaleString('en-UG')} rows · ${report.start_date} to ${report.end_date}`}/>
        {isCollectionReport(report.report_type)&&<p className="report-drilldown-hint no-print">Select any {report.report_type==='collections_daily'?'day':report.report_type==='collections_weekly'?'week':'month'} to inspect its transactions, payer and learner names, references, and corrections.</p>}
        <div className="table-wrap"><table className={`data-table report-table${isCollectionReport(report.report_type)?' daily-report-table':''}`}>
          <thead><tr>{report.columns.map(column=><th key={column.key}>{column.label}</th>)}</tr></thead>
          <tbody>{report.rows.map((row,index)=><tr key={`${report.report_type}-${index}`} className={isCollectionReport(report.report_type)?`report-day-row ${selectedGroup===row.group?'report-day-selected':''}`:''} onClick={isCollectionReport(report.report_type) ? event=>{event.currentTarget.querySelector<HTMLButtonElement>('.report-day-trigger')?.focus();setSelectedGroup(String(row.group));} : undefined}>
            {report.columns.map(column=><td className={column.format==='money'?'amount':''} key={column.key}>
              {isCollectionReport(report.report_type)&&column.key==='group'
                ? <><button type="button" className="report-day-trigger no-print" aria-haspopup="dialog" aria-controls="report-day-dialog" aria-label={`Open transactions for ${row.group}`} onClick={event=>{event.stopPropagation();setSelectedGroup(String(row.group));}}>{displayValue(column,row[column.key])}<span>View details</span><ArrowUpRight size={15}/></button><span className="report-print-day">{displayValue(column,row[column.key])}</span></>
                : column.format==='status'
                  ? <Status tone={String(row[column.key]).toLowerCase().includes('reconciled')||String(row[column.key]).toLowerCase().includes('signed')?'success':'warning'}>{displayValue(column,row[column.key])}</Status>
                  : displayValue(column,row[column.key])}
            </td>)}
          </tr>)}{!loading&&!report.rows.length&&<tr><td colSpan={report.columns.length}><div className="empty-register"><FileSpreadsheet/><strong>No records for this report</strong><span>Change the filters or period, then generate the report again.</span></div></td></tr>}</tbody>
        </table></div>
      </section>
      {isCollectionReport(report.report_type)&&selectedGroup&&<CollectionGroupDetails key={`${report.report_type}-${selectedGroup}`} baseUrl={reportUrl(report.report_type)} reportType={report.report_type} groupStart={selectedGroup} onClose={closeGroup}/>}
    </>}
    {loading&&!report&&<div className="panel report-loading"><RefreshCw size={20}/><strong>Preparing the report</strong><span>Calculating authoritative totals…</span></div>}
  </div>;
}
