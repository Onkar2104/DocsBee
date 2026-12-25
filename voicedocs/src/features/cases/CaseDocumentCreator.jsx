import { SplitWorkspace, CompletionProgress, LanguageSelector, WorkspaceSteps } from '../../components/LegalWorkspace'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loading, Pager } from '../clients/ClientControls'
import { getApiErrorMessage } from '../../lib/api'
import { fetchSupportingTemplates, fetchTemplateVersions, prepareSupportingTemplate, previewSupportingDocument, createSupportingDocument, createBlankCaseDocument } from '../templates/templatesApi'
import CaseTemplatePreview from './CaseTemplatePreview'

function RepeaterInput({field,value,change}){
 const rows=Array.isArray(value)?value:[]
 const update=(index,key,next)=>change(rows.map((row,i)=>i===index?{...row,[key]:next}:row))
 const add=()=>{if(rows.length<field.max_items)change([...rows,Object.fromEntries(field.item_fields.map(item=>[item.key,'']))])}
 const remove=index=>change(rows.filter((_,i)=>i!==index))
 return <div className="legal-repeater-field">
  {rows.map((row,index)=><fieldset key={index}><legend>{field.label} #{index+1}</legend>
   {field.item_fields.map(item=><label key={item.key}>{item.label}{item.required?' *':''}
    {item.field_type==='textarea'||item.field_type==='address'?<textarea value={row[item.key]??''} onChange={e=>update(index,item.key,e.target.value)}/>
    :item.field_type==='boolean'?<select value={row[item.key]==null?'':String(row[item.key])} onChange={e=>update(index,item.key,e.target.value===''?null:e.target.value==='true')}><option value="">Not provided</option><option value="true">Yes</option><option value="false">No</option></select>
    :item.field_type==='select'?<select value={row[item.key]??''} onChange={e=>update(index,item.key,e.target.value)}><option value="">Not provided</option>{item.options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>
    :<input type={item.field_type==='date'?'date':item.field_type==='integer'||item.field_type==='decimal'?'number':'text'} step={item.field_type==='integer'?1:item.field_type==='decimal'?'any':undefined} value={row[item.key]??''} onChange={e=>update(index,item.key,e.target.value)}/>}
   </label>)}
   <button type="button" onClick={()=>remove(index)} disabled={rows.length<=field.min_items}>Remove</button>
  </fieldset>)}
  <button type="button" onClick={add} disabled={rows.length>=field.max_items}>Add {field.label}</button>
  <small>{rows.length} of {field.max_items} entries (minimum {field.min_items})</small>
 </div>
}
function DetailInput({field,value,change}){
 if(field.field_type==='repeater')return <RepeaterInput field={field} value={value} change={change}/>
 if(field.field_type==='boolean')return <select value={value==null?'':String(value)} onChange={e=>change(e.target.value===''?null:e.target.value==='true')}><option value="">Not provided</option><option value="true">Yes</option><option value="false">No</option></select>
 if(field.field_type==='select')return <select value={value??''} onChange={e=>change(e.target.value)}><option value="">Not provided</option>{field.options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>
 if(field.field_type==='multiselect')return <select multiple value={Array.isArray(value)?value:[]} onChange={e=>change(Array.from(e.target.selectedOptions,o=>o.value))}>{field.options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>
 if(['textarea','address'].includes(field.field_type))return <textarea value={value??''} maxLength={field.field_type==='textarea'?20000:2000} onChange={e=>change(e.target.value)}/>
 return <input value={value??''} type={field.field_type==='date'?'date':field.field_type==='integer'?'number':'text'} step={field.field_type==='integer'?1:undefined} maxLength={2000} onChange={e=>change(field.field_type==='integer'?(e.target.value===''?null:Number(e.target.value)):e.target.value)}/>
}

function conditionMatches(condition,values){
 const value=values[condition.field]
 if(condition.operator==='is_empty')return value==null||value===''||(Array.isArray(value)&&value.length===0)
 if(condition.operator==='is_not_empty')return !(value==null||value===''||(Array.isArray(value)&&value.length===0))
 const equal=typeof value==='boolean'?value===condition.value:String(value)===String(condition.value)
 if(condition.operator==='equals')return equal
 if(condition.operator==='not_equals')return value!=null&&value!==''&&!equal
 return false
}

function displayFieldValue(field,value){
 if(value==null||value==='')return 'Not provided — update source record'
 if(field.field_type==='boolean')return value?'Yes':'No'
 if(field.field_type==='select')return field.options.find(o=>o.value===value)?.label??String(value)
 if(field.field_type==='multiselect')return Array.isArray(value)?value.map(v=>field.options.find(o=>o.value===v)?.label??v).join(', '):String(value)
 if(field.field_type==='repeater')return Array.isArray(value)?value.map((row,index)=>`${field.label} ${index+1}: ${field.item_fields.map(item=>{const itemValue=row?.[item.key];const readable=item.field_type==='boolean'?(itemValue==null?'Not provided':itemValue?'Yes':'No'):item.field_type==='select'?(item.options.find(option=>option.value===itemValue)?.label??itemValue??'Not provided'):itemValue==null||itemValue===''?'Not provided':String(itemValue);return `${item.label}: ${readable}`}).join('; ')}`).join(' | '):'Not provided'
 return String(value)
}

export default function CaseDocumentCreator({item,close}){
 const navigate=useNavigate(),pending=useRef(false)
 const [mode,setMode]=useState('blank'),[title,setTitle]=useState(''),[language,setLanguage]=useState(item.document_language||'en')
 const [scope,setScope]=useState(''),[search,setSearch]=useState(''),[page,setPage]=useState(1),[versionPage,setVersionPage]=useState(1)
 const [template,setTemplate]=useState(null),[version,setVersion]=useState(null),[values,setValues]=useState({})
 const [list,setList]=useState(null),[versions,setVersions]=useState(null),[result,setResult]=useState(null),[revision,retry]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState('')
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
 function changeMode(v){setMode(v);resetSelection();setTitle('');setError('')}
 async function submit(e){
  e.preventDefault();const action=e.nativeEvent.submitter?.value||'draft'
  if(pending.current||!title.trim()||!validLanguage||(mode==='template'&&(!ready||(action==='finalize'&&!preview.data.ready_to_finalize))))return
  pending.current=true;setBusy(true);setError('')
  try{const created=mode==='blank'?await createBlankCaseDocument(item.id,{title:title.trim(),language_code:lang}):await createSupportingDocument(item.id,{...JSON.parse(payload),title:title.trim(),mode:action});navigate('/documents/'+created.document_id)}
  catch(e){setError(getApiErrorMessage(e)+' Check the case document list before retrying if the request timed out.')}
  finally{pending.current=false;setBusy(false)}
 }
 return <section className="cm-panel case-content legal-supporting-workspace"><div className="case-heading"><h2>New case document</h2><button type="button" disabled={busy} onClick={close}>Close</button></div>
 <form onSubmit={submit}><fieldset disabled={busy}>{mode==='template'&&<WorkspaceSteps basicReady={Boolean(title.trim()&&validLanguage)} templateReady={Boolean(version)} previewReady={Boolean(preview.data?.ready_to_finalize)}/>}<SplitWorkspace showPreview={mode==='template'} preview={<CaseTemplatePreview preview={preview} language={lang} disabled={busy}/>}><div>
 <label>Creation method<select value={mode} onChange={e=>changeMode(e.target.value)}><option value="blank">Create blank document</option><option value="template">Use supporting template</option></select></label>
 <label>Document title<input required maxLength={255} value={title} onChange={e=>setTitle(e.target.value)}/></label>
 <label htmlFor="supporting-language">Document language</label><LanguageSelector id="supporting-language" value={language} onChange={value=>{setLanguage(value);setPage(1);resetSelection()}} disabled={busy}/>
 {!validLanguage&&<p role="alert">Enter a valid language code.</p>}
 {mode==='template'&&validLanguage&&<>
 <label>Template source<select value={scope} onChange={e=>{setScope(e.target.value);setPage(1);resetSelection()}}><option value="">All templates</option><option value="system">System</option><option value="custom">Organization</option></select></label>
 <label>Search templates<input value={search} maxLength={255} onChange={e=>{setSearch(e.target.value);setPage(1);resetSelection()}}/></label>
 {!current?<Loading/>:current.error?<p role="alert">{current.error} <button type="button" onClick={()=>retry(v=>v+1)}>Retry</button></p>:<><label>Supporting template<select value={template?.id||''} onChange={e=>{const t=current.data.items.find(x=>x.id===e.target.value);resetSelection();setTemplate(t||null);if(t)setTitle(t.name)}}><option value="">Select template</option>{current.data.items.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>{!current.data.items.length&&<p>No published supporting templates for this language.</p>}<Pager page={page} pagination={current.data.pagination} change={v=>{setPage(v);resetSelection()}}/></>}
 {template&&(!available?<Loading/>:available.error?<p role="alert">{available.error} <button type="button" onClick={()=>retry(v=>v+1)}>Retry</button></p>:<><label>Approved version<select value={version?.id||''} onChange={e=>{setVersion(available.data.items.find(v=>v.id===e.target.value)||null);setValues({});setResult(null)}}><option value="">Select version</option>{available.data.items.map(v=><option key={v.id} value={v.id}>Version {v.version_number}</option>)}</select></label><Pager page={versionPage} pagination={available.data.pagination} change={v=>{setVersionPage(v);setVersion(null);setValues({})}}/></>)}
 {version&&<><h3>Document information</h3>{preview.status==='ready'&&<CompletionProgress data={preview.data}/>}{preview.status==='loading'&&preview.preparing&&<p role="status">Identifying template fields…</p>}{(preview.status==='ready'?(preview.data.field_schema??version.field_schema):version.field_schema)?.fields?.filter(f=>!f.sensitive).map(f=>{const currentValues={...(preview.status==='ready'?preview.data.values:{}),...values};const conditionRequired=(f.required_when||[]).some(rule=>conditionMatches(rule,currentValues));const required=f.required||conditionRequired;const editable=f.key.startsWith('details.')&&(Object.hasOwn(values,f.key)||missing.has(f.key));return <div key={f.key} className={required&&missing.has(f.key)?'legal-required-field':undefined}><label>{f.label}{required?' *':''}{editable?<DetailInput field={f} value={values[f.key]??(preview.status==='ready'?preview.data.values[f.key]:undefined)} change={v=>setValues(old=>({...old,[f.key]:v}))}/>:<span> {preview.status==='ready'?displayFieldValue(f,preview.data.values[f.key]):'Loading information…'}</span>}</label></div>})}</>}
 </>}
 {error&&<p role="alert">{error}</p>}
 {busy&&<Loading/>}
 </div></SplitWorkspace><div className="legal-workspace-footer">{mode==='template'&&preview.status==='ready'&&<p className={preview.data.ready_to_finalize?'legal-auto-label':'legal-missing'}>{preview.data.ready_to_finalize?'Required information complete':(preview.data.missing_required_count??preview.data.missing_required_fields.length)+' required fields remaining'}</p>}{mode==='blank'?<button className="primary-button" type="submit" disabled={!title.trim()||!validLanguage||busy}>Create blank document</button>:<><button type="submit" value="draft" disabled={!ready||!title.trim()||busy}>Save draft</button> <button className="primary-button" type="submit" value="finalize" disabled={!ready||!preview.data?.ready_to_finalize||!title.trim()||busy}>Generate document</button></>}
 </div></fieldset></form></section>
}
