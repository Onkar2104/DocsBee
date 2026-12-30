import { useEffect, useRef, useState } from 'react'
import TemplateFieldInput from './TemplateFieldInput'
import { isEmptyTemplateValue, isTemplateFieldRequired, templateFieldError } from './templateFieldValues'

const profileKeys=new Set(['client.address','client.date_of_birth','client.occupation'])
const caseKeys=new Set(['case.case_title','case.case_number','case.court_name','case.filing_date','case.next_hearing_date'])
export default function MissingDetailsForm({schema,preview,apiErrors={},details,caseValues,canUpdateClient,onApply,disabled,inline=false}){
 const form=useRef(null)
 const [draft,setDraft]=useState(null)
 useEffect(()=>{
   if(!apiErrors||!Object.keys(apiErrors).some(key=>key.startsWith('template.values.')))return
   const first=form.current?.querySelector('[aria-invalid="true"]')
   const group=first?.closest('details')
   if(group)group.open=true
   first?.focus()
 },[apiErrors])
 const [checked,setChecked]=useState(false)
 const [touched,setTouched]=useState({})
 const activeDraft=draft??details
 const missing=new Set([...preview.missing_required_fields,...preview.missing_optional_fields].map(f=>f.key))
 const fields=schema.fields.filter(f=>missing.has(f.key)||Object.hasOwn(details,f.key)||
   (f.key.startsWith('details.')&&!isEmptyTemplateValue(preview.values?.[f.key])))
 const fieldsByKey=new Map(schema.fields.map(f=>[f.key,f]))
 const serverRequired=new Set(preview.missing_required_fields.map(f=>f.key))
 const values={...preview.values,...Object.fromEntries(Object.entries(caseValues||{}).map(([key,value])=>['case.'+key,value])),...activeDraft}
 const required=f=>isTemplateFieldRequired(f,values,fieldsByKey,serverRequired.has(f.key))
 const requiredFields=schema.fields.filter(required)
 const editable=f=>!f.sensitive&&(f.key.startsWith('details.')||caseKeys.has(f.key)||(canUpdateClient&&profileKeys.has(f.key)))
 function issue(field){
   const key=field.key
   if(!Object.hasOwn(draft??{},key)&&apiErrors['template.values.'+key])return apiErrors['template.values.'+key]
   if(!checked&&!touched[key]&&!preview.errors?.[key])return ''
   return templateFieldError(field,values[key])
 }
 function reset(next){
   setDraft(next)
   setChecked(false)
   setTouched({})
 }
 function apply(event){
   setChecked(true)
   const first=fields.find(f=>editable(f)&&Object.hasOwn(activeDraft,f.key)&&templateFieldError(f,values[f.key]))
   if(first){
     const root=event?.currentTarget.closest('fieldset')
     if(!root)return
     const group=[...root.querySelectorAll('[data-template-key]')].find(el=>el.dataset.templateKey===first.key)
     const details=group?.closest('details')
     if(details)details.open=true
     group?.querySelector('input,textarea,select,button')?.focus()
     return
   }
   const next={...details},caseUpdates={}
   for(const f of fields.filter(editable)){
     if(!Object.hasOwn(activeDraft,f.key))continue
     const v=activeDraft[f.key]
     if(f.key.startsWith('case.'))caseUpdates[f.key.slice(5)]=v??''
     else if(isEmptyTemplateValue(v))delete next[f.key]
     else next[f.key]=v
   }
   onApply(next,caseUpdates);reset(null)
 }
 if(!draft&&!inline)return fields.length>0?<button type="button" disabled={disabled} onClick={()=>{reset({...details})}}>Fill missing information</button>:null
 return <fieldset ref={form} disabled={disabled}><legend>{inline?'Required details':'Missing information'}</legend>{inline&&<p role="status">{requiredFields.filter(f=>!isEmptyTemplateValue(values[f.key])&&!templateFieldError(f,values[f.key])).length} / {requiredFields.length} required fields completed</p>}
 <p>Required fields are needed for finalization, but may remain empty in a draft.</p>
 {[true,false].map(groupRequired=>{
   const group=fields.filter(f=>required(f)===groupRequired)
   if(!group.length)return null
   return <details key={String(groupRequired)} open={groupRequired}>
     <summary>{groupRequired?'Required information':'Optional information'} ({group.length})</summary>
     {group.map(f=><div key={f.key} data-template-key={f.key} onBlur={()=>setTouched(old=>({...old,[f.key]:true}))} className={groupRequired&&isEmptyTemplateValue(values[f.key])?'legal-required-field':undefined}>
       <TemplateFieldInput nested={Object.hasOwn(draft??{},f.key)?{}:apiErrors} error={issue(f)} field={f} required={groupRequired} value={values[f.key]} editable={editable(f)}
         onChange={value=>setDraft(old=>({...(old??details),[f.key]:value}))}
         readOnlyMessage={f.sensitive?'Protected field unavailable.':'Update the client profile with appropriate permissions.'}/>
       {f.help_text&&<small>{f.help_text}</small>}
       {profileKeys.has(f.key)&&editable(f)&&<small>Saved to the client profile only when the case is created.</small>}
     </div>)}
   </details>
 })}
 <button type="button" onClick={apply}>Apply details</button> <button type="button" onClick={()=>reset(null)}>{inline?'Reset unapplied changes':'Cancel'}</button>
 </fieldset>
}
