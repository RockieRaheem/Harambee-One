'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Banknote, FileUp, Landmark, ListChecks, LoaderCircle, ReceiptText } from 'lucide-react';
import { MetricCard, PageHeader, SectionHeader, Status } from '@/components/ui';
import { DashboardOverview, getDashboardBootstrap } from '@/lib/dashboard';
import { clientFetch as fetch } from '@/lib/api/client';

const API='/api/backend';
const money=(value:string)=>`UGX ${Number(value).toLocaleString('en-UG',{maximumFractionDigits:0})}`;
const dateTime=(value:string)=>new Intl.DateTimeFormat('en-UG',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(value));
const dayLabel=(value:string)=>new Intl.DateTimeFormat('en-UG',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(`${value}T00:00:00Z`));

export default function DashboardClient(){
  const [data,setData]=useState<DashboardOverview|null>(null);
  const [sectionName,setSectionName]=useState('School section');
  const [error,setError]=useState('');
  const load=useCallback(async()=>{setError('');try{
    const bootstrap=await getDashboardBootstrap();
    setSectionName(bootstrap.school.unit_name??bootstrap.school.name);
    const stored=localStorage.getItem(`harambee-period:${bootstrap.school.id}`);
    if(stored&&stored!==bootstrap.overview.period.id&&bootstrap.periods.some(period=>period.id===stored)){
      const response=await fetch(`${API}/api/v1/dashboard?school_id=${bootstrap.school.id}&period_id=${stored}`,{cache:'no-store'});
      if(!response.ok)throw new Error(`Dashboard service returned ${response.status}`);
      setData(await response.json() as DashboardOverview);
    }else setData(bootstrap.overview);
  }catch(reason){setError(reason instanceof Error?reason.message:'Dashboard service is unavailable');}},[]);
  useEffect(()=>{void load();},[load]);
  if(error)return <StateView title="Dashboard unavailable" detail={error} action={load}/>;
  if(!data)return <StateView loading title="Preparing financial overview" detail="Loading authorised school records…"/>;
  const m=data.metrics;
  return <>
    {data.mode==='DEMO'&&<div className="demo-banner"><AlertCircle size={15}/><strong>Demonstration data</strong><span>Not connected to a live school ledger.</span></div>}
    <PageHeader eyebrow={`${sectionName} · Financial operations · ${data.period.label}`} title="Bursar overview" description="Live term balances and posted collections. Review exceptions before changing any learner account." actions={<><Link className="btn" href="/reconciliation"><FileUp size={16}/>Reconcile statement</Link><Link className="btn success" href="/payments"><ReceiptText size={16}/>Record payment</Link></>}/>
    <section className="metric-grid">
      <MetricCard icon={ReceiptText} label="Net assessed this term" value={money(m.billed)} note={`${m.activeLearners.toLocaleString()} currently enrolled learners`}/>
      <MetricCard icon={Landmark} label="Net collected this term" value={money(m.collected)} note="Posted receipts less refunds and reversals" tone="green"/>
      <MetricCard icon={Banknote} label="Open learner balances" value={money(m.outstanding)} note={`${m.accountsInArrears} owing accounts, including former learners`} tone="amber"/>
      <MetricCard icon={ListChecks} label="Reconciliation items" value={`${m.unreconciledCount} items`} note={`${m.suggestedMatches} suggested matches need review`} tone="red"/>
    </section>
    <div className="content-grid"><div className="stack">
      <section className="panel"><SectionHeader title="Last 7 days of collections" subtitle="Net posted receipts by UTC date; refunds and reversals reduce the day total" action={<Link className="text-button" href="/reports">View reports</Link>}/><div className="table-wrap"><table className="data-table"><thead><tr><th>Date</th><th>Net posted</th></tr></thead><tbody>{data.dailyCollections.map(day=><tr key={day.date}><td>{dayLabel(day.date)}</td><td className="amount">{money(day.amount)}</td></tr>)}</tbody></table></div></section>
      <section className="panel"><SectionHeader title="Recent financial activity" subtitle="Latest posted receipts and corrections in this term" action={<Link className="text-button" href="/payments">View receipt register</Link>}/><div className="table-wrap"><table className="data-table"><thead><tr><th>Date & time</th><th>Learner / entity</th><th>Description</th><th>Amount</th><th>Status</th></tr></thead><tbody>{data.activity.map(row=><tr key={row.id}><td>{dateTime(row.occurredAt)}</td><td className="entity"><strong>{row.learner}</strong><small>{row.learnerRef}</small></td><td>{row.description}</td><td className="amount">{money(row.amount)}</td><td><Status tone="success">Posted</Status></td></tr>)}{data.activity.length===0&&<tr><td colSpan={5}>No payments or corrections posted in this term yet.</td></tr>}</tbody></table></div></section>
    </div><aside className="stack"><div className="notice"><strong>Financial control</strong><br/>A posted receipt is not proof of bank reconciliation. Suggested matches never change learner balances until authorised staff confirm them.</div></aside></div>
  </>;
}
function StateView({title,detail,loading,action}:{title:string;detail:string;loading?:boolean;action?:()=>void}){return <div className="page-state">{loading?<LoaderCircle className="spin"/>:<AlertCircle/>}<h1>{title}</h1><p>{detail}</p>{action&&<button className="btn primary" onClick={action}>Try again</button>}</div>;}
