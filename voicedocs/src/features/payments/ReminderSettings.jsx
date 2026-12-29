import ValidatedControl from '../../components/forms/ValidatedControl'
import { ValidatedForm } from '../../components/forms/ValidatedForm'
import { useEffect, useState } from 'react'
import { Bell, Mail, MessageCircle } from 'lucide-react'
import { api, getApiErrorMessage } from '../../lib/api'

const defaults=[-7,-3,0,1,7]
const describe=n=>n===0?'On the due date':Math.abs(n)+' day'+(Math.abs(n)===1?'':'s')+(n<0?' before':' after')+' the due date'
export default function ReminderSettings(){
 const [draft,setDraft]=useState(null),[saved,setSaved]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[retry,setRetry]=useState(0),[offset,setOffset]=useState('')
 useEffect(()=>{let active=true;api.get('/payments/settings').then(({data})=>{if(active){setDraft(data);setSaved(data);setError('')}}).catch(e=>{if(active)setError(getApiErrorMessage(e))});return()=>{active=false}},[retry])
 const change=(key,value)=>{setDraft(d=>({...d,[key]:value}));setNotice('')}
 const [offsetError,setOffsetError]=useState('')
 function offsetIssue(value){
  const n=Number(value)
  if(!value.trim()||!Number.isInteger(n)||n < -365||n > 365)return 'Enter a whole number from -365 to 365.'
  if(draft.day_offsets.includes(n))return 'This reminder day is already selected.'
  return draft.day_offsets.length>=30?'Use at most 30 reminder days.':''
 }
 function add(){
  const n=Number(offset)
  const issue=offsetIssue(offset)
  setOffsetError(issue)
  if(issue)return
  change('day_offsets',[...draft.day_offsets,n].sort((a,b)=>a-b));setOffset('');setOffsetError('');setError('')
 }
 async function save(e){
  e.preventDefault()
  if(busy||!draft.day_offsets.length)return
  setBusy(true);setError('');setNotice('')
  try{
   const {dashboard_enabled,email_enabled,whatsapp_enabled,day_offsets,send_time}=draft
   const {data}=await api.put('/payments/settings',{dashboard_enabled,email_enabled,whatsapp_enabled,day_offsets,send_time})
   setDraft(data);setSaved(data);setNotice('Reminder settings saved.')
  }catch(e){setError(getApiErrorMessage(e))}finally{setBusy(false)}
 }
 if(!draft)return <section className="cm-panel">{error?<p role="alert">{error} <button onClick={()=>setRetry(n=>n+1)}>Retry</button></p>:<p role="status">Loading reminder settings…</p>}</section>
 const dirty=JSON.stringify(draft)!==JSON.stringify(saved)
 return <section className="cm-panel payment-reminder-settings"><header className="payment-heading"><div><h2>Payment reminder settings</h2><p>Choose how and when your organization sends payment reminders.</p></div>{dirty&&<span className="payment-status payment-due">Unsaved changes</span>}</header><ValidatedForm onSubmit={save}><fieldset disabled={busy} className="payment-settings-group"><legend>Reminder channels</legend><div className="payment-channel-grid">{[['dashboard','Dashboard notifications','In-app notifications for administrators.'],['email','Email reminders','Send reminders to registered email addresses.'],['whatsapp','WhatsApp reminders','Send reminders to registered mobile numbers.']].map(([channel,title,description])=>{const field=channel+'_enabled',ready=channel==='dashboard'||Boolean(draft.provider_ready?.[channel]);return <label className="payment-channel-card" key={channel}><span className="pv-icon">{channel==='dashboard'?<Bell size={18}/>:channel==='email'?<Mail size={18}/>:<MessageCircle size={18}/>}</span><div className="pv-channel-copy"><strong>{title}</strong><p>{description}</p>{channel==='whatsapp'&&<small>Coming soon</small>}</div><span className={'payment-status '+(!ready?'payment-due':draft[field]?'payment-paid':'')}>{!ready?'Provider unavailable':draft[field]?'Enabled':'Disabled'}</span><input className="payment-toggle" type="checkbox" role="switch" aria-label={title} checked={Boolean(draft[field])} disabled={channel==='whatsapp'||(!ready&&!draft[field])} onChange={e=>change(field,e.target.checked)}/></label>})}</div></fieldset><fieldset disabled={busy} className="payment-settings-group"><legend>Reminder schedule</legend><p className="payment-muted">Choose reminders before, on, or after the payment due date.</p><div className="payment-schedule-grid">{[['Before due date',n=>n<0],['On due date',n=>n===0],['After due date',n=>n>0]].map(([label,filter])=><div className="payment-schedule-card" key={label}><h3>{label}</h3>{draft.day_offsets.filter(filter).map(n=><div className="payment-schedule-row" key={n}><span>{describe(n)}</span><button type="button" aria-label={'Remove '+describe(n)} onClick={()=>change('day_offsets',draft.day_offsets.filter(x=>x!==n))}>×</button></div>)}{!draft.day_offsets.some(filter)&&<p className="payment-muted">No reminders</p>}</div>)}</div><div className="payment-schedule-tools"><label>Custom day offset<ValidatedControl error={offsetError}><input type="number" onBlur={()=>setOffsetError(offset?offsetIssue(offset):'')} min="-365" max="365" step="1" value={offset} placeholder="e.g. -3" onChange={e=>{setOffset(e.target.value);if(offsetError)setOffsetError(e.target.value?offsetIssue(e.target.value):'')}}/></ValidatedControl></label><button type="button" onClick={add}>Add day</button><button type="button" onClick={()=>{change('day_offsets',[...defaults]);setError('')}}>Restore defaults</button></div><p className="payment-muted">Use negative days for before the due date, 0 for the due date, and positive days for after.</p>{!draft.day_offsets.length&&<p role="alert">Add at least one reminder day.</p>}<div className="payment-time-card"><label>Preferred delivery time (IST)<ValidatedControl><input type="time" required value={draft.send_time} onChange={e=>change('send_time',e.target.value)}/></ValidatedControl></label><p className="payment-muted">Automatic external delivery requires a configured and running reminder worker. Dashboard notifications also refresh while VoiceDocs is open.</p></div></fieldset>{error&&<p role="alert">{error}</p>}{notice&&<p role="status" className="payment-positive">{notice}</p>}<footer className="payment-settings-footer"><button type="button" disabled={busy||!dirty} onClick={()=>{setDraft(saved);setError('');setNotice('');setOffset('');setOffsetError('')}}>Discard changes</button><button className="payment-primary" type="submit" disabled={busy||!dirty||!draft.day_offsets.length}>{busy?'Saving…':'Save settings'}</button></footer></ValidatedForm></section>
}
