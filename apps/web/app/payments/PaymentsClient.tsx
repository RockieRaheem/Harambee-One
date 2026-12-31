'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Banknote, CheckCircle2, CircleDollarSign, LoaderCircle, Plus, ReceiptText, Search, Settings2, ShieldAlert, Undo2, WalletCards, X } from 'lucide-react';
import { FilterSearch, MetricCard, PageHeader, RegisterFilters, SectionHeader, Status } from '@/components/ui';
import { getPrimarySchool, type School } from '@/lib/school';
import { AcademicPeriod, getSelectedPeriod } from '@/lib/period';
import { clientFetch as fetch } from '@/lib/api/client';

const API='/api/backend';
const money=(value:string|number)=>`UGX ${Number(value).toLocaleString('en-UG')}`;
type Learner={id:string;admission_no:string;full_name:string;class_name:string;stream_name:string|null;account_balance:string;status:string;placement_is_historical:boolean};
type Allocation={id:string;allocation_type:string;amount:string;purpose:string;requirement_assignment_id:string|null};
type Payment={id:string;receipt_no:string;external_reference:string;student_name:string;admission_no:string;channel:string;amount:string;currency:string;status:string;transaction_type:string;original_payment_id:string|null;correction_reason:string|null;purpose:string;allocations:Allocation[];commitment_hash:string;received_at:string};
type Requirement={id:string;label:string;expected:string;paid:string;outstanding:string};
type PendingFeePlan={id:string;name:string;amount:string};
type Obligations={student_id:string;fees:{label:string;billed:string;paid:string;outstanding:string};requirements:Requirement[];pending_fee_plans:PendingFeePlan[];account_balance:string;account_credit:string;unallocated_credit:string;balance_carry_required:boolean};
type Channel={id:string;code:string;label:string;channel_type:string;requires_reference:boolean;is_active:boolean};

type RegisterPage={items:Payment[];total:number;page:number;page_size:number;summary:{receipts:number;corrections:number;net_collected:string}};
type ReceiptFilters={startDate:string;endDate:string;minAmount:string;maxAmount:string;sortBy:'received_at'|'amount';sortOrder:'asc'|'desc'};
const EMPTY_RECEIPT_FILTERS:ReceiptFilters={startDate:'',endDate:'',minAmount:'',maxAmount:'',sortBy:'received_at',sortOrder:'desc'};

export default function PaymentsClient(){
  const router=useRouter();
  const [school,setSchool]=useState<School|null>(null),[period,setPeriod]=useState<AcademicPeriod|null>(null);
  const [register,setRegister]=useState<RegisterPage|null>(null),[channels,setChannels]=useState<Channel[]>([]);
  const [loading,setLoading]=useState(true),[registerLoading,setRegisterLoading]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [query,setQuery]=useState(''),[search,setSearch]=useState(''),[channelFilter,setChannelFilter]=useState('all'),[typeFilter,setTypeFilter]=useState('all'),[page,setPage]=useState(1);
  const [receiptFilters,setReceiptFilters]=useState<ReceiptFilters>(EMPTY_RECEIPT_FILTERS),[appliedReceiptFilters,setAppliedReceiptFilters]=useState<ReceiptFilters>(EMPTY_RECEIPT_FILTERS),[receiptFilterError,setReceiptFilterError]=useState('');
  const [deskOpen,setDeskOpen]=useState(false),[channelOpen,setChannelOpen]=useState(false),[correction,setCorrection]=useState<Payment|null>(null);
  const registerRequest=useRef(0);
  const loadChannels=useCallback(async(id:string)=>{
    const response=await fetch(`${API}/api/v1/payment-channels?school_id=${id}`);
    const body=await safeBody(response);
    if(!response.ok)throw new Error(apiError(body,'Payment channels could not be loaded.'));
    setChannels(body as Channel[]);
  },[]);
  const loadRegister=useCallback(async(id:string,periodId:string,term:string,channelCode:string,kind:string,pageNumber:number)=>{
    const request=++registerRequest.current;setRegisterLoading(true);setError('');
    const params=new URLSearchParams({school_id:id,period_id:periodId,page:String(pageNumber),page_size:'25',sort_by:appliedReceiptFilters.sortBy,sort_order:appliedReceiptFilters.sortOrder});
    if(term)params.set('q',term);
    if(channelCode!=='all')params.set('channel',channelCode);
    if(kind!=='all')params.set('transaction_type',kind);
    if(appliedReceiptFilters.startDate)params.set('start_date',appliedReceiptFilters.startDate);
    if(appliedReceiptFilters.endDate)params.set('end_date',appliedReceiptFilters.endDate);
    if(appliedReceiptFilters.minAmount)params.set('min_amount',appliedReceiptFilters.minAmount);
    if(appliedReceiptFilters.maxAmount)params.set('max_amount',appliedReceiptFilters.maxAmount);
    try{
      const response=await fetch(`${API}/api/v1/payments/register?${params.toString()}`,{cache:'no-store'});
      const body=await safeBody(response);
      if(!response.ok)throw new Error(apiError(body,'Receipt register could not be loaded.'));
      if(request===registerRequest.current)setRegister(body as RegisterPage);
    }catch(reason){if(request===registerRequest.current)setError(reason instanceof Error?reason.message:'Receipt register could not be loaded.');}
    finally{if(request===registerRequest.current)setRegisterLoading(false);}
  },[appliedReceiptFilters]);
  useEffect(()=>{let mounted=true;Promise.all([getPrimarySchool(),getSelectedPeriod()]).then(async([item,selected])=>{
    if(!mounted)return;setSchool(item);setPeriod(selected);await loadChannels(item.id);
  }).catch(reason=>{if(mounted)setError(reason instanceof Error?reason.message:'Payment desk could not be loaded.');}).finally(()=>{if(mounted)setLoading(false);});return()=>{mounted=false;};},[loadChannels]);
  useEffect(()=>{const timer=setTimeout(()=>{setSearch(query.trim());setPage(1);},300);return()=>clearTimeout(timer);},[query]);
  useEffect(()=>{const timer=setTimeout(()=>{
    if(receiptFilters.startDate&&receiptFilters.endDate&&receiptFilters.endDate<receiptFilters.startDate){setReceiptFilterError('End date must be on or after start date.');return;}
    if(receiptFilters.minAmount!==''&&receiptFilters.maxAmount!==''&&Number(receiptFilters.minAmount)>Number(receiptFilters.maxAmount)){setReceiptFilterError('Minimum amount must not exceed maximum amount.');return;}
    setReceiptFilterError('');setAppliedReceiptFilters(receiptFilters);setPage(1);
  },300);return()=>clearTimeout(timer);},[receiptFilters]);
  useEffect(()=>{if(school&&period)void loadRegister(school.id,period.id,search,channelFilter,typeFilter,page);},[school,period,search,channelFilter,typeFilter,page,loadRegister]);
  async function refreshed(message:string){setNotice(message);if(school&&period)await loadRegister(school.id,period.id,search,channelFilter,typeFilter,page);}
  const totalPages=Math.max(1,Math.ceil((register?.total??0)/25));
  if(loading||(!register&&registerLoading))return <div className="page-state"><LoaderCircle className="spin"/><h1>Opening payment desk</h1><p>Loading authorised school context, channels and full-term receipt totals…</p></div>;
  if(!register&&error)return <div className="page-state"><Banknote/><h1>Payment register unavailable</h1><p>{error}</p><button className="btn primary" onClick={()=>{if(school&&period)void loadRegister(school.id,period.id,search,channelFilter,typeFilter,page);else window.location.reload();}}>Try again</button></div>;
  return <><PageHeader eyebrow="Finance · Controlled collections" title="Payment desk" description="Review learner obligations, post one source transaction, and issue a sequential official receipt." actions={<><button className="btn" disabled={!school} onClick={()=>setChannelOpen(true)}><Settings2 size={16}/>Channels</button><button className="btn primary" disabled={!school||!period||!channels.some(item=>item.is_active)} onClick={()=>setDeskOpen(true)}><Banknote size={16}/>Record payment</button></>}/>
    {channels.length>0&&!channels.some(item=>item.is_active)&&<div className="form-error page-error" role="status">All payment channels are inactive. Open Channels to reactivate a method before recording a payment.</div>}
    {error&&<div className="form-error page-error" role="alert">{error}<button onClick={()=>{if(school&&period)void loadRegister(school.id,period.id,search,channelFilter,typeFilter,page);else setError('');}}>Try again</button></div>}
    {notice&&<div className="success-banner" role="status"><CheckCircle2 size={16}/>{notice}<button onClick={()=>setNotice('')} aria-label="Dismiss"><X size={15}/></button></div>}
    <section className="metric-grid">
      <MetricCard icon={ReceiptText} label="Official receipts" value={String(register?.summary.receipts??0)} note="All receipts in this term" tone="blue"/>
      <MetricCard icon={CircleDollarSign} label="Net collections" value={money(register?.summary.net_collected??'0')} note="All term receipts less corrections" tone="green"/>
      <MetricCard icon={WalletCards} label="Active channels" value={String(channels.filter(item=>item.is_active).length)} note="School-controlled methods" tone="amber"/>
      <MetricCard icon={Undo2} label="Corrections" value={String(register?.summary.corrections??0)} note="All term refunds and reversals"/>
    </section>
    <section className="panel"><SectionHeader title="Receipt register" subtitle="Search every receipt in this term, including corrections and older transactions"/>
      <RegisterFilters shown={registerLoading?0:register?.items.length??0} total={register?.total??0} active={Boolean(query||channelFilter!=='all'||typeFilter!=='all'||receiptFilters.startDate||receiptFilters.endDate||receiptFilters.minAmount||receiptFilters.maxAmount||receiptFilters.sortBy!=='received_at'||receiptFilters.sortOrder!=='desc')} onReset={()=>{setQuery('');setSearch('');setChannelFilter('all');setTypeFilter('all');setReceiptFilters(EMPTY_RECEIPT_FILTERS);setAppliedReceiptFilters(EMPTY_RECEIPT_FILTERS);setReceiptFilterError('');setPage(1);}}>
        <FilterSearch value={query} onChange={value=>setQuery(value.slice(0,100))} placeholder="Search receipt, learner or reference"/>
        <select className="select-control" aria-label="Payment channel" value={channelFilter} onChange={event=>{setChannelFilter(event.target.value);setPage(1);}}><option value="all">All channels</option>{channels.map(item=><option value={item.code} key={item.id}>{item.label}</option>)}</select>
        <select className="select-control" aria-label="Transaction type" value={typeFilter} onChange={event=>{setTypeFilter(event.target.value);setPage(1);}}><option value="all">Receipts and corrections</option><option value="receipt">Receipts only</option><option value="refund">Refunds</option><option value="reversal">Reversals</option></select>
        <label className="register-date-filter">From (Uganda)<input className="select-control" type="date" value={receiptFilters.startDate} onChange={event=>setReceiptFilters(current=>({...current,startDate:event.target.value}))}/></label>
        <label className="register-date-filter">To (Uganda)<input className="select-control" type="date" value={receiptFilters.endDate} onChange={event=>setReceiptFilters(current=>({...current,endDate:event.target.value}))}/></label>
        <label className="register-amount-filter">Min UGX<input className="select-control" type="number" step="0.01" value={receiptFilters.minAmount} onChange={event=>setReceiptFilters(current=>({...current,minAmount:event.target.value}))}/></label>
        <label className="register-amount-filter">Max UGX<input className="select-control" type="number" step="0.01" value={receiptFilters.maxAmount} onChange={event=>setReceiptFilters(current=>({...current,maxAmount:event.target.value}))}/></label>
        <select className="select-control" aria-label="Sort receipts by" value={receiptFilters.sortBy} onChange={event=>setReceiptFilters(current=>({...current,sortBy:event.target.value as ReceiptFilters['sortBy']}))}><option value="received_at">Payment time</option><option value="amount">Amount</option></select>
        <select className="select-control" aria-label="Receipt sort order" value={receiptFilters.sortOrder} onChange={event=>setReceiptFilters(current=>({...current,sortOrder:event.target.value as ReceiptFilters['sortOrder']}))}><option value="desc">Newest / highest first</option><option value="asc">Oldest / lowest first</option></select>
      </RegisterFilters>
      {receiptFilterError&&<p className="form-error" role="alert">{receiptFilterError}</p>}
      <p className="receipt-filter-note">Filters narrow the receipt register below. The summary cards above always show full-term totals.</p>
      <div className="table-wrap"><table className="data-table payment-register"><thead><tr><th>Receipt</th><th>Learner</th><th>Allocation</th><th>Channel</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        {registerLoading?<tr><td colSpan={7}>Loading receipts…</td></tr>:register?.items.map(item=><tr key={item.id}><td className="entity"><Link className="text-button" href={`/payments/${item.id}/receipt`}><strong>{item.receipt_no}</strong></Link><small>{new Date(item.received_at).toLocaleString('en-UG',{timeZone:'Africa/Kampala',dateStyle:'medium',timeStyle:'short'})} EAT</small><small>{item.external_reference}</small></td><td className="entity"><strong>{item.student_name}</strong><small>{item.admission_no}</small></td><td className="entity"><strong>{item.purpose}</strong><small>{item.allocations.map(allocation=>allocation.purpose).join(' · ')}</small></td><td>{item.channel.replaceAll('_',' ')}</td><td className={`amount ${Number(item.amount)<0?'negative':''}`}>{money(item.amount)}</td><td><Status tone={item.transaction_type==='receipt'?'success':'warning'}>{item.status==='reconciled'?'Posted':item.status.replaceAll('_',' ')}</Status></td><td><div className="row-actions"><Link className="text-button" href={`/payments/${item.id}/receipt`}>Receipt</Link>{item.transaction_type==='receipt'&&!['reversed','refunded'].includes(item.status)&&<button className="text-button danger" onClick={()=>setCorrection(item)}>Correct</button>}</div></td></tr>)}
        {!registerLoading&&register?.items.length===0&&<tr><td colSpan={7}><div className="empty-register"><WalletCards/><strong>{register.total?'No receipts on this page':'No matching receipts'}</strong><span>{register.total?'Return to an earlier page.':'Change the filters or record a new payment.'}</span></div></td></tr>}
      </tbody></table></div>
      <div className="register-pagination" aria-label="Receipt pages"><span>Page {page} of {totalPages} · {register?.total??0} matching records</span><button type="button" className="btn" disabled={registerLoading||page<=1} onClick={()=>setPage(current=>current-1)}>Previous</button><button type="button" className="btn" disabled={registerLoading||page>=totalPages} onClick={()=>setPage(current=>current+1)}>Next</button></div>
    </section>
    {deskOpen&&school&&period&&<PaymentDesk school={school} period={period} channels={channels.filter(item=>item.is_active)} onClose={()=>setDeskOpen(false)} onSaved={item=>{setDeskOpen(false);void refreshed(`Payment posted. Official receipt ${item.receipt_no} is ready.`);router.push(`/payments/${item.id}/receipt`);}}/>}
    {channelOpen&&school&&<ChannelManager school={school} channels={channels} onClose={()=>setChannelOpen(false)} onChanged={()=>loadChannels(school.id)}/>}
    {correction&&<CorrectionModal payment={correction} onClose={()=>setCorrection(null)} onSaved={item=>{setCorrection(null);void refreshed(`${item.transaction_type==='refund'?'Refund':'Reversal'} posted as ${item.receipt_no}.`);router.push(`/payments/${item.id}/receipt`);}}/>}
  </>;
}

function PaymentDesk({school,period,channels,onClose,onSaved}:{school:School;period:AcademicPeriod;channels:Channel[];onClose:()=>void;onSaved:(payment:Payment)=>void}){
  const [search,setSearch]=useState(''),[learners,setLearners]=useState<Learner[]>([]),[selected,setSelected]=useState<Learner|null>(null),[obligations,setObligations]=useState<Obligations|null>(null);
  const [amount,setAmount]=useState(''),[allocations,setAllocations]=useState<Record<string,string>>({}),[channel,setChannel]=useState(channels[0]?.code??'cash');
  const [searching,setSearching]=useState(true),[obligationLoading,setObligationLoading]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState(''),[cashReference]=useState(()=>`CASH-WEB-${crypto.randomUUID().replaceAll('-','').toUpperCase()}`);
  const obligationRequest=useRef(0);
  const searchLearners=useCallback(async(term:string)=>{setSearching(true);try{const response=await fetch(`${API}/api/v1/payment-desk/learners?school_id=${school.id}&period_id=${period.id}&q=${encodeURIComponent(term)}`);const body=await safeBody(response);if(!response.ok)throw new Error(apiError(body,'Learners could not be searched.'));setLearners(body as Learner[]);}catch(reason){setError(reason instanceof Error?reason.message:'Learners could not be searched.');}finally{setSearching(false);}},[period.id,school.id]);
  useEffect(()=>{const handle=setTimeout(()=>void searchLearners(search),200);return()=>clearTimeout(handle);},[search,searchLearners]);
  async function choose(item:Learner){const request=++obligationRequest.current;setSelected(item);setError('');setObligations(null);setObligationLoading(true);setAmount('');setAllocations({});try{const response=await fetch(`${API}/api/v1/payment-desk/learners/${item.id}/obligations?school_id=${school.id}&period_id=${period.id}`);const body=await safeBody(response);if(request!==obligationRequest.current)return;if(!response.ok)throw new Error(apiError(body,'Open obligations could not be loaded.'));setObligations(body as Obligations);}catch(reason){if(request===obligationRequest.current)setError(reason instanceof Error?reason.message:'Open obligations could not be loaded.');}finally{if(request===obligationRequest.current)setObligationLoading(false);}}
  const allocated=Object.values(allocations).reduce((sum,value)=>sum+(Number(value)||0),0),unallocated=Math.max((Number(amount)||0)-allocated,0),overAllocated=allocated>(Number(amount)||0);
  function automatic(){if(!obligations)return;let remaining=Number(amount)||0;const next:Record<string,string>={};const fee=Math.min(remaining,Number(obligations.fees.outstanding));if(fee){next.fees=String(fee);remaining-=fee;}for(const item of obligations.requirements){const value=Math.min(remaining,Number(item.outstanding));if(value){next[item.id]=String(value);remaining-=value;}if(!remaining)break;}setAllocations(next);}
  async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();if(!selected||!obligations)return;setSaving(true);setError('');const form=new FormData(event.currentTarget),split=[];const fee=Number(allocations.fees)||0;if(fee)split.push({allocation_type:'fees',amount:fee});for(const item of obligations.requirements){const value=Number(allocations[item.id])||0;if(value)split.push({allocation_type:'requirement',amount:value,requirement_assignment_id:item.id});}if(unallocated)split.push({allocation_type:'unallocated',amount:unallocated});try{const sourceReference=String(form.get('external_reference')||'').trim()||cashReference;const response=await fetch(`${API}/api/v1/payments`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({school_id:school.id,period_id:period.id,student_id:selected.id,external_reference:sourceReference,payer_name:form.get('payer_name')||null,note:form.get('note')||null,channel,amount:Number(amount),allocations:split})});const body=await safeBody(response);if(!response.ok)throw new Error(apiError(body,'Payment could not be posted.'));onSaved(body as Payment);}catch(reason){setError(reason instanceof Error?reason.message:'Payment could not be posted.');}finally{setSaving(false);}}
  const selectedChannel=channels.find(item=>item.code===channel);
  if(obligations?.balance_carry_required){
    return <div className="modal-backdrop"><section className="modal correction-modal" role="dialog" aria-modal="true" aria-labelledby="carry-required-title"><header><div><span>Balance review required</span><h2 id="carry-required-title">Bring the prior balance into this term</h2><p>{selected?.full_name} has {money(obligations.account_balance)} outstanding across terms, but the earlier balance has not been carried into this term&apos;s payment ledger.</p></div><button type="button" onClick={onClose} aria-label="Close"><X/></button></header><div className="modal-form"><p>Ask the bursar to close and carry the previous term in Academic periods before recording a new receipt. No payment has been posted.</p><footer><button type="button" className="btn" onClick={()=>{setSelected(null);setObligations(null);}}>Choose another learner</button><Link className="btn primary" href="/periods" onClick={onClose}>Review academic periods</Link></footer></div></section></div>;
  }
  return <div className="modal-backdrop"><section className="modal payment-desk-modal" role="dialog" aria-modal="true"><header><div><span>Controlled collection</span><h2>Record learner payment</h2><p>Search, confirm obligations, allocate, then post once.</p></div><button onClick={onClose} aria-label="Close" disabled={saving}><X/></button></header><div className="payment-desk-body"><aside className="learner-finder"><label>Find learner, guardian or phone<div className="search-field"><Search size={16}/><input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Name, admission number, guardian or phone" autoFocus/></div></label><div className="learner-results">{searching?<div className="desk-state"><LoaderCircle className="spin"/>Searching…</div>:learners.map(item=><button type="button" className={selected?.id===item.id?'selected':''} key={item.id} onClick={()=>void choose(item)}><strong>{item.full_name}</strong><span>{item.admission_no} · {item.placement_is_historical?'Last: ':''}{item.class_name}{item.stream_name?` · ${item.stream_name}`:''}{item.status!=='active'?` · ${item.status.replaceAll('_',' ')}`:''}</span><small>{money(item.account_balance)} open balance</small></button>)}{!searching&&!learners.length&&<div className="desk-state">No matching learner account. Search by name, admission or guardian.</div>}</div></aside><form className="payment-allocation-form" onSubmit={submit}>{selected?<>{obligations?<><div className="selected-learner"><div><span>Receiving for</span><h3>{selected.full_name}</h3><p>{selected.admission_no} · {selected.class_name}{selected.status!=='active'?` · ${selected.status.replaceAll('_',' ')}`:''}</p></div><CheckCircle2/></div>{selected.status!=='active'&&<div className="billing-warning"><ShieldAlert size={18}/><div><strong>Former learner account</strong><span>Collect only the open balance, {money(obligations.account_balance)}, and allocate the full amount. This learner is not counted as currently enrolled.</span></div></div>}{obligations.pending_fee_plans.length>0&&<div className="billing-warning payment-draft-warning"><ShieldAlert size={18}/><div><strong>Class fee awaiting learner-account posting</strong><span>{obligations.pending_fee_plans.map(item=>item.name).join(' · ')} totals {money(obligations.pending_fee_plans.reduce((sum,item)=>sum+Number(item.amount),0))} for this learner. It is not collectible debt until the bursar posts the billing preview.</span><Link href="/fees" onClick={onClose}>Review and post learner bills</Link></div></div>}<div className="account-position"><div><span>Open account balance</span><strong>{money(obligations.account_balance)}</strong></div><div><span>Existing account credit</span><strong>{money(obligations.account_credit)}</strong></div><div><span>Unallocated credit</span><strong>{money(obligations.unallocated_credit)}</strong></div></div><div className="source-fields"><label>Amount received (UGX)<input type="number" min="1" step="1" max={selected.status!=='active'?Number(obligations.account_balance):undefined} required value={amount} onChange={event=>setAmount(event.target.value)}/></label><label>Payment channel<select value={channel} onChange={event=>setChannel(event.target.value)} required>{channels.map(item=><option value={item.code} key={item.id}>{item.label}</option>)}</select></label><label>Payer name<input name="payer_name" maxLength={160} placeholder="Name shown on receipt"/></label><label>Source reference<input name="external_reference" required={selectedChannel?.requires_reference} placeholder={selectedChannel?.requires_reference?'Required provider reference':'Generated automatically for cash'}/></label></div><section className="allocation-box"><header><div><strong>Allocate this payment</strong><p>Amounts must not exceed the live obligation.</p></div><button type="button" className="text-button" onClick={automatic} disabled={!Number(amount)}>Apply automatically</button></header><AllocationRow label="School fees" detail={`${money(obligations.fees.outstanding)} outstanding`} value={allocations.fees??''} max={obligations.fees.outstanding} onChange={value=>setAllocations(current=>({...current,fees:value}))}/>{obligations.requirements.map(item=><AllocationRow key={item.id} label={item.label} detail={`${money(item.outstanding)} outstanding`} value={allocations[item.id]??''} max={item.outstanding} onChange={value=>setAllocations(current=>({...current,[item.id]:value}))}/>)}<div className="unallocated-row"><div><strong>Unallocated learner credit</strong><span>Available against future or reassigned obligations</span></div><b>{money(unallocated)}</b></div>{overAllocated&&<div className="form-error">Allocated amounts exceed the payment received.</div>}{selected.status!=='active'&&unallocated>0&&<div className="form-error">Allocate the full amount to this former learner's open balance.</div>}</section><label>Payment note<textarea name="note" maxLength={240} placeholder="Optional collection context"/></label>{error&&<div className="form-error" role="alert">{error}</div>}<footer><button type="button" className="btn" onClick={onClose} disabled={saving}>Cancel</button><button className="btn primary" disabled={saving||!Number(amount)||overAllocated||(selected.status!=='active'&&(Number(amount)>Number(obligations.account_balance)||unallocated>0))}>{saving?<><LoaderCircle className="spin"/>Posting atomically…</>:<><ReceiptText/>Post and issue receipt</>}</button></footer></>:obligationLoading?<div className="desk-state"><LoaderCircle className="spin"/>Loading open obligations…</div>:<div className="desk-empty"><ShieldAlert/><h3>Open obligations could not be loaded</h3><p>{error||'Check the connection and try this learner again.'}</p><button type="button" className="btn" onClick={()=>void choose(selected)}>Try again</button></div>}</>:<div className="desk-empty"><Banknote/><h3>Select a learner first</h3><p>The payment amount is entered only after you see the live fee and requirement balances.</p></div>}</form></div></section></div>;
}

function AllocationRow({label,detail,value,max,onChange}:{label:string;detail:string;value:string;max:string;onChange:(value:string)=>void}){return <label className="allocation-row"><span><strong>{label}</strong><small>{detail}</small></span><input type="number" min="0" max={max} step="1" value={value} onChange={event=>onChange(event.target.value)} placeholder="0"/></label>}

function CorrectionModal({payment,onClose,onSaved}:{payment:Payment;onClose:()=>void;onSaved:(payment:Payment)=>void}){const [action,setAction]=useState<'refund'|'reverse'>('refund'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[idempotencyKey]=useState(()=>crypto.randomUUID().replaceAll('-',''));async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();setBusy(true);setError('');const form=new FormData(event.currentTarget);try{const response=await fetch(`${API}/api/v1/payments/${payment.id}/corrections`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,amount:action==='refund'?Number(form.get('amount')):null,reason:form.get('reason'),idempotency_key:idempotencyKey})});const body=await safeBody(response);if(!response.ok)throw new Error(apiError(body,'Correction could not be posted.'));onSaved(body as Payment);}catch(reason){setError(reason instanceof Error?reason.message:'Correction could not be posted.');}finally{setBusy(false);}}return <div className="modal-backdrop"><section className="modal correction-modal" role="dialog" aria-modal="true"><header><div><span>Controlled correction</span><h2>Correct {payment.receipt_no}</h2><p>The original receipt remains permanently visible.</p></div><button onClick={onClose} aria-label="Close"><X/></button></header><form className="modal-form" onSubmit={submit}><div className="correction-warning"><ShieldAlert/><p><strong>No payment is deleted.</strong>A refund or reversal creates a linked negative transaction and restores the learner balance.</p></div><label>Correction type<select value={action} onChange={event=>setAction(event.target.value as 'refund'|'reverse')}><option value="refund">Partial or full refund</option><option value="reverse">Reverse the complete receipt</option></select></label>{action==='refund'&&<label>Refund amount (maximum {money(payment.amount)})<input name="amount" type="number" min="1" max={payment.amount} step="1" required/></label>}<label>Required reason<textarea name="reason" minLength={5} maxLength={500} required placeholder="Explain the approved correction"/></label>{error&&<div className="form-error" role="alert">{error}</div>}<footer><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn danger" disabled={busy}>{busy?<LoaderCircle className="spin"/>:<Undo2/>}{action==='refund'?'Post refund':'Post full reversal'}</button></footer></form></section></div>}

function ChannelManager({school,channels,onClose,onChanged}:{school:School;channels:Channel[];onClose:()=>void;onChanged:()=>Promise<void>}){
  const [editing,setEditing]=useState<Channel|null>(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');

  async function add(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    setBusy(true);setError('');
    const form=new FormData(event.currentTarget);
    try{
      const response=await fetch(API+'/api/v1/payment-channels',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({
          school_id:school.id,code:form.get('code'),label:String(form.get('label')??'').trim(),
          channel_type:form.get('channel_type'),requires_reference:form.get('requires_reference')==='on',
        }),
      });
      const body=await safeBody(response);
      if(!response.ok)throw new Error(apiError(body,'Channel could not be added.'));
      await onChanged();onClose();
    }catch(reason){setError(reason instanceof Error?reason.message:'Channel could not be added.');}
    finally{setBusy(false);}
  }

  async function update(item:Channel,changes:Partial<Pick<Channel,'label'|'requires_reference'|'is_active'>>,message:string,closeAfter=false){
    setBusy(true);setError('');setNotice('');
    try{
      const response=await fetch(API+'/api/v1/payment-channels/'+item.id,{
        method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(changes),
      });
      const body=await safeBody(response);
      if(!response.ok)throw new Error(apiError(body,'Channel could not be updated.'));
      await onChanged();
      if(closeAfter)onClose();else setNotice(message);
    }catch(reason){setError(reason instanceof Error?reason.message:'Channel could not be updated.');}
    finally{setBusy(false);}
  }

  function saveEdit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!editing)return;
    const form=new FormData(event.currentTarget);
    void update(editing,{
      label:String(form.get('label')??'').trim(),
      requires_reference:form.get('requires_reference')==='on',
    },'Payment channel updated.',true);
  }

  function toggle(item:Channel){
    if(item.is_active&&!window.confirm('Deactivate '+item.label+'? It will remain on past receipts but cannot be used for new payments.'))return;
    void update(item,{is_active:!item.is_active},item.is_active?'Channel deactivated. Historical receipts remain available.':'Channel reactivated.');
  }

  return <div className="modal-backdrop"><section className="modal channel-modal" role="dialog" aria-modal="true" aria-labelledby="channel-modal-title">
    <header><div><span>Collection configuration</span><h2 id="channel-modal-title">Payment channels</h2><p>Edit display details or deactivate a method without changing past receipts.</p></div><button type="button" onClick={onClose} aria-label="Close"><X/></button></header>
    <div className="channel-list">{channels.map(item=><div className="channel-item" key={item.id}>
      <WalletCards/>
      <span className="channel-item-details"><strong>{item.label}</strong><small>{item.code} · {item.requires_reference?'Reference required':'Reference optional'} · {item.is_active?'Active':'Inactive'}</small></span>
      <span className="channel-item-actions"><button type="button" className="text-button" disabled={busy} onClick={()=>{setError('');setNotice('');setEditing(item);}}>Edit</button><button type="button" className={'text-button'+(item.is_active?' danger':'')} disabled={busy} onClick={()=>toggle(item)}>{item.is_active?'Deactivate':'Reactivate'}</button></span>
    </div>)}</div>
    {notice&&<div className="success-banner" role="status">{notice}</div>}
    {editing?<form key={editing.id} className="modal-form channel-form" onSubmit={saveEdit}>
      <h3>Edit {editing.code}</h3>
      <p>The accounting code stays fixed so existing receipt references remain accurate.</p>
      <label>Display name<input name="label" required minLength={2} maxLength={80} defaultValue={editing.label}/></label>
      <label className="check-row"><input type="checkbox" name="requires_reference" defaultChecked={editing.requires_reference}/>Require a provider or source reference.</label>
      {error&&<div className="form-error" role="alert">{error}</div>}
      <footer><button type="button" className="btn" disabled={busy} onClick={()=>{setEditing(null);setError('');}}>Cancel</button><button className="btn primary" disabled={busy}>{busy?<LoaderCircle className="spin"/>:null}Save changes</button></footer>
    </form>:<form className="modal-form channel-form" onSubmit={add}>
      <h3>Add custom channel</h3>
      <div className="form-grid">
        <label>Display name<input name="label" required minLength={2} maxLength={80} placeholder="School bank counter"/></label>
        <label>Short code<input name="code" required minLength={2} maxLength={30} pattern="[A-Za-z0-9_]+" placeholder="bank_counter"/></label>
        <label>Channel family<select name="channel_type"><option value="bank">Bank</option><option value="mobile_money">Mobile Money</option><option value="schoolpay">SchoolPay</option><option value="card">Card</option><option value="cash">Cash</option><option value="other">Other</option></select></label>
      </div>
      <label className="check-row"><input type="checkbox" name="requires_reference" defaultChecked/>Require a provider or source reference.</label>
      {error&&<div className="form-error" role="alert">{error}</div>}
      <footer><button type="button" className="btn" onClick={onClose}>Close</button><button className="btn primary" disabled={busy}><Plus/>Add channel</button></footer>
    </form>}
  </section></div>;
}

async function safeBody(response:Response){const type=response.headers.get('content-type')??'';if(!type.includes('application/json'))return null;return response.json().catch(()=>null);}
function apiError(body:unknown,fallback:string){if(body&&typeof body==='object'&&'detail' in body){const detail=(body as {detail:unknown}).detail;if(typeof detail==='string')return detail;if(Array.isArray(detail))return detail.map(item=>(item as {msg?:string}).msg).filter(Boolean).join(' ')||fallback;}return fallback;}
