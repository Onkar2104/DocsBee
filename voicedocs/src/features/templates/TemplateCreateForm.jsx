import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronRight, FileText } from 'lucide-react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { fetchLegalDocumentCatalog } from '../documents/documentsApi'
import { getApiErrorMessage, getApiFieldErrors } from '../../lib/api'
import { createTemplate } from './templatesApi'
import { fieldErrorProps, focusField } from '../../lib/formValidation'
import '../../components/forms/validation.css'
import { SUPPORTED_LANGUAGES } from '../current-user/languages'

const supporting = [['affidavit','Affidavit'],['legal-notice','Legal Notice'],['written-statement','Written Statement'],['evidence-list','Evidence List'],['supporting-application','Supporting Application']]
const escapeHtml = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')

export default function TemplateCreateForm({backTo='/templates'}) {
  const navigate = useNavigate()
  const location = useLocation()
  const [catalog,setCatalog] = useState(null)
  const [error,setError] = useState('')
  const [fieldErrors,setFieldErrors]=useState({})
  const formRef=useRef(null)
  const [busy,setBusy] = useState(false)
  const pending = useRef(false)
  const [form,setForm] = useState({name:'',legal_category:'',case_type:'',template_kind:'primary',document_type:'',language_code:'en'})
  useEffect(()=>{
    let active=true
    fetchLegalDocumentCatalog().then(data=>{if(active)setCatalog(data.categories||[])})
      .catch(()=>{if(active)setError('Unable to load legal categories. Reload to retry.')})
    return ()=>{active=false}
  },[])
  const types=catalog?.find(c=>c.id===form.legal_category)?.document_types||[]
  function validate(next){
    const issues={}
    if(!next.name.trim())issues.name='Template name is required.'
    else if(next.name.trim().length>255)issues.name='Template name cannot exceed 255 characters.'
    else if(/[{}]/.test(next.name))issues.name='Template name cannot contain braces.'
    if(!catalog?.some(c=>c.id===next.legal_category))issues.legal_category='Select a legal category.'
    if(!catalog?.find(c=>c.id===next.legal_category)?.document_types?.some(t=>t.id===next.case_type))issues.case_type='Select a case type.'
    if(next.template_kind==='supporting'&&!next.document_type)issues.document_type='Select a supporting document type.'
    if(!SUPPORTED_LANGUAGES.some(item=>item.value===next.language_code.trim().toLowerCase()))issues.language_code='Select a supported language.'
    return issues
  }
  function set(key,value){
    const next={...form,[key]:value,...(key==='legal_category'?{case_type:'',document_type:''}:{}),...(key==='case_type'||key==='template_kind'?{document_type:''}:{})}
    setForm(next)
    setFieldErrors(old=>Object.fromEntries(Object.keys(old).map(k=>[k,validate(next)[k]])))
  }
  function props(key){return {...fieldErrorProps(key,fieldErrors),'data-validation-field':key,onBlur:()=>setFieldErrors(old=>({...old,[key]:validate(form)[key]}))}}
  function feedback(key){return fieldErrors[key]&&<small className="validation-field-error" id={'validation-'+key} role="alert">{fieldErrors[key]}</small>}
  async function save(event){
    event.preventDefault()
    if(pending.current)return
    const name=form.name.trim(),language=form.language_code.trim().toLowerCase()
    const documentType=form.template_kind==='primary'?form.case_type:form.document_type
    const issues=validate(form)
    setFieldErrors(issues);setError('')
    if(Object.keys(issues).length){requestAnimationFrame(()=>focusField(formRef.current,Object.keys(issues)[0]));return}
    const content='<h1>'+escapeHtml(name)+'</h1>'
    pending.current=true;setBusy(true);setError('')
    try{
      const result=await createTemplate({name,jurisdiction:'IN',legal_category:form.legal_category,case_type:form.case_type,template_kind:form.template_kind,document_type:documentType,version:{language_code:language,content_html:content,field_schema:{schema_version:1,fields:[]}}})
      navigate('/templates/'+encodeURIComponent(result.template.id)+'/edit',{replace:true,state:location.state})
    }catch(err){
      const apiErrors=getApiFieldErrors(err)
      const mapped={...apiErrors,...(apiErrors['version.language_code']?{language_code:apiErrors['version.language_code']}: {})}
      setFieldErrors(mapped);setError(getApiErrorMessage(err))
      requestAnimationFrame(()=>focusField(formRef.current,Object.keys(mapped).find(key=>Object.hasOwn(form,key))))
    }
    finally{pending.current=false;setBusy(false)}
  }
  const dirty=Boolean(form.name||form.legal_category||form.case_type||form.template_kind!=='primary'||form.language_code!=='en')
  useEffect(()=>{
    if(!dirty&&!busy)return
    const warn=e=>{e.preventDefault();e.returnValue=''}
    const guard=e=>{
      const link=e.target instanceof Element?e.target.closest('a[href]'):null
      if(!link||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||link.target==='_blank'||link.hasAttribute('download'))return
      if(busy||!window.confirm('Leave template creation? Unsaved information will be discarded.')){e.preventDefault();e.stopPropagation()}
    }
    const backGuard=e=>{if(busy||!window.confirm('Leave template creation? Unsaved information will be discarded.'))e.preventDefault()}
    window.addEventListener('docsbee:page-back',backGuard)
    window.addEventListener('beforeunload',warn);document.addEventListener('click',guard,true)
    return()=>{window.removeEventListener('docsbee:page-back',backGuard);window.removeEventListener('beforeunload',warn);document.removeEventListener('click',guard,true)}
  },[dirty,busy])
  return <div className="vt-create">
    <header className="vt-heading"><h1>Create template</h1><p>Create a reusable organization template for your legal cases.</p></header>
    <nav className="vt-steps" aria-label="Creation progress"><span aria-current="step"><b>1</b> Template details</span><ChevronRight size={17}/><span><b>2</b> Document workspace</span></nav>
    <form ref={formRef} noValidate className="template-create-form vt-create-form" onSubmit={save}>
      <div className="vt-create-grid"><section className="vt-form-card"><h2>Template information</h2><p className="vt-muted">Fields marked * are required.</p>
      <fieldset disabled={busy||!catalog}>
        <label className="vt-wide">Template name *<input required maxLength={255} placeholder="e.g. Property dispute petition" {...props("name")} value={form.name} onChange={e=>set('name',e.target.value)}/>{feedback("name")}</label>
        <label>Legal category *<select required {...props("legal_category")} value={form.legal_category} onChange={e=>set('legal_category',e.target.value)}><option value="">Select category</option>{catalog?.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select>{feedback("legal_category")}</label>
        <label>Case type *<select required {...props("case_type")} value={form.case_type} onChange={e=>set('case_type',e.target.value)}><option value="">Select case type</option>{types.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select>{feedback("case_type")}</label>
        <div className="vt-wide"><span className="vt-field-label">Template type</span><div className="vt-kind-options">{[['primary','Primary','Main legal document for a case.'],['supporting','Supporting','Additional document for a case.']].map(([value,label,description])=><label key={value}><span><input type="radio" name="template_kind" value={value} checked={form.template_kind===value} onChange={()=>set('template_kind',value)}/> <strong>{label}</strong></span><small>{description}</small></label>)}</div></div>
        {form.template_kind==='supporting'?<label className="vt-wide">Supporting document *<select required {...props("document_type")} value={form.document_type} onChange={e=>set('document_type',e.target.value)}><option value="">Select document type</option>{supporting.filter(([id])=>id!==form.case_type).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select>{feedback("document_type")}</label>:<p className="vt-note vt-wide">Primary document type matches the selected case type.</p>}
        <label>Language *<select required {...props("language_code")} value={form.language_code} onChange={e=>set('language_code',e.target.value)}>{SUPPORTED_LANGUAGES.map(({value,label})=><option key={value} value={value}>{label}</option>)}</select>{feedback("language_code")}</label>
        <label>Jurisdiction<input value="India" readOnly aria-readonly="true"/></label>
      </fieldset>
      {!catalog&&!error&&<p role="status">Loading legal categories…</p>}
      {error&&<p role="alert">{error}</p>}
      </section><aside><section className="vt-form-card"><h2>Template summary</h2><h3>{form.name.trim()||'Untitled template'}</h3><div className="vt-summary-tags"><span className="vt-status vt-blue">Organization</span><span className="vt-status" data-status="draft">Draft</span></div><dl className="vt-info-list">{[['Category',catalog?.find(c=>c.id===form.legal_category)?.label],['Case type',types.find(t=>t.id===form.case_type)?.label],['Type',form.template_kind==='primary'?'Primary':'Supporting'],['Document type',form.template_kind==='primary'?types.find(t=>t.id===form.case_type)?.label:supporting.find(([id])=>id===form.document_type)?.[1]],['Language',SUPPORTED_LANGUAGES.find(item=>item.value===form.language_code)?.label]].map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value||'Not selected'}</dd></div>)}</dl></section><div className="vt-note"><FileText size={18}/><div><strong>What happens next?</strong><p>An editable draft opens in the document workspace. Write or dictate your content, format it and save when ready.</p></div></div></aside></div>
      <footer className="vt-create-footer"><span className="vt-muted">Step 1 of 2</span><div className="vt-tools"><Link className="vt-secondary" to={backTo} aria-disabled={busy}>Cancel</Link><button className="primary-button" disabled={busy||!catalog} type="submit">{busy?'Opening workspace…':'Continue to workspace'} <ArrowRight size={16}/></button></div></footer>
    </form>
  </div>
}

