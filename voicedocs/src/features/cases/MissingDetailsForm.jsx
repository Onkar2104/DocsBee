import { useState } from 'react'

const profileKeys=new Set(['client.address','client.date_of_birth','client.occupation'])
const caseKeys=new Set(['case.case_title','case.case_number','case.court_name','case.filing_date','case.next_hearing_date'])
function FieldInput({field,value,change}){
 const common={value:value??'',onChange:e=>change(e.target.value)}
 if(field.field_type==='boolean')return <select value={value==null?'':String(value)} onChange={e=>change(e.target.value===''?null:e.target.value==='true')}><option value="">Not provided</option><option value="true">Yes</option><option value="false">No</option></select>
 if(field.field_type==='select')return <select {...common}><option value="">Not provided</option>{field.options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>
 if(field.field_type==='multiselect')return <select multiple value={Array.isArray(value)?value:[]} onChange={e=>change(Array.from(e.target.selectedOptions,o=>o.value))}>{field.options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>
 if(['textarea','address'].includes(field.field_type))return <textarea {...common} maxLength={field.field_type==='textarea'?20000:2000}/>
 if(field.field_type==='integer')return <input type="number" step="1" min={-Number.MAX_SAFE_INTEGER} max={Number.MAX_SAFE_INTEGER} value={value??''} onChange={e=>change(e.target.value===''?null:Number(e.target.value))}/>
 return <input {...common} type={field.field_type==='date'?'date':'text'} inputMode={field.field_type==='decimal'?'decimal':undefined} maxLength={field.key==='client.occupation'?150:2000}/>
}
export default function MissingDetailsForm({schema,preview,details,caseValues,canUpdateClient,onApply,disabled,inline=false}){
 const [draft,setDraft]=useState(null)
 const [error,setError]=useState('')
 const activeDraft=draft??details
 const missing=new Set([...preview.missing_required_fields,...preview.missing_optional_fields].map(f=>f.key))
 const fields=schema.fields.filter(f=>missing.has(f.key)||Object.hasOwn(details,f.key))
 const currentValues={...(preview.values||{}),...Object.fromEntries(Object.entries(caseValues||{}).map(([key,value])=>['case.'+key,value])),...activeDraft}
 const isEmpty=value=>value==null||value===''||(Array.isArray(value)&&value.length===0)
 const conditionMatches=rule=>{const value=currentValues[rule.field];if(rule.operator==='is_empty')return isEmpty(value);if(rule.operator==='is_not_empty')return !isEmpty(value);const equal=typeof value==='boolean'?value===rule.value:String(value)===String(rule.value);if(rule.operator==='equals')return equal;if(rule.operator==='not_equals')return !equal;return false}
 const isRequired=f=>Boolean(f.required||(f.required_when||[]).some(conditionMatches))
 const editable=f=>!f.sensitive&&(f.key.startsWith('details.')||caseKeys.has(f.key)||(canUpdateClient&&profileKeys.has(f.key)))
 function apply(){
   const next={...details},caseUpdates={}
   for(const f of fields.filter(editable)){
     if(!Object.hasOwn(activeDraft,f.key))continue
     const v=activeDraft[f.key]
     if(f.field_type==='integer'&&v!=null&&!Number.isSafeInteger(v)){setError('Enter a valid integer for '+f.label);return}
     if(f.field_type==='decimal'&&v!=null&&v!==''&&!/^-?\d+(\.\d{1,6})?$/.test(String(v))){setError('Enter a valid decimal for '+f.label);return}
     if(f.key.startsWith('case.'))caseUpdates[f.key.slice(5)]=v??''
     else if(v==null||v===''||(Array.isArray(v)&&v.length===0))delete next[f.key]
     else next[f.key]=v
   }
   onApply(next,caseUpdates);setDraft(null);setError('')
 }
 if(!draft&&!inline)return fields.length>0?<button type="button" disabled={disabled} onClick={()=>{setDraft({...details});setError('')}}>Fill missing information</button>:null
 return <fieldset disabled={disabled}><legend>{inline?'Required details':'Missing information'}</legend>{inline&&<p role="status">{schema.fields.filter(isRequired).length-preview.missing_required_fields.length} / {schema.fields.filter(isRequired).length} required fields completed</p>}
 <p>Required fields are needed for finalization, but may remain empty in a draft.</p>
 {[true,false].map(required=>{const group=fields.filter(f=>isRequired(f)===required);if(!group.length)return null;return <details key={String(required)} open={required}><summary>{required?'Required information':'Optional information'} ({group.length})</summary>{group.map(f=><div key={f.key} className={required&&missing.has(f.key)?'legal-required-field':undefined}><label>{f.label}{isRequired(f)?' *':' (optional)'}{editable(f)?<FieldInput field={f} value={f.key.startsWith('case.')?(activeDraft[f.key]??caseValues[f.key.slice(5)]):activeDraft[f.key]} change={v=>setDraft(old=>({...old??details,[f.key]:v}))}/>:<small>{f.sensitive?'Protected field unavailable.':'Update the client profile with appropriate permissions.'}</small>}</label>{f.help_text&&<small>{f.help_text}</small>}{profileKeys.has(f.key)&&editable(f)&&<small>Saved to the client profile only when the case is created.</small>}</div>)}</details>})}
 {error&&<p role="alert">{error}</p>}
 <button type="button" onClick={apply}>Apply details</button> <button type="button" onClick={()=>setDraft(null)}>{inline?'Reset unapplied changes':'Cancel'}</button>
 </fieldset>
}
