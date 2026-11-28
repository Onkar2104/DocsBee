import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchTemplates, fetchTemplateVersions } from '../templates/templatesApi'
import { getApiErrorMessage } from '../../lib/api'
import { Loading } from '../clients/ClientControls'

export default function CaseTemplatePicker({category,caseType,language,defaultTemplate,choice,onChoice,disabled}){
 const [page,setPage]=useState(1),[result,setResult]=useState(null),[revision,setRevision]=useState(0)
 const [versionResult,setVersionResult]=useState(null)
 const [diagnostic,setDiagnostic]=useState(null)
 const normalized=language.trim().toLowerCase()
 const custom=choice?.scope==='custom'
 const id=custom?choice.id:null
 const key=JSON.stringify([category,caseType,normalized,page,revision])
 const versionKey=JSON.stringify([category,caseType,normalized,id,revision])
 useEffect(()=>{
   if(!custom)return
   const controller=new AbortController()
   fetchTemplates({page,page_size:10,legal_category:category,case_type:caseType,template_kind:'primary',template_scope:'custom',language_code:normalized,signal:controller.signal})
     .then(data=>{if(!controller.signal.aborted)setResult({key,data})})
     .catch(err=>{if(!controller.signal.aborted)setResult({key,error:getApiErrorMessage(err)})})
   return()=>controller.abort()
 },[custom,page,category,caseType,normalized,key])
 useEffect(()=>{
   if(!id)return
   const controller=new AbortController()
   fetchTemplateVersions(id,{page:1,page_size:10,language_code:normalized,signal:controller.signal})
     .then(data=>{if(!controller.signal.aborted)setVersionResult({key:versionKey,data})})
     .catch(err=>{if(!controller.signal.aborted)setVersionResult({key:versionKey,error:getApiErrorMessage(err)})})
   return()=>controller.abort()
 },[id,normalized,versionKey])
 const list=result?.key===key?result:null
 const versions=versionResult?.key===versionKey?versionResult:null
 const noMatches=custom&&list?.data?.pagination.total_records===0
 useEffect(()=>{
   if(!noMatches)return
   const controller=new AbortController()
   fetchTemplates({page:1,page_size:10,legal_category:category,case_type:caseType,template_kind:'primary',template_scope:'custom',signal:controller.signal})
     .then(data=>{if(!controller.signal.aborted)setDiagnostic({key,data})})
     .catch(()=>{if(!controller.signal.aborted)setDiagnostic({key,error:true})})
   return()=>controller.abort()
 },[noMatches,category,caseType,key])
 const alternative=diagnostic?.key===key?diagnostic:null
 const latest=versions?.data?.items.find(v=>v.version_number===versions.data.latest_usable_versions?.[normalized])
 useEffect(()=>{
   if(!disabled&&id&&latest&&!choice?.version)onChoice({...choice,version:latest})
 },[disabled,id,latest,choice,onChoice])
 return <fieldset disabled={disabled} className="cm-panel">
   <legend>Case template</legend>
   <label><input type="radio" checked={!custom} onChange={()=>onChoice(null)}/> Default system template</label>
   {!custom&&<>{defaultTemplate.status==='loading'&&<Loading/>}{defaultTemplate.status==='ready'&&<p>{defaultTemplate.selection.template.name} · v{defaultTemplate.selection.version.version_number}</p>}{defaultTemplate.status==='unavailable'&&<p>No published system template in this language.</p>}{defaultTemplate.status==='error'&&<><p role="alert">{defaultTemplate.error}</p><button type="button" onClick={defaultTemplate.retry}>Retry</button></>}</>}
   <label><input type="radio" checked={custom} onChange={()=>onChoice({scope:'custom'})}/> Organization custom template</label>
   {custom&&<>
     {!list?<Loading/>:list.error?<p role="alert">{list.error}</p>:<>
       {noMatches&&<div className="legal-template-empty-help">
         <strong>No matching organization templates</strong>
         <p>Case type: {caseType.replaceAll('-', ' ').replaceAll('_', ' ')} · Language: {({en:'English',mr:'Marathi',hi:'Hindi'})[normalized]||normalized} · Primary template</p>
         {!alternative?<p role="status">Checking templates in other languages…</p>:alternative.error?<p>Check the template's status, category, case type and language in the Templates library.</p>:alternative.data.pagination.total_records>0?<><p>There are usable templates for this case type, but none in the selected language. Change the document language to an available version's language.</p><ul>{alternative.data.items.map(t=><li key={t.id}>{t.name}</li>)}</ul></>:<p>No usable primary organization template exists for this category and case type. Open the Templates library and check that the template is saved and active, not a draft, archived, or supporting template.</p>}
         <Link to="/templates" target="_blank" rel="noopener noreferrer">Open Templates library</Link>
       </div>}
       {list.data.items.map(t=><label key={t.id}><input type="radio" checked={id===t.id} onChange={()=>onChoice({scope:'custom',id:t.id,template:t})}/>{t.name}</label>)}
       <button type="button" disabled={page===1} onClick={()=>setPage(p=>p-1)}>Previous</button>
       <span> Page {page} </span><button type="button" disabled={!list.data.pagination.has_next} onClick={()=>setPage(p=>p+1)}>Next</button>
     </>}
     {id&&<>{!versions?<Loading/>:versions.error?<p role="alert">{versions.error}</p>:<label>Available version<select value={choice.version?.id||''} onChange={e=>onChoice({...choice,version:versions.data.items.find(v=>v.id===e.target.value)})}><option value="" disabled>Select version</option>{versions.data.items.map(v=><option key={v.id} value={v.id}>Version {v.version_number} · {v.language_code}{versions.data.latest_usable_versions?.[v.language_code]===v.version_number?' · Latest':''}</option>)}</select></label>}</>}
     <button type="button" onClick={()=>{onChoice({scope:'custom'});setPage(1);setRevision(v=>v+1)}}>Reload custom templates</button>
   </>}
   <small>The latest available version is selected automatically. You can choose an older available version if needed.</small>
 </fieldset>
}
