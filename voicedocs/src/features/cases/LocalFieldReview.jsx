import { useEffect, useState } from 'react'
import { confirmCaseTemplateFields, confirmSupportingTemplateFields } from '../templates/templatesApi'
import { fetchAiProcessingPreference } from '../current-user/preferencesApi'
import { getApiErrorMessage } from '../../lib/api'

const fieldTypes=['text','textarea','date','integer','decimal','boolean','address','select']

export default function LocalFieldReview({detection,clientId,selection,caseValues={},supportingCaseId,onConfirmed,onConfirm,method='local',onMethodChange,showMethodSelector=true}){
 const [rows,setRows]=useState(()=>[...(detection?.findings||[]),...(detection?.unresolved||[])].map((item,index)=>({
   id:`${item.node}-${index}`,include:item.confidence==='high'&&Boolean(item.field_key),key:item.field_key||`details.new_field_${index+1}`,
   label:item.label||'',type:item.field_type||'text',required:false,options:'',node:item.node,
   offset:item.end??item.source_text?.length??0,removeStart:item.remove_start,removeEnd:item.remove_end,reason:item.reason,
  }))),[busy,setBusy]=useState(false),[error,setError]=useState(''),[aiEnabled,setAiEnabled]=useState(false),[localMethod,setLocalMethod]=useState('local')
 const selectedMethod=onMethodChange?method:localMethod
 const changeMethod=onMethodChange||setLocalMethod
 useEffect(()=>{if(!showMethodSelector)return undefined;let active=true;fetchAiProcessingPreference().then(value=>{if(active)setAiEnabled(value?.external_processing_enabled===true)}).catch(()=>{if(active)setAiEnabled(false)});return()=>{active=false}},[showMethodSelector])
 if(!detection?.source_hash||(!selection&&!onConfirm))return null
 const edit=(id,patch)=>setRows(old=>old.map(row=>row.id===id?{...row,...patch}:row))
 const add=()=>{const node=detection.source_nodes?.find(item=>item.text.trim())?.node??0;const text=detection.source_nodes?.find(item=>item.node===node);setRows(old=>[...old,{id:`manual-${Date.now()}`,include:true,key:'details.new_field',label:'New field',type:'text',required:false,node,offset:text?.length??0,reason:'manual'}])}
 async function confirm(noFields=false){
  setBusy(true);setError('')
  try{
   const selected=noFields?[]:rows.filter(row=>row.include)
   const fields=[],byKey=new Map(),insertions=[]
   for(const row of selected){
    if(!/^(client|case|details)\.[a-z][a-z0-9_]{0,79}$/.test(row.key)||!row.label.trim())throw new Error('Enter a valid field key and label for every selected field.')
    if(!fieldTypes.includes(row.type))throw new Error('Choose a supported field type.')
    if(!byKey.has(row.key)){const field={key:row.key,label:row.label.trim(),field_type:row.type,required:Boolean(row.required),sensitive:false};if(row.type==='select'){field.options=(row.options||'').split('\n').map(value=>value.trim()).filter(Boolean).map(value=>({value,label:value}));if(!field.options.length)throw new Error('Add at least one option for each select field.')}byKey.set(row.key,field);fields.push(field)}
    insertions.push({node:Number(row.node),offset:Number(row.offset),key:row.key,
      ...(row.removeStart!=null&&row.removeEnd!=null?{remove_start:Number(row.removeStart),remove_end:Number(row.removeEnd)}:{})})
   }
   const confirmation={template_id:selection?.template?.id,version_id:selection?.version?.id,source_hash:detection.source_hash,field_schema:{schema_version:1,fields},insertions,confirm_no_fields:noFields}
   if(onConfirm)await onConfirm(confirmation)
   else if(supportingCaseId)await confirmSupportingTemplateFields(supportingCaseId,confirmation)
   else{
    const caseData={case_title:'Template preparation',case_type:caseValues.case_type?.trim()||'',legal_category:caseValues.legal_category||null,template:{template_id:selection.template.id,version_id:selection.version.id,document_language:selection.version.language_code}}
    await confirmCaseTemplateFields(clientId,caseData,confirmation)
   }
   onConfirmed?.()
  }catch(err){setError(getApiErrorMessage(err)||err.message||'Could not save the field configuration.')}
  finally{setBusy(false)}
 }
  return <section className="local-field-review" aria-labelledby="local-field-review-title">
  <header><div><h3 id="local-field-review-title">Review template fields</h3><p>{selectedMethod==='local'?'Local Detection keeps template content on this service.':'AI-assisted suggestions require review before use.'} Confirm or edit suggestions before using them.</p></div><span>{detection.detection_method==='ai'?'AI-assisted':'Local Detection'}</span></header>
  {showMethodSelector&&<fieldset className="local-detection-method" disabled={busy}><legend>Detection method</legend><label><input type="radio" name="field-detection-method" checked={selectedMethod==='local'} onChange={()=>changeMethod('local')}/> Local Detection <small>Default, on this service</small></label><label title={aiEnabled?'':'External AI processing is disabled for this organization.'}><input type="radio" name="field-detection-method" checked={selectedMethod==='ai'} disabled={!aiEnabled} onChange={()=>changeMethod('ai')}/> AI Detection <small>Optional, organization authorized</small></label>{!aiEnabled&&<p>AI Detection is unavailable because organization authorization is off.</p>}</fieldset>}
  {detection.ai_error&&<p role="status">{detection.ai_error}</p>}
  {!rows.length&&<p>No fillable fields were identified. Confirm if this template needs no fields, or add fields manually.</p>}
  {rows.map(row=><fieldset className="local-field-row" key={row.id} disabled={busy}><label><input type="checkbox" checked={row.include} onChange={e=>edit(row.id,{include:e.target.checked})}/> Use field</label><label>Field label<input value={row.label} onChange={e=>edit(row.id,{label:e.target.value})}/></label><label>Field key<input value={row.key} onChange={e=>edit(row.id,{key:e.target.value})}/></label><label>Type<select value={row.type} onChange={e=>edit(row.id,{type:e.target.value})}>{fieldTypes.map(type=><option key={type}>{type}</option>)}</select></label>{row.type==='select'&&<label>Options (one per line)<textarea value={row.options||''} onChange={e=>edit(row.id,{options:e.target.value})}/></label>}<label>Insertion location<select value={row.node} onChange={e=>{const node=Number(e.target.value),item=detection.source_nodes?.find(value=>value.node===node);edit(row.id,{node,offset:item?.length??0,removeStart:undefined,removeEnd:undefined})}}>{(detection.source_nodes||[]).map(item=><option key={item.node} value={item.node}>Paragraph {item.node+1}: {item.text.slice(0,70)||'(empty line)'}</option>)}</select></label><label><input type="checkbox" checked={row.required} onChange={e=>edit(row.id,{required:e.target.checked})}/> Required</label><button type="button" onClick={()=>setRows(old=>old.filter(item=>item.id!==row.id))}>Remove suggestion</button><small>{row.reason==='recognized_empty_label'?'Recognized empty label':'Manual review required'}</small></fieldset>)}
  <button type="button" disabled={busy} onClick={add}>Add field</button>{error&&<p role="alert">{error}</p>}
  <footer><button type="button" disabled={busy||!rows.some(row=>row.include)} onClick={()=>confirm(false)}>{busy?'Saving…':'Confirm fields'}</button><button type="button" disabled={busy} onClick={()=>confirm(true)}>Confirm no fillable fields</button></footer>
 </section>
}
