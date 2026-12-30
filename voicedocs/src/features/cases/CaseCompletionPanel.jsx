import { useEffect, useState, useRef } from 'react'
import { Link } from 'react-router-dom'
import { getApiErrorMessage, getApiFieldErrors } from '../../lib/api'
import { can } from '../clients/clientsApi'
import { fetchCaseTemplateDetails, updateCaseTemplateDetails, refreshCaseTemplateDocument, finalizeTemplateCase } from '../templates/templatesApi'
import TemplateFieldInput from './TemplateFieldInput'
import { isEmptyTemplateValue, isTemplateFieldRequired, templateFieldError } from './templateFieldValues'

const profileKeys = new Set(['client.address','client.date_of_birth','client.occupation'])
export default function CaseCompletionPanel({document,user,dirty,disabled,onRefresh,onStatus}){
 const [state,setState]=useState(null),[draft,setDraft]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[revision,retry]=useState(0)
 const pending=useRef(false)
 const group=useRef(null)
 const [issues,setIssues]=useState({})
 function validateField(field,value){
  const message=templateFieldError(field,value)
  setIssues(old=>{
   const visible=Object.entries(old).filter(([key])=>!key.startsWith(field.key+'.'))
   return {...Object.fromEntries(visible),[field.key]:message}
  })
 }
 function showIssues(messages){
  setIssues(messages)
  if(!group.current)return
  requestAnimationFrame(()=>{
   const first=group.current?.querySelector('[aria-invalid="true"]')
   first?.focus()
   first?.scrollIntoView({block:'nearest'})
  })
 }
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
  }catch(e){
   const fields=getApiFieldErrors(e)
   showIssues(Object.fromEntries(Object.entries(fields).filter(([path])=>path.startsWith('values.')).map(([path,msg])=>[path.slice(7),msg])))
   setError(getApiErrorMessage(e))
  }
  finally{pending.current=false;setBusy(false)}
 }
 async function refreshSavedDetails(saved){
  if(!saved.refresh_required)return saved
  if(Object.keys(saved.errors||{}).length)return saved
  try{
   const result=await refreshCaseTemplateDocument(caseId,saved.refresh_token,false)
   setState(result);onStatus(result.template_completion_status)
   await onRefresh()
   return result
  }catch(e){setError('Case details saved, but the document could not be updated. '+getApiErrorMessage(e));return saved}
 }
 async function saveDetails(){
  const invalid={}
  for(const [key,value] of Object.entries(draft)){
   const field=fieldsByKey.get(key)
   const validationError=field&&templateFieldError(field,value)
   if(validationError)invalid[key]=validationError
  }
  if(Object.keys(invalid).length){
   showIssues(invalid)
   return
  }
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
 const fieldsByKey=new Map([...missing,...state.available_fields].map(f=>[f.key,f]))
 const values={...state.values,...draft}
 const serverRequired=new Set(state.missing_required_fields.map(f=>f.key))
 const required=f=>isTemplateFieldRequired(f,values,fieldsByKey,serverRequired.has(f.key))
 const missingDetails=draft===null ? missing : [...fieldsByKey.values()].filter(f=>
  isEmptyTemplateValue(values[f.key])||Boolean(templateFieldError(f,values[f.key])))
 const requiredRemaining=draft===null ? state.missing_required_count : missingDetails.filter(required).length
 const optionalRemaining=draft===null ? state.missing_optional_count : missingDetails.length-requiredRemaining
 const completed=draft===null ? state.available_count : state.total_fields-missingDetails.length
 return <section className="cm-panel case-details-panel" aria-label="Case completion">
  <div className="case-details-status"><span>Case status</span><strong>{state.template_completion_status==='finalized'?'Finalized':'Draft'}</strong></div>
  <div className="case-details-progress"><strong>{completed} of {state.total_fields} details completed</strong><progress value={completed} max={state.total_fields||1} aria-label="Case details completed"/><p>{requiredRemaining===0?'All required details completed':requiredRemaining+' required details remaining'}</p><p>{optionalRemaining} optional details remaining</p></div>
  <Link className="case-details-action" to={'/cases/'+caseId}>Open case</Link>
  {dirty&&<p role="status">Save your document edits before changing case details.</p>}
  {state.refresh_required&&<p role="status">Saved case details have changed. Refresh the document before finalizing.</p>}
  {state.manual_edits_detected&&<p role="status">Manual edits are retained when case fields can be updated safely.</p>}
  {error&&<p role="alert">{error}</p>}
  {missingDetails.length>0&&<details className="case-details-missing"><summary>Information still to be added ({missingDetails.length})</summary>{[true,false].map(groupRequired=>{const group=missingDetails.filter(f=>required(f)===groupRequired);return group.length>0&&<div key={String(groupRequired)}><h4>{groupRequired?'Required details':'Optional details'}</h4><ul>{group.map(f=><li key={f.key}>{f.label}</li>)}</ul></div>})}</details>}
  {allowed&&draft===null&&fields.some(editable)&&<button type="button" disabled={blocked} onClick={()=>{setIssues({});setDraft({})}}>Add or update details</button>}
  {draft!==null&&<fieldset ref={group} disabled={blocked}><legend>Case information</legend>{fields.map(f=><div key={f.key} onBlur={()=>validateField(f,values[f.key])}>
    <TemplateFieldInput nested={issues} error={issues[f.key]} field={f} value={values[f.key]} required={required(f)} editable={editable(f)}
      onChange={value=>{setDraft(old=>({...old,[f.key]:value}));if(issues[f.key])validateField(f,value)}}
      readOnlyMessage={f.sensitive?'Protected field unavailable.':'Update through the case or client profile.'}/>
    {f.help_text&&<small>{f.help_text}</small>}
    {profileKeys.has(f.key)&&editable(f)&&<small>Saved to the client profile.</small>}
  </div>)}
  <button type="button" disabled={!Object.keys(draft).length} onClick={saveDetails}>Save case details</button> <button type="button" onClick={()=>setDraft(null)}>Cancel</button></fieldset>}
  {allowed&&<div className="cm-row case-details-actions">{state.refresh_required&&<button type="button" disabled={blocked||draft!==null||Object.keys(state.errors||{}).length>0} onClick={()=>act(()=>refreshSavedDetails(state))}>Retry document update</button>}<button className="case-details-primary" type="button" disabled={blocked||draft!==null||!state.ready_to_finalize||state.refresh_required||state.template_completion_status==='finalized'} onClick={()=>{if(window.confirm('Finalize this case with the saved information?'))act(()=>finalizeTemplateCase(caseId))}}>Finalize case</button></div>}
  {allowed&&state.template_completion_status!=='finalized'&&<p className="case-details-help">{dirty?'Save your document before finalizing.':draft!==null?'Save or cancel your case detail changes first.':state.refresh_required?'Refresh the document before finalizing.':state.missing_required_count>0?'Complete the required details before finalizing.':!state.ready_to_finalize?'Resolve outstanding case requirements before finalizing.':'Optional details can remain empty if they are not needed.'}</p>}
  {error&&<button type="button" disabled={busy} onClick={()=>retry(v=>v+1)}>Reload case details</button>}
  {busy&&<p role="status">Saving details and updating document…</p>}
 </section>
}
