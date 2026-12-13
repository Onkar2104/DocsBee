import { useState, useRef } from 'react'
import { buildReviewRows } from './templateFieldReviewUtils.js'
import { getApiErrorMessage } from '../../lib/api'

export default function TemplateFieldReview({data,confirm,detect,disabled=false}){
 const [rows,setRows]=useState(()=>buildReviewRows(data))
 const [empty,setEmpty]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const pending=useRef(false)
 const selected=rows.filter(r=>r.selected)
 function change(i,patch){setRows(old=>old.map((r,j)=>i===j?{...r,...patch}:r));setEmpty(false)}
 async function submit(){
  if(pending.current||disabled||(!selected.length&&!empty))return
  pending.current=true;setBusy(true);setError('')
  try{
   const fields=new Map(),insertions=[]
   for(const r of selected){
    const field={key:r.key.trim(),label:r.label.trim(),field_type:r.field_type,required:r.required,sensitive:Boolean(r.sensitive),options:r.options||[]}
    if(!field.label||!field.key)throw new Error('Enter a field name and key.')
    if(fields.has(field.key)&&JSON.stringify(fields.get(field.key))!==JSON.stringify(field))throw new Error('Repeated field keys must use the same definition.')
    fields.set(field.key,field)
    const offset=r.insertion_offset??r.end
    insertions.push({node:r.node,offset,key:field.key,...(r.remove_start!=null&&r.remove_end!=null?{remove_start:r.remove_start,remove_end:r.remove_end}:{})})
   }
   const locations=new Set()
   for(const insertion of insertions){const location=JSON.stringify([insertion.node,insertion.offset]);if(locations.has(location))throw new Error('Select only one field per insertion location.');locations.add(location)}
   await confirm({template_id:data.template_id,version_id:data.version_id,source_hash:data.source_hash,field_schema:{schema_version:1,fields:[...fields.values()]},insertions,confirm_no_fields:!selected.length&&empty})
  }catch(e){setError(getApiErrorMessage(e)||e.message)}finally{pending.current=false;setBusy(false)}
 }
 return <section className="cm-panel"><h3>Identify template fields</h3><p>Review the reusable field definitions before generating a case document. Changes apply to this template version.</p>{data.ai_error&&<p role="alert">{data.ai_error}</p>}<fieldset disabled={busy||disabled}><button type="button" onClick={()=>detect('local')}>Local Detection</button> <button type="button" onClick={()=>detect('ai')}>AI Detection</button>{rows.map((r,i)=><div key={i} className="cm-panel"><label><input type="checkbox" checked={r.selected} onChange={e=>change(i,{selected:e.target.checked})}/> Include field</label><p>{r.source_text}</p><label>Field name<input value={r.label} onChange={e=>change(i,{label:e.target.value})}/></label><label>Field key<input value={r.key} onChange={e=>change(i,{key:e.target.value})}/></label><label>Field type<select value={r.field_type} onChange={e=>change(i,{field_type:e.target.value,options:e.target.value==='select'?r.options:[]})}>{['text','textarea','date','integer','decimal','boolean','address',...(r.options?.length?['select']:[])].map(t=><option key={t}>{t}</option>)}</select></label><label><input type="checkbox" checked={r.required} onChange={e=>change(i,{required:e.target.checked})}/> Required</label></div>)}{!selected.length&&<label><input type="checkbox" checked={empty} onChange={e=>setEmpty(e.target.checked)}/> Confirm this template has no fillable fields</label>}<button type="button" className="primary-button" disabled={!selected.length&&!empty} onClick={submit}>{busy?'Confirming…':'Confirm fields'}</button></fieldset>{error&&<p role="alert">{error}</p>}</section>
}
