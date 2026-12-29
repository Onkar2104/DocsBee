import { SplitWorkspace, CompletionProgress, LanguageSelector, WorkspaceSteps } from '../../components/LegalWorkspace'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loading, Pager } from '../clients/ClientControls'
import { getApiErrorMessage, getApiFieldErrors } from '../../lib/api'
import { fetchSupportingTemplates, fetchTemplateVersions, prepareSupportingTemplate, previewSupportingDocument, createSupportingDocument, createBlankCaseDocument } from '../templates/templatesApi'
import CaseTemplatePreview from './CaseTemplatePreview'
import { fieldErrorProps } from '../../lib/formValidation'
import '../../components/forms/validation.css'

function DetailInput({field,value,change,errors}){
 const props=fieldErrorProps('values.'+field.key,errors)
 if(field.field_type==='boolean')return <select {...props} value={value==null?'':String(value)} onChange={e=>change(e.target.value===''?null:e.target.value==='true')}><option value="">Not provided</option><option value="true">Yes</option><option value="false">No</option></select>
 if(field.field_type==='select')return <select {...props} value={value??''} onChange={e=>change(e.target.value)}><option value="">Not provided</option>{field.options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>
 if(['textarea','address'].includes(field.field_type))return <textarea {...props} value={value??''} maxLength={field.field_type==='textarea'?20000:2000} onChange={e=>change(e.target.value)}/>
 return <input {...props} value={value??''} type={field.field_type==='date'?'date':field.field_type==='integer'?'number':'text'} step={field.field_type==='integer'?1:undefined} maxLength={2000} onChange={e=>change(field.field_type==='integer'?(e.target.value===''?null:Number(e.target.value)):e.target.value)}/>
}

export default function CaseDocumentCreator({item,close}){
 const navigate=useNavigate(),pending=useRef(false)
 const [mode,setMode]=useState('blank'),[title,setTitle]=useState(''),[language,setLanguage]=useState(item.document_language||'en')
 const [scope,setScope]=useState(''),[search,setSearch]=useState(''),[page,setPage]=useState(1),[versionPage,setVersionPage]=useState(1)
 const [template,setTemplate]=useState(null),[version,setVersion]=useState(null),[values,setValues]=useState({})
 const [list,setList]=useState(null),[versions,setVersions]=useState(null),[result,setResult]=useState(null),[revision,retry]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const [fieldErrors,setFieldErrors]=useState({})
 const titleIssue=value=>!value.trim()?'Document title is required.':value.trim().length>255?'Document title cannot exceed 255 characters.':''
 const [prepared,setPrepared]=useState(null)
 const selectionKey=JSON.stringify([item.id,template?.id,version?.id])
 const method='ai'
 const prepareKey=JSON.stringify([selectionKey,revision,method])
 const preparationPayload=JSON.stringify({template_id:template?.id,version_id:version?.id})
 const prepareReady=prepared?.key===prepareKey&&['ready','completed'].includes(prepared.data?.status)
 useEffect(()=>{if(mode!=='template'||!version?.id)return;const c=new AbortController();prepareSupportingTemplate(item.id,JSON.parse(preparationPayload),c.signal,method).then(data=>{if(!c.signal.aborted)setPrepared({key:prepareKey,data,...(!['ready','completed'].includes(data.status)?{error:'Template preparation did not complete.'}:{})})}).catch(e=>{if(!c.signal.aborted)setPrepared({key:prepareKey,error:getApiErrorMessage(e)})});return()=>c.abort()},[mode,version?.id,item.id,preparationPayload,prepareKey,method])
 const lang=language.trim().toLowerCase(),validLanguage=/^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/.test(lang)&&lang.length<=35
 const listKey=JSON.stringify([item.id,lang,scope,search,page,revision]),versionKey=JSON.stringify([template?.id,lang,versionPage,revision])
 const payload=JSON.stringify({template_id:template?.id,version_id:version?.id,values})
 const previewKey=JSON.stringify([item.id,payload,revision])
 useEffect(()=>{if(mode!=='template'||!validLanguage)return;const c=new AbortController();fetchSupportingTemplates(item.id,{page,language_code:lang,template_scope:scope,search,signal:c.signal}).then(data=>{if(!c.signal.aborted)setList({key:listKey,data})}).catch(e=>{if(!c.signal.aborted)setList({key:listKey,error:getApiErrorMessage(e)})});return()=>c.abort()},[mode,validLanguage,item.id,page,lang,scope,search,listKey])
 useEffect(()=>{if(mode!=='template'||!template?.id)return;const c=new AbortController();fetchTemplateVersions(template.id,{page:versionPage,language_code:lang,signal:c.signal}).then(data=>{if(!c.signal.aborted)setVersions({key:versionKey,data})}).catch(e=>{if(!c.signal.aborted)setVersions({key:versionKey,error:getApiErrorMessage(e)})});return()=>c.abort()},[mode,template?.id,versionPage,lang,versionKey])
 useEffect(()=>{if(mode!=='template'||!version?.id||!prepareReady)return;const c=new AbortController();const timer=setTimeout(()=>previewSupportingDocument(item.id,JSON.parse(payload),c.signal).then(data=>{if(!c.signal.aborted)setResult({key:previewKey,data})}).catch(e=>{if(!c.signal.aborted)setResult({key:previewKey,error:getApiErrorMessage(e)})}),350);return()=>{clearTimeout(timer);c.abort()}},[mode,version?.id,item.id,payload,previewKey,prepareReady])
 const current=list?.key===listKey?list:null,available=versions?.key===versionKey?versions:null
 const preview=!version?{status:'idle'}:prepared?.key===prepareKey&&prepared.error?{status:'error',error:prepared.error,retry:()=>retry(v=>v+1)}:!prepareReady?{status:'loading',preparing:true}:result?.key!==previewKey?{status:'loading'}:result.error?{status:'error',error:result.error,retry:()=>retry(v=>v+1)}:{status:'ready',data:result.data}
 const ready=preview.status==='ready'&&!Object.keys(preview.data.errors||{}).length
 const missing=new Set(preview.status==='ready'?[...preview.data.missing_required_fields,...preview.data.missing_optional_fields].map(f=>f.key):[])
 function resetSelection(){setTemplate(null);setVersion(null);setValues({});setVersionPage(1);setResult(null);setPrepared(null)}
 function changeMode(v){setMode(v);resetSelection();setTitle('');setError('');setFieldErrors({})}
 async function submit(e){
  e.preventDefault();const action=e.nativeEvent.submitter?.value||'draft'
  if(pending.current)return
  const issue=titleIssue(title)
  setFieldErrors({title:issue})
  if(issue||!validLanguage||(mode==='template'&&(!ready||(action==='finalize'&&!preview.data.ready_to_finalize))))return
  pending.current=true;setBusy(true);setError('')
  try{const created=mode==='blank'?await createBlankCaseDocument(item.id,{title:title.trim(),language_code:lang}):await createSupportingDocument(item.id,{...JSON.parse(payload),title:title.trim(),mode:action});navigate('/documents/'+created.document_id)}
  catch(e){setFieldErrors(getApiFieldErrors(e));setError(getApiErrorMessage(e))}
  finally{pending.current=false;setBusy(false)}
 }
 return <section className="cm-panel case-content legal-supporting-workspace"><div className="case-heading"><h2>New case document</h2><button type="button" disabled={busy} onClick={close}>Close</button></div>
 <form noValidate onSubmit={submit}><fieldset disabled={busy}>{mode==='template'&&<WorkspaceSteps basicReady={Boolean(title.trim()&&validLanguage)} templateReady={Boolean(version)} previewReady={Boolean(preview.data?.ready_to_finalize)}/>}<SplitWorkspace showPreview={mode==='template'} preview={<CaseTemplatePreview preview={preview} language={lang} disabled={busy}/>}><div>
 <label>Creation method<select value={mode} onChange={e=>changeMode(e.target.value)}><option value="blank">Create blank document</option><option value="template">Use supporting template</option></select></label>
 <label>Document title<input data-validation-field="title" {...fieldErrorProps("title",fieldErrors)} required maxLength={255} value={title} onBlur={()=>setFieldErrors(old=>({...old,title:titleIssue(title)}))} onChange={e=>{setTitle(e.target.value);if(fieldErrors.title)setFieldErrors(old=>({...old,title:titleIssue(e.target.value)}))}}/>{fieldErrors.title&&<small className="validation-field-error" id="validation-title" role="alert">{fieldErrors.title}</small>}</label>
 <label htmlFor="supporting-language">Document language</label><LanguageSelector id="supporting-language" value={language} onChange={value=>{setLanguage(value);setPage(1);resetSelection()}} disabled={busy}/>
 {!validLanguage&&<p role="alert">Enter a valid language code.</p>}
 {mode==='template'&&validLanguage&&<>
 <label>Template source<select value={scope} onChange={e=>{setScope(e.target.value);setPage(1);resetSelection()}}><option value="">All templates</option><option value="system">System</option><option value="custom">Organization</option></select></label>
 <label>Search templates<input value={search} maxLength={255} onChange={e=>{setSearch(e.target.value);setPage(1);resetSelection()}}/></label>
 {!current?<Loading/>:current.error?<p role="alert">{current.error} <button type="button" onClick={()=>retry(v=>v+1)}>Retry</button></p>:<><label>Supporting template<select value={template?.id||''} onChange={e=>{const t=current.data.items.find(x=>x.id===e.target.value);resetSelection();setTemplate(t||null);if(t)setTitle(t.name)}}><option value="">Select template</option>{current.data.items.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>{!current.data.items.length&&<p>No published supporting templates for this language.</p>}<Pager page={page} pagination={current.data.pagination} change={v=>{setPage(v);resetSelection()}}/></>}
 {template&&(!available?<Loading/>:available.error?<p role="alert">{available.error} <button type="button" onClick={()=>retry(v=>v+1)}>Retry</button></p>:<><label>Approved version<select value={version?.id||''} onChange={e=>{setVersion(available.data.items.find(v=>v.id===e.target.value)||null);setValues({});setResult(null)}}><option value="">Select version</option>{available.data.items.map(v=><option key={v.id} value={v.id}>Version {v.version_number}</option>)}</select></label><Pager page={versionPage} pagination={available.data.pagination} change={v=>{setVersionPage(v);setVersion(null);setValues({})}}/></>)}
 {version&&<><h3>Document information</h3>{preview.status==='ready'&&<CompletionProgress data={preview.data}/>}{preview.status==='loading'&&preview.preparing&&<p role="status">Identifying template fields…</p>}{(preview.status==='ready'?(preview.data.field_schema??version.field_schema):version.field_schema)?.fields?.filter(f=>!f.sensitive).map(f=>{const editable=f.key.startsWith('details.')&&(Object.hasOwn(values,f.key)||missing.has(f.key));return <div key={f.key} className={f.required&&missing.has(f.key)?'legal-required-field':undefined}><label>{f.label}{f.required?' *':''}{editable?<><DetailInput errors={fieldErrors} field={f} value={values[f.key]} change={v=>{
   setValues(old=>({...old,[f.key]:v}))
   setFieldErrors(old=>({...old,['values.'+f.key]:undefined}))
  }}/>
  {fieldErrors['values.'+f.key]&&<small role="alert" className="validation-field-error" id={'validation-values.'+f.key}>{fieldErrors['values.'+f.key]}</small>}</>:<span> {preview.status==='ready'?String(preview.data.values[f.key]??'Not provided — update source record'):'Loading information…'}</span>}</label></div>})}</>}
 </>}
 {error&&<p role="alert">{error}</p>}
 {busy&&<Loading/>}
 </div></SplitWorkspace><div className="legal-workspace-footer">{mode==='template'&&preview.status==='ready'&&<p className={preview.data.ready_to_finalize?'legal-auto-label':'legal-missing'}>{preview.data.ready_to_finalize?'Required information complete':(preview.data.missing_required_count??preview.data.missing_required_fields.length)+' required fields remaining'}</p>}{mode==='blank'?<button className="primary-button" type="submit" disabled={!validLanguage||busy}>Create blank document</button>:<><button type="submit" value="draft" disabled={!ready||busy}>Save draft</button> <button className="primary-button" type="submit" value="finalize" disabled={!ready||!preview.data?.ready_to_finalize||busy}>Generate document</button></>}
 </div></fieldset></form></section>
}

