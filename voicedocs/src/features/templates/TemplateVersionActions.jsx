import { useRef, useState } from 'react'
import { useAuth } from '../../context/useAuth'
import { useOrganizationAiPolicy } from '../current-user/useOrganizationAiPolicy'
import { createTemplateVersion, submitTemplateVersion, reviewTemplateVersion, publishTemplateVersion, translateTemplate } from './templatesApi'
import { getApiErrorMessage } from '../../lib/api'

export default function TemplateVersionActions({template,version,admin,editMode,busy,onWorking,refresh}){
 const { user } = useAuth()
 const { allowed: aiAllowed, message: aiMessage } = useOrganizationAiPolicy(user?.account_id || user?.account?.id || user?.id)
 const [language,setLanguage]=useState(version.language_code)
 const [notes,setNotes]=useState('')
 const [working,setWorking]=useState(false)
 const [error,setError]=useState('')
 const pending=useRef(false)
 const system=template.template_scope==='system'
 const manage=admin&&editMode&&!system&&template.status!=='archived'
 const target=language.trim().toLowerCase()
 const valid=/^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/.test(target)&&target.length<=35
 async function run(action,warning){
   if(pending.current||busy||!window.confirm(warning))return
   pending.current=true;onWorking(true);setWorking(true);setError('')
   try{await action();refresh()}
   catch(err){setError(getApiErrorMessage(err))}
   finally{pending.current=false;onWorking(false);setWorking(false)}
 }
 if(template.status==='archived')return null
 return <section className="cm-panel template-version-actions">
   <h3>Version and legal review</h3>
   <p>Language: {version.language_code} · Version {version.version_number} · {version.review_status}</p>
   <fieldset disabled={working||busy}>
     {(manage||(system&&version.review_status==='approved'))&&<>
       <label>New version language<input maxLength={35} value={language} onChange={e=>setLanguage(e.target.value)}/></label>
       {manage&&<button type="button" disabled={!valid} onClick={()=>run(()=>createTemplateVersion(template.id,{language_code:target,content_html:version.content_html,field_schema:version.field_schema}),'Create a draft from the saved version? Unsaved changes will not be copied. For a different language, translate the wording manually before review.')}>Create draft version</button>}
       {system&&<button type="button" disabled={!aiAllowed||!valid||target===version.language_code} title={aiAllowed?undefined:aiMessage} onClick={()=>aiAllowed&&run(()=>translateTemplate(template.id,{source_version_id:version.id,language_code:target}),'Request a translation draft for legal review?')}>Request translation (authorized reviewer only)</button>}
     </>}
     {manage&&version.review_status==='draft'&&<button type="button" onClick={()=>run(()=>submitTemplateVersion(template.id,version.id),'Submit the saved draft for legal review? Unsaved edits will be discarded.')}>Submit for review</button>}
     {version.review_status==='pending_review'&&<>
       <p>Only a backend-authorized legal reviewer can approve or reject this version.</p>
       <label>Review notes<textarea maxLength={10000} value={notes} onChange={e=>setNotes(e.target.value)}/></label>
       <button type="button" onClick={()=>run(()=>reviewTemplateVersion(template.id,version.id,{approved:true,notes},system),'Confirm legal approval of the saved version?')}>Approve (reviewer only)</button>
       <button type="button" disabled={!notes.trim()} onClick={()=>run(()=>reviewTemplateVersion(template.id,version.id,{approved:false,notes},system),'Reject this version and return it to draft?')}>Reject (reviewer only)</button>
     </>}
     {manage&&version.review_status==='approved'&&<button type="button" onClick={()=>run(()=>publishTemplateVersion(template.id,version.id),'Publish this approved version?')}>Publish approved version</button>}
   </fieldset>
   {system&&version.review_status==='approved'&&!aiAllowed&&<p role="status">{aiMessage}</p>}
   {working&&<p role="status">Processing request…</p>}
   {error&&<p role="alert">{error}</p>}
 </section>
}
