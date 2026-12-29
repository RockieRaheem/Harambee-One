'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, Banknote, Landmark, ListChecks, LoaderCircle, ReceiptText } from 'lucide-react';
import { MetricCard, PageHeader, SectionHeader } from '@/components/ui';
import { DashboardOverview, getDashboardBootstrap } from '@/lib/dashboard';
import { clientFetch as fetch } from '@/lib/api/client';

const API='/api/backend';
const money=(value:string)=>`UGX ${Number(value).toLocaleString('en-UG',{maximumFractionDigits:0})}`;
const dateTime=(value:string)=>new Intl.DateTimeFormat('en-UG',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(value));

export default function DashboardClient(){
  const [data,setData]=useState<DashboardOverview|null>(null);
  const [sectionName,setSectionName]=useState('School section');
  const [canCollect,setCanCollect]=useState(false);
  const [error,setError]=useState('');
  const load=useCallback(async()=>{setError('');try{
    const bootstrap=await getDashboardBootstrap();
    setSectionName(bootstrap.school.unit_name??bootstrap.school.name);
    setCanCollect(['owner','bursar','cashier'].includes(bootstrap.school.role??''));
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
    <PageHeader eyebrow={`${sectionName} · ${data.period.label}`} title="Bursar overview" description="Your term position and the next finance tasks, based on posted school records."/>
    <section className="metric-grid">
      <MetricCard icon={ReceiptText} label="Net assessed this term" value={money(m.billed)} note={`${m.activeLearners.toLocaleString()} currently enrolled learners`}/>
      <MetricCard icon={Landmark} label="Net collected this term" value={money(m.collected)} note="Posted receipts less refunds and reversals" tone="green"/>
      <MetricCard icon={Banknote} label="Open learner balances" value={money(m.outstanding)} note={`${m.accountsInArrears} owing accounts, including former learners`} tone="amber"/>
      <MetricCard icon={ListChecks} label="Reconciliation items" value={`${m.unreconciledCount} items`} note={`${m.suggestedMatches} suggested matches need review`} tone="red"/>
    </section>
    <section className="dashboard-work-panel" aria-labelledby="dashboard-work-title">
      <div className="dashboard-work-heading"><div><span>Daily work</span><h2 id="dashboard-work-title">What would you like to do?</h2></div><p>Start with the record you need; the finance controls stay in the right workspace.</p></div>
      <div className={`dashboard-work-grid${canCollect?'':' read-only'}`}>
        {canCollect&&<Link href="/payments" className="dashboard-work-link"><ReceiptText size={20}/><span><strong>Record a payment</strong><small>Check obligations, allocate, then issue a receipt.</small></span><ArrowRight size={17}/></Link>}
        <Link href="/reconciliation" className="dashboard-work-link"><ListChecks size={20}/><span><strong>Review collections</strong><small>{m.unreconciledCount ? `${m.unreconciledCount} source item${m.unreconciledCount===1?'':'s'} awaiting review` : 'Import and match bank or provider records.'}</small></span><ArrowRight size={17}/></Link>
        <Link href="/arrears" className="dashboard-work-link"><Banknote size={20}/><span><strong>Review overdue balances</strong><small>{m.accountsInArrears ? `${m.accountsInArrears} owing account${m.accountsInArrears===1?'':'s'} to review` : 'No accounts currently owing.'}</small></span><ArrowRight size={17}/></Link>
      </div>
      <p className="dashboard-work-note">A posted receipt is not a reconciled deposit. Confirm source matches in Reconciliation.</p>
    </section>
    <section className="panel dashboard-activity"><SectionHeader title="Recent account activity" subtitle="Latest posted receipts and corrections in this term" action={<Link className="text-button" href="/payments">Open receipt register <ArrowRight size={14}/></Link>}/><div className="table-wrap"><table className="data-table"><thead><tr><th>Date & time</th><th>Learner / entity</th><th>Description</th><th>Amount</th></tr></thead><tbody>{data.activity.map(row=><tr key={row.id}><td>{dateTime(row.occurredAt)}</td><td className="entity"><strong>{row.learner}</strong><small>{row.learnerRef}</small></td><td>{row.description}</td><td className="amount">{money(row.amount)}</td></tr>)}{data.activity.length===0&&<tr><td colSpan={4}><div className="empty-register"><ReceiptText/><strong>No posted activity this term</strong><span>Receipts and corrections appear here after they are posted.</span></div></td></tr>}</tbody></table></div></section>
  </>;
}
function StateView({title,detail,loading,action}:{title:string;detail:string;loading?:boolean;action?:()=>void}){return <div className="page-state">{loading?<LoaderCircle className="spin"/>:<AlertCircle/>}<h1>{title}</h1><p>{detail}</p>{action&&<button className="btn primary" onClick={action}>Try again</button>}</div>;}
