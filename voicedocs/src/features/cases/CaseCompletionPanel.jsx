import { useEffect, useState, useRef } from 'react'
import { Link } from 'react-router-dom'
import { getApiErrorMessage } from '../../lib/api'
import { can } from '../clients/clientsApi'
import { fetchCaseTemplateDetails, updateCaseTemplateDetails, refreshCaseTemplateDocument, finalizeTemplateCase } from '../templates/templatesApi'

const profileKeys = new Set(['client.address','client.date_of_birth','client.occupation'])
function Field({field,value,change}){
 const common={value:value??'',onChange:e=>change(e.target.value)}
 if(field.field_type==='boolean')return <select value={value==null?'':String(value)} onChange={e=>change(e.target.value===''?null:e.target.value==='true')}><option value="">Not provided</option><option value="true">Yes</option><option value="false">No</option></select>
 if(field.field_type==='select')return <select {...common}><option value="">Not provided</option>{field.options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>
 if(['textarea','address'].includes(field.field_type))return <textarea {...common} maxLength={field.field_type==='textarea'?20000:2000}/>
 if(field.field_type==='integer')return <input type="number" step="1" value={value??''} onChange={e=>change(e.target.value===''?null:Number(e.target.value))}/>
 return <input {...common} type={field.field_type==='date'?'date':'text'} inputMode={field.field_type==='decimal'?'decimal':undefined} maxLength={field.key==='client.occupation'?150:2000}/>
}
export default function CaseCompletionPanel({document,user,dirty,disabled,onRefresh,onStatus}){
 const [state,setState]=useState(null),[draft,setDraft]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[revision,retry]=useState(0)
 const pending=useRef(false)
 const caseId=document.case_id
 useEffect(()=>{
  const controller=new AbortController()
  fetchCaseTemplateDetails(caseId,controller.signal).then(result=>{if(!controller.signal.aborted){setState(result);setError('')}}).catch(e=>{if(!controller.signal.aborted)setError(getApiErrorMessage(e))})
  return ()=>controller.abort()
 },[caseId,revision,document.updated_at])
 const allowed=document.can_complete_case
 const blocked=busy||disabled||dirty||!allowed
 async function act(action){
  if(blocked||pending.current)return
  pending.current=true;setBusy(true);setError('')
  try{
   const result=await action()
   setState(result);setDraft(null);onStatus(result.template_completion_status)
   return result
  }catch(e){setError(getApiErrorMessage(e))}
  finally{pending.current=false;setBusy(false)}
 }
 async function refreshSavedDetails(saved){
  if(!saved.refresh_required)return saved
  if(saved.manual_edits_detected){
   setError('Case details saved. Automatic update is unavailable because this document contains manual edits. Your document has not been overwritten.')
   return saved
  }
  if(Object.keys(saved.errors||{}).length)return saved
  try{
   const result=await refreshCaseTemplateDocument(caseId,saved.refresh_token,false)
   setState(result);onStatus(result.template_completion_status)
   await onRefresh()
   return result
  }catch(e){setError('Case details saved, but the document could not be updated. '+getApiErrorMessage(e));return saved}
 }
 async function saveDetails(){
  await act(async()=>{
   const saved=await updateCaseTemplateDetails(caseId,draft)
   setState(saved);setDraft(null);onStatus(saved.template_completion_status)
   return refreshSavedDetails(saved)
  })
 }
 if(!state)return <section className="cm-panel"><strong>Case completion</strong><p role={error?'alert':'status'}>{error||'Loading case details…'}</p>{error&&<button type="button" onClick={()=>retry(v=>v+1)}>Retry</button>}</section>
 const missing=[...state.missing_required_fields,...state.missing_optional_fields]
 const editable=f=>!f.sensitive&&(f.key.startsWith('details.')||(profileKeys.has(f.key)&&can(user,'clients.update')&&missing.some(m=>m.key===f.key)))
 const fields=[...missing,...state.available_fields.filter(f=>f.key.startsWith('details.'))]
 return <section className="cm-panel case-details-panel" aria-label="Case completion">
  <div className="case-details-status"><span>Case status</span><strong>{state.template_completion_status==='finalized'?'Finalized':'Draft'}</strong></div>
  <div className="case-details-progress"><strong>{state.available_count} of {state.total_fields} details completed</strong><progress value={state.available_count} max={state.total_fields||1} aria-label="Case details completed"/><p>{state.missing_required_count===0?'All required details completed':state.missing_required_count+' required details remaining'}</p><p>{state.missing_optional_count} optional details remaining</p></div>
  <Link className="case-details-action" to={'/cases/'+caseId}>Open case</Link>
  {dirty&&<p role="status">Save your document edits before changing case details.</p>}
  {state.refresh_required&&<p role="status">Saved case details have changed. Refresh the document before finalizing.</p>}
  {state.manual_edits_detected&&<p role="status">This document contains manual edits. Automatic replacement is blocked to protect your work.</p>}
  {error&&<p role="alert">{error}</p>}
  {missing.length>0&&<details className="case-details-missing"><summary>Information still to be added ({missing.length})</summary>{[true,false].map(required=>{const group=missing.filter(f=>Boolean(f.required)===required);return group.length>0&&<div key={String(required)}><h4>{required?'Required details':'Optional details'}</h4><ul>{group.map(f=><li key={f.key}>{f.label}</li>)}</ul></div>})}</details>}
  {allowed&&draft===null&&fields.some(editable)&&<button type="button" disabled={blocked} onClick={()=>setDraft({})}>Add or update details</button>}
  {draft!==null&&<fieldset disabled={blocked}><legend>Case information</legend>{fields.map(f=><label key={f.key}>{f.label}{f.required?' *':''}{editable(f)?<Field field={f} value={Object.hasOwn(draft,f.key)?draft[f.key]:state.values[f.key]} change={v=>setDraft(old=>({...old,[f.key]:v}))}/>:<small>{f.sensitive?'Protected field unavailable.':'Update through the case or client profile.'}</small>}{profileKeys.has(f.key)&&editable(f)&&<small>Saved to the client profile.</small>}</label>)}
  <button type="button" disabled={!Object.keys(draft).length} onClick={saveDetails}>Save case details</button> <button type="button" onClick={()=>setDraft(null)}>Cancel</button></fieldset>}
  {allowed&&<div className="cm-row case-details-actions">{state.refresh_required&&!state.manual_edits_detected&&<button type="button" disabled={blocked||draft!==null||Object.keys(state.errors||{}).length>0} onClick={()=>act(()=>refreshSavedDetails(state))}>Retry document update</button>}<button className="case-details-primary" type="button" disabled={blocked||draft!==null||!state.ready_to_finalize||state.refresh_required||state.template_completion_status==='finalized'} onClick={()=>{if(window.confirm('Finalize this case with the saved information?'))act(()=>finalizeTemplateCase(caseId))}}>Finalize case</button></div>}
  {allowed&&state.template_completion_status!=='finalized'&&<p className="case-details-help">{dirty?'Save your document before finalizing.':draft!==null?'Save or cancel your case detail changes first.':state.refresh_required?'Refresh the document before finalizing.':state.missing_required_count>0?'Complete the required details before finalizing.':!state.ready_to_finalize?'Resolve outstanding case requirements before finalizing.':'Optional details can remain empty if they are not needed.'}</p>}
  {error&&<button type="button" disabled={busy} onClick={()=>retry(v=>v+1)}>Reload case details</button>}
  {busy&&<p role="status">Saving details and updating document…</p>}
 </section>
}
