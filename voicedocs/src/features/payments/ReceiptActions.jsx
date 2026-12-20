import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Eye, Download, Mail, ReceiptText, X } from 'lucide-react'
import { api, getApiErrorMessage } from '../../lib/api'

const money=value=>value==null||!Number.isFinite(Number(value))?'—':new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(Number(value))
const date=value=>value?new Date(value+'T00:00:00Z').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'—'
const methods={cash:'Cash',upi:'UPI',bank:'Bank transfer',cheque:'Cheque',card:'Card',other:'Other'}
export default function ReceiptActions({transaction,disabled=false}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[receipt,setReceipt]=useState(null),[details,setDetails]=useState(null)
 const [history,setHistory]=useState(null),[confirmed,setConfirmed]=useState(false),[resend,setResend]=useState(false),[requestKey,setRequestKey]=useState(null),[notice,setNotice]=useState('')
 useEffect(()=>{
  if(!details)return
  const close=e=>{if(e.key==='Escape'){e.stopPropagation();setDetails(null)}}
  window.addEventListener('keydown',close,true)
  return()=>window.removeEventListener('keydown',close,true)
 },[details])
 async function loadHistory(id,page=1){
  const {data}=await api.get('/payments/receipts/'+id+'/email-history',{params:{page}})
  setHistory(data)
 }
 async function changePage(page){
  setBusy(true);setError('')
  try{await loadHistory(receipt.id,page)}catch(e){setError(getApiErrorMessage(e))}finally{setBusy(false)}
 }
 async function send(){
  if(busy||disabled||transaction.reversed_at||!confirmed||!history?.enabled||!history.recipient)return
  const key=requestKey||crypto.randomUUID()
  setRequestKey(key);setBusy(true);setError('');setNotice('')
  try{
   const {data}=await api.post('/payments/receipts/'+receipt.id+'/send',{recipient:history.recipient,request_key:key,confirm_resend:resend})
   setNotice(data.status==='accepted'?'Email provider accepted the receipt. Inbox delivery is not confirmed.':data.status==='pending'?'Delivery pending. Administrator review required.':'Delivery uncertain. Check with the client before resending.')
   setConfirmed(false);setResend(false);setRequestKey(null)
   await loadHistory(receipt.id)
  }catch(e){setError(getApiErrorMessage(e))}
  finally{setBusy(false)}
 }
 async function run(mode){
  if(busy||disabled)return
  setBusy(true);setError('')
  try{
   const {data:issued}=await api.post('/payments/transactions/'+transaction.id+'/receipt')
   setReceipt(issued)
   if(mode==='email'){
    setConfirmed(false);setResend(false);setNotice('')
    await loadHistory(issued.id);setDetails(null)
   }else if(mode==='view'){
    const {data}=await api.get('/payments/receipts/'+issued.id)
    setDetails(data);setHistory(null)
   }else{
    const {data}=await api.get('/payments/receipts/'+issued.id+'/download',{responseType:'blob'})
    if(data.type!=='application/pdf')throw new Error('The server did not return a PDF.')
    const url=URL.createObjectURL(data)
    const a=document.createElement('a')
    a.href=url;a.download=issued.receipt_number+'.pdf'
    document.body.appendChild(a);a.click();a.remove()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
   }
  }catch(e){
   let message=getApiErrorMessage(e)
   if(e.response?.data instanceof Blob){try{const body=JSON.parse(await e.response.data.text());if(typeof body.detail==='string')message=body.detail}catch{ /* retain fallback */ }}
   setError(message)
  }finally{setBusy(false)}
 }
 return <div className="payment-receipt-actions payment-receipt-icons" aria-busy={busy}><button type="button" disabled={busy||disabled} onClick={()=>run('view')} aria-label="View receipt" title="View receipt"><Eye size={18} aria-hidden="true"/><span>View</span></button><button type="button" disabled={busy||disabled} onClick={()=>run('download')} aria-label="Download PDF" title="Download PDF"><Download size={18} aria-hidden="true"/><span>Download PDF</span></button><button type="button" disabled={busy||disabled} onClick={()=>run('email')} aria-label="Email receipt and history" title="Email receipt and history"><Mail size={18} aria-hidden="true"/><span>Email</span></button>{error&&<p role="alert">{error}</p>}{history&&<section className="cm-panel" aria-label="Receipt email"><h3>Email receipt</h3><p>Registered recipient: {history.recipient||'No email registered'}</p>{!history.enabled&&<p>Email delivery is disabled.</p>}{transaction.reversed_at&&<p>Reversed receipts cannot be emailed.</p>}{history.items.length>0&&<><h4>Delivery attempts</h4><ul>{history.items.map(x=><li key={x.id}>{new Date(x.created_at).toLocaleString()} · {x.recipient} · {x.status}</li>)}</ul><button type="button" disabled={busy||history.pagination.page<=1} onClick={()=>changePage(history.pagination.page-1)}>Previous</button><button type="button" disabled={busy||!history.pagination.has_next} onClick={()=>changePage(history.pagination.page+1)}>Next</button></>}{!history.items.length&&<p>No delivery attempts on this page.</p>}{history.enabled&&history.recipient&&!transaction.reversed_at&&<><label><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/> I confirm this is the correct client email address.</label><label><input type="checkbox" checked={resend} disabled={busy} onChange={e=>setResend(e.target.checked)}/> Authorize resend if a previous attempt exists; it may already have arrived.</label><button type="button" disabled={busy||disabled||!confirmed} onClick={send}>{busy?'Working…':'Send PDF receipt'}</button></>}{notice&&<p role="status">{notice}</p>}<button type="button" disabled={busy} onClick={()=>setHistory(null)}>Close email panel</button></section>}{details&&createPortal(<div className="cm cm-modal payment-modal receipt-view-modal" onClick={e=>{if(e.target===e.currentTarget)setDetails(null)}}><section role="dialog" aria-modal="true" aria-label="Receipt preview" className="receipt-preview"><header className="receipt-preview-head"><span className="receipt-preview-icon"><ReceiptText size={23}/></span><div><h3>Payment receipt</h3><p>{details.snapshot.organization}</p></div><button type="button" aria-label="Close receipt preview" title="Close receipt preview" onClick={()=>setDetails(null)}><X size={18}/></button></header>{(details.reversed_at||transaction.reversed_at)&&<p className="receipt-preview-warning" role="alert">Reversed payment — not a valid payment acknowledgement.</p>}<div className="receipt-preview-amount"><span>Amount received</span><strong>{money(details.snapshot.amount)}</strong></div><dl className="receipt-preview-details"><div><dt>Received from</dt><dd>{details.snapshot.client_name}</dd></div><div><dt>Payment date</dt><dd>{date(details.snapshot.payment_date)}</dd></div><div><dt>Payment method</dt><dd>{methods[details.snapshot.method]||details.snapshot.method}</dd></div><div><dt>Outstanding at issuance</dt><dd>{money(details.snapshot.outstanding_at_issue)}</dd></div></dl><footer className="receipt-preview-reference"><span>Receipt number</span><strong>{details.receipt_number}</strong></footer></section></div>,document.body)}</div>
}
