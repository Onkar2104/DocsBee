import { useState, useEffect } from 'react'
import { Bell, X } from 'lucide-react'
import { Loading, Pager } from '../clients/ClientControls'
import '../../pages/paymentsRedesign.css'
import { api, getApiErrorMessage } from '../../lib/api'

export default function EmailReminder({obligation}){
 const [open,setOpen]=useState(false),[info,setInfo]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[confirmed,setConfirmed]=useState(false),[status,setStatus]=useState('')
 const [channel,setChannel]=useState('email'),[preview,setPreview]=useState(null)
 const contact=info?.channels.find(c=>c.channel===channel)
 const enabled=Boolean(info?.settings[channel+'_enabled'] && info?.settings.provider_ready?.[channel])
 const eligible=Boolean(enabled&&contact?.granted&&contact.recipient)
 const request=()=>({kind:obligation.kind,obligation_id:obligation.id,recipient:contact.recipient})
 async function prepare(){
  setOpen(true);setBusy(true);setError('');setInfo(null);setConfirmed(false);setStatus('');setChannel('email');setPreview(null)
  try{
   const [consent,settings]=await Promise.all([api.get('/clients/'+obligation.client_id+'/reminder-consent'),api.get('/payments/settings')])
   setInfo({channels:consent.data.channels,settings:settings.data})
  }catch(e){setError(getApiErrorMessage(e))}finally{setBusy(false)}
 }
 async function loadPreview(){
  if(busy||!eligible||channel!=='email'||status)return
  setBusy(true);setError('');setConfirmed(false);setPreview(null)
  try{const {data}=await api.post('/payments/reminders/email/preview',request());setPreview(data)}
  catch(e){setError(getApiErrorMessage(e))}finally{setBusy(false)}
 }
 async function send(){
  if(busy||!confirmed||!eligible||status||(channel==='email'&&(!preview||preview.existing_status)))return
  setBusy(true);setError('')
  try{
   const {data}=await api.post('/payments/reminders/'+channel,request())
   setStatus(data.status);setConfirmed(false)
  }catch(e){setError(getApiErrorMessage(e));setConfirmed(false);if(channel==='email')setPreview(null)}finally{setBusy(false)}
 }
 const deliveryMessage=value=>({accepted:'Provider accepted the message; recipient delivery is not confirmed.',pending:'Delivery pending; review history.',uncertain:'Delivery uncertain; do not assume failure.',cancelled:'Reminder cancelled because eligibility changed.'})[value]||value
 return <div><button className="pv-reminder-trigger" type="button" disabled={busy} onClick={prepare}><Bell size={15}/> Send reminder</button>{open&&<div className="cm-modal payment-modal pv-reminder-dialog"><section role="dialog" aria-modal="true" aria-label="Payment reminder"><header className="payment-heading"><div><h2>Send payment reminder</h2><p>{obligation.title}</p></div><button type="button" aria-label="Close reminder" disabled={busy} onClick={()=>setOpen(false)}><X size={19}/></button></header>
 <div className="payment-reminder-amount"><span>Outstanding</span><strong>{new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(obligation.outstanding)}</strong><small>Due {obligation.due_date}</small></div>
 {busy&&<p role="status">Working…</p>}{error&&<p role="alert">{error}</p>}
 {info&&<><label>Channel<select value={channel} disabled={busy||Boolean(status)} onChange={e=>{setChannel(e.target.value);setConfirmed(false);setStatus('');setError('');setPreview(null)}}><option value="email">Email</option><option value="whatsapp">WhatsApp</option></select></label>
 <div className="payment-reminder-recipient"><span>Registered {channel==='email'?'email':'mobile number'}</span><strong>{contact?.recipient||'Unavailable'}</strong><span className={'payment-status '+(contact?.granted?'payment-paid':'payment-due')}>{contact?.granted?'Reminders enabled':'Reminders disabled or contact unavailable'}</span></div>
 {!enabled&&<p className="payment-info-note">This reminder channel is disabled or provider setup is incomplete.</p>}
 {eligible&&!status&&channel==='email'&&<button type="button" disabled={busy} onClick={loadPreview}>{preview?'Refresh email preview':'Preview email'}</button>}
 {preview&&channel==='email'&&<div className="payment-email-preview"><h3>Email preview</h3><dl><dt>From</dt><dd>{preview.sender_name}</dd><dt>To</dt><dd>{preview.recipient}</dd><dt>Subject</dt><dd>{preview.subject}</dd></dl><iframe title="Payment reminder email preview" sandbox="" srcDoc={preview.html}/><p className="payment-muted">The server checks the current balance and reminder preference again before sending.</p>{preview.existing_status&&<p className="payment-info-note">A reminder attempt already exists for today. {deliveryMessage(preview.existing_status)}</p>}</div>}
 {eligible&&!status&&(channel!=='email'||(preview&&!preview.existing_status))&&<label className="pv-confirm"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/> Confirm sending to this registered recipient.</label>}
 </>}
 {status&&<p role="status">{deliveryMessage(status)}</p>}
 <footer className="payment-actions payment-dialog-footer"><button type="button" disabled={busy} onClick={()=>setOpen(false)}>{status?'Close':'Cancel'}</button>{eligible&&!status&&(channel!=='email'||(preview&&!preview.existing_status))&&<button className="payment-primary" type="button" disabled={busy||!confirmed} onClick={send}>{busy?'Working…':channel==='email'?'Send email':'Send reminder'}</button>}</footer></section></div>}</div>
}

export function ReminderHistory({revision}){
 const [page,setPage]=useState(1),[result,setResult]=useState(null),[retry,setRetry]=useState(0)
 const key=JSON.stringify([page,revision,retry])
 useEffect(()=>{let active=true;api.get('/payments/reminders/history',{params:{page}}).then(({data})=>{if(active)setResult({key,data})}).catch(e=>{if(active)setResult({key,error:getApiErrorMessage(e)})});return()=>{active=false}},[key,page])
 if(result?.key!==key)return <Loading/>
 if(result.error)return <p role="alert">{result.error} <button onClick={()=>setRetry(n=>n+1)}>Retry</button></p>
 return <section className="cm-panel"><header className="payment-heading"><div><h2>Reminder delivery history</h2><p>Review email and WhatsApp reminder attempts.</p></div></header><p className="payment-info-note">Accepted means the provider accepted the message, not confirmed inbox delivery.</p><div className="cm-table-wrap"><table className="cm-table"><thead><tr><th>Time</th><th>Channel</th><th>Recipient</th><th>Status</th></tr></thead><tbody>{result.data.items.map(x=><tr key={x.id}><td>{new Date(x.created_at).toLocaleString()}</td><td>{x.channel==='whatsapp'?'WhatsApp':x.channel==='email'?'Email':'Unknown'}</td><td>{x.recipient}</td><td><span className={'payment-status '+(x.status==='accepted'?'payment-paid':x.status==='uncertain'||x.status==='pending'?'payment-due':'')}>{({accepted:'Accepted',pending:'Pending',uncertain:'Uncertain',cancelled:'Cancelled'})[x.status]||x.status}</span></td></tr>)}{!result.data.items.length&&<tr><td className="payment-empty" colSpan={4}>No reminder attempts.</td></tr>}</tbody></table></div><Pager profileLayout page={page} pagination={result.data.pagination} recordCount={result.data.items.length} change={setPage}/></section>
}
