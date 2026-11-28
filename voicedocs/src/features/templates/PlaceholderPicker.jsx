import { useState } from 'react'

const sources = [
 ['client.full_name','Client name','text'],['client.phone_number','Phone number','text'],
 ['client.email','Email','text'],['client.date_of_birth','Date of birth','date'],
 ['client.address','Address','address'],['client.occupation','Occupation','text'],
 ['case.case_title','Case title','text'],['case.case_number','Case number','text'],
 ['case.court_name','Court name','text'],['case.filing_date','Filing date','date'],
 ['case.next_hearing_date','Next hearing date','date'],
]
const types=['text','textarea','date','integer','decimal','select','boolean','address']
const token=key=>'{{'+key+'}}'
export default function PlaceholderPicker({editor,fields,change,editable,busy}){
 const [source,setSource]=useState(sources[0][0])
 const [key,setKey]=useState(''),[label,setLabel]=useState(''),[type,setType]=useState('text')
 const [options,setOptions]=useState(''),[error,setError]=useState('')
 function insert(field){
   if(!editor||!editable||busy)return
   if(!fields.some(f=>f.key===field.key)){
     if(fields.length>=200){setError('Maximum 200 fields.');return}
     change([...fields,field])
   }
   editor.chain().focus().unsetAllMarks().insertContent({type:'text',text:token(field.key)}).run()
   setError('')
 }
 function addCustom(){
   const id=key.trim(),title=label.trim()
   if(!/^[a-z][a-z0-9_]{0,79}$/.test(id)||/aadhaar|aadhar|uidai/i.test(id)||!title||fields.some(f=>f.key==='details.'+id)){
     setError('Enter a unique valid field key and label. Aadhaar fields are not supported.');return
   }
   const values=options.split('\n').map(v=>v.trim()).filter(Boolean)
   if(type==='select'&&(!values.length||values.length>100||new Set(values).size!==values.length||values.some(v=>v.length>100))){
     setError('Enter unique options, one per line, up to 100 options.');return
   }
   insert({key:'details.'+id,label:title,field_type:type,required:false,sensitive:false,options:type==='select'?values.map(v=>({value:v,label:v})):[]})
 }
 return <section className="template-fields">
   <h3>Dynamic fields</h3>
   {editable&&<fieldset disabled={busy||!editor}>
     <label>Client or case field<select value={source} onChange={e=>setSource(e.target.value)}>{sources.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
     <button type="button" onClick={()=>{const [k,l,t]=sources.find(s=>s[0]===source);insert({key:k,label:l,field_type:t,required:false,sensitive:false,options:[]})}}>Insert field</button>
     <details><summary>Add custom case field</summary>
       <label>Field key<input maxLength={80} value={key} onChange={e=>setKey(e.target.value)} placeholder="material_facts"/></label>
       <label>Field label<input maxLength={200} value={label} onChange={e=>setLabel(e.target.value)}/></label>
       <label>Field type<select value={type} onChange={e=>setType(e.target.value)}>{types.map(t=><option key={t}>{t}</option>)}</select></label>
       {type==='select'&&<label>Options (one per line)<textarea value={options} onChange={e=>setOptions(e.target.value)}/></label>}
       <button type="button" onClick={addCustom}>Add and insert</button>
     </details>
   </fieldset>}
   {error&&<p role="alert">{error}</p>}
   {fields.map(f=><div className="template-field-row" key={f.key}>
     <strong>{f.label}</strong><code>{token(f.key)}</code><small>{f.field_type}</small>
     {editable?<><label><input type="checkbox" disabled={busy} checked={f.required} onChange={e=>change(fields.map(x=>x.key===f.key?{...x,required:e.target.checked}:x))}/> Required</label>
       <button type="button" disabled={busy} onClick={()=>insert(f)}>Insert again</button>
       <button type="button" disabled={busy} onClick={()=>{if(window.confirm('Remove this definition? Delete all matching placeholders from the document before saving.'))change(fields.filter(x=>x.key!==f.key))}}>Remove definition</button></>:<small>{f.required?'Required':'Optional'}</small>}
   </div>)}
 </section>
}
