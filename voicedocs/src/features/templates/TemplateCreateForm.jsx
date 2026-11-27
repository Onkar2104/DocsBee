import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchLegalDocumentCatalog } from '../documents/documentsApi'
import { getApiErrorMessage } from '../../lib/api'
import { createTemplate } from './templatesApi'

const supporting = [['affidavit','Affidavit'],['legal-notice','Legal Notice'],['written-statement','Written Statement'],['evidence-list','Evidence List'],['supporting-application','Supporting Application']]
const escapeHtml = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')

export default function TemplateCreateForm() {
  const navigate = useNavigate()
  const [catalog,setCatalog] = useState(null)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const pending = useRef(false)
  const [form,setForm] = useState({name:'',legal_category:'',case_type:'',template_kind:'primary',document_type:'',language_code:'en',body:''})
  useEffect(()=>{
    let active=true
    fetchLegalDocumentCatalog().then(data=>{if(active)setCatalog(data.categories||[])})
      .catch(()=>{if(active)setError('Unable to load legal categories. Reload to retry.')})
    return ()=>{active=false}
  },[])
  const types=catalog?.find(c=>c.id===form.legal_category)?.document_types||[]
  const set=(key,value)=>setForm(old=>({...old,[key]:value,
    ...(key==='legal_category'?{case_type:'',document_type:''}:{}),
    ...(key==='case_type'||key==='template_kind'?{document_type:''}:{})}))
  async function save(event){
    event.preventDefault()
    if(pending.current)return
    const name=form.name.trim(),body=form.body.trim(),language=form.language_code.trim().toLowerCase()
    const documentType=form.template_kind==='primary'?form.case_type:form.document_type
    if(!name||!body||!types.some(t=>t.id===form.case_type)||!documentType||!/^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/.test(language)){
      setError('Complete all required fields and enter a valid language code.');return
    }
    if(/[{}]/.test(name+body)){setError('Add dynamic placeholders in the template editor after creating the draft.');return}
    const content='<h1>'+escapeHtml(name)+'</h1>'+body.split(/\r?\n/).filter(line=>line.trim()).map(line=>'<p>'+escapeHtml(line)+'</p>').join('')
    if(content.length>200000){setError('Draft content is too long.');return}
    pending.current=true;setBusy(true);setError('')
    try{
      const result=await createTemplate({name,jurisdiction:'IN',legal_category:form.legal_category,case_type:form.case_type,template_kind:form.template_kind,document_type:documentType,version:{language_code:language,content_html:content,field_schema:{schema_version:1,fields:[]}}})
      navigate('/templates/'+encodeURIComponent(result.template.id)+'/edit',{replace:true})
    }catch(err){setError(getApiErrorMessage(err))}
    finally{pending.current=false;setBusy(false)}
  }
  return <form className="cm-panel template-create-form" onSubmit={save}>
    <p>Create an unpublished draft for your organization. Legal review is required before publication.</p>
    <fieldset disabled={busy||!catalog}>
      <label>Template name *<input required maxLength={255} value={form.name} onChange={e=>set('name',e.target.value)}/></label>
      <label>Legal category *<select required value={form.legal_category} onChange={e=>set('legal_category',e.target.value)}><option value="">Select category</option>{catalog?.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
      <label>Case type *<select required value={form.case_type} onChange={e=>set('case_type',e.target.value)}><option value="">Select case type</option>{types.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
      <label>Template type<select value={form.template_kind} onChange={e=>set('template_kind',e.target.value)}><option value="primary">Primary</option><option value="supporting">Supporting</option></select></label>
      {form.template_kind==='supporting'?<label>Supporting document *<select required value={form.document_type} onChange={e=>set('document_type',e.target.value)}><option value="">Select document type</option>{supporting.filter(([id])=>id!==form.case_type).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>:<p>Primary document type matches the selected case type.</p>}
      <label>Language code *<input required maxLength={35} value={form.language_code} onChange={e=>set('language_code',e.target.value)} placeholder="en, mr, hi"/></label>
      <label>Initial draft content *<textarea required rows={10} maxLength={100000} value={form.body} onChange={e=>set('body',e.target.value)} placeholder="Enter reusable wording without actual client information."/></label>
      <small>Dynamic placeholders can be added in the template editor.</small>
      <button className="primary-button" disabled={busy} type="submit">{busy?'Creating draft…':'Create draft'}</button>
    </fieldset>
    {!catalog&&!error&&<p role="status">Loading legal categories…</p>}
    {error&&<p role="alert">{error}</p>}
  </form>
}
