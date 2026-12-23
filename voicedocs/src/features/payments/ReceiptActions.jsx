import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Eye, Download, Mail, ReceiptText, X } from 'lucide-react'
import { api, getApiErrorMessage } from '../../lib/api'

export default function ReceiptActions({transaction,disabled=false}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[receipt,setReceipt]=useState(null),[details,setDetails]=useState(null)
 const [history,setHistory]=useState(null),[requestKey,setRequestKey]=useState(null),[notice,setNotice]=useState('')
 useEffect(()=>{
  if(!details)return
  const close=e=>{if(e.key==='Escape'){e.stopPropagation();setDetails(null)}}
  window.addEventListener('keydown',close,true)
  return()=>{window.removeEventListener('keydown',close,true);URL.revokeObjectURL(details.url)}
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
  if(busy||disabled||transaction.reversed_at||!history?.enabled||!history.recipient)return
  const resend=history.items.length>0||history.pagination.page>1||history.pagination.has_next
  if(resend&&!window.confirm('A receipt email has already been attempted. It may have arrived. Send again?'))return
  const key=requestKey||crypto.randomUUID()
  setRequestKey(key);setBusy(true);setError('');setNotice('')
  try{
   const {data}=await api.post('/payments/receipts/'+receipt.id+'/send',{recipient:history.recipient,request_key:key,confirm_resend:resend})
   setNotice(data.status==='accepted'?'Email provider accepted the receipt. Inbox delivery is not confirmed.':data.status==='pending'?'Delivery pending. Administrator review required.':'Delivery uncertain. Check with the client before resending.')
   setRequestKey(null)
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
    const {data}=await api.get('/payments/receipts/'+issued.id+'/download',{responseType:'blob'})
    if(data.type!=='application/pdf')throw new Error('The server did not return a PDF.')
    setDetails({url:URL.createObjectURL(data),receipt_number:issued.receipt_number});setHistory(null)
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
 return <div className="payment-receipt-actions payment-receipt-icons" aria-busy={busy}><button type="button" disabled={busy||disabled} onClick={()=>run('view')} aria-label="View receipt" title="View receipt"><Eye size={18} aria-hidden="true"/><span>View</span></button><button type="button" disabled={busy||disabled} onClick={()=>run('download')} aria-label="Download PDF" title="Download PDF"><Download size={18} aria-hidden="true"/><span>Download PDF</span></button><button type="button" disabled={busy||disabled} onClick={()=>history?setHistory(null):run('email')} aria-pressed={Boolean(history)} aria-label="Email receipt and history" title="Email receipt and history"><Mail size={18} aria-hidden="true"/><span>Email</span></button>{error&&<p role="alert">{error}</p>}{history&&<section className="cm-panel" aria-label="Receipt email" style={{display:'grid',gap:12,padding:14}}>
 <header style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8}}><h3 style={{margin:0,display:'flex',alignItems:'center',gap:8}}><Mail size={18}/> Email receipt</h3><button type="button" className="icon-button" aria-label="Close email panel" disabled={busy} onClick={()=>setHistory(null)}><X size={16}/></button></header>
 <div style={{fontSize:13,overflowWrap:'anywhere'}}><div style={{opacity:.7}}>Registered recipient</div><strong>{history.recipient||'No email registered'}</strong></div>
 {!history.enabled&&<p>Email delivery is disabled.</p>}{transaction.reversed_at&&<p>Reversed receipts cannot be emailed.</p>}
 <h4 style={{margin:0,fontSize:14}}>Delivery history</h4>
 {history.items.length>0?<div style={{display:'grid',gap:8}}>{history.items.map(x=><div key={x.id} style={{border:'1px solid currentColor',borderRadius:8,padding:10,fontSize:13,overflowWrap:'anywhere'}}><strong>{x.status==='accepted'?'Provider accepted':x.status}</strong><div style={{opacity:.75}}>{new Date(x.created_at).toLocaleString()}</div><div>{x.recipient}</div></div>)}</div>:<p style={{margin:0,fontSize:13}}>No delivery attempts on this page.</p>}
 {(history.pagination.page>1||history.pagination.has_next)&&<div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8}}><button type="button" disabled={busy||history.pagination.page<=1} onClick={()=>changePage(history.pagination.page-1)}>Previous</button><span>Page {history.pagination.page}</span><button type="button" disabled={busy||!history.pagination.has_next} onClick={()=>changePage(history.pagination.page+1)}>Next</button></div>}
 {notice&&<p role="status" style={{margin:0,fontSize:12}}>{notice}</p>}
 {history.enabled&&history.recipient&&!transaction.reversed_at&&<button type="button" disabled={busy||disabled} onClick={send}>{busy?'Working…':'Send receipt'}</button>}
 </section>}{details&&createPortal(<div className="cm cm-modal payment-modal receipt-view-modal" onClick={e=>{if(e.target===e.currentTarget)setDetails(null)}}><section role="dialog" aria-modal="true" aria-label="Receipt preview" className="receipt-preview" style={{width:'min(900px, 94vw)',maxWidth:'none',height:'min(900px, 90dvh)',display:'flex',flexDirection:'column',overflow:'hidden'}}><header className="receipt-preview-head"><span className="receipt-preview-icon"><ReceiptText size={23}/></span><div><h3>Payment receipt</h3><p>{details.receipt_number}</p></div><button type="button" aria-label="Close receipt preview" title="Close receipt preview" onClick={()=>setDetails(null)}><X size={18}/></button></header>{transaction.reversed_at&&<p className="receipt-preview-warning" role="alert">Reversed payment — not a valid payment acknowledgement.</p>}<iframe title="Payment receipt PDF" src={details.url} style={{width:'100%',flex:1,minHeight:0,border:0,background:'#fff'}}/><footer style={{display:'flex',justifyContent:'flex-end',paddingTop:12}}><a className="secondary-button" href={details.url} download={details.receipt_number+'.pdf'}><Download size={16}/> Download PDF</a></footer></section></div>,document.body)}</div>
}
