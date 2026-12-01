import { SplitWorkspace, CompletionProgress, LanguageSelector, WorkspaceSteps, PopulatedFields } from '../../components/LegalWorkspace'
import { useEffect, useState, useRef } from 'react'
import InitialPaymentFields from '../payments/InitialPaymentFields'
import { initialPaymentPayload } from '../payments/paymentUtils'
import { isOrganizationAdmin } from '../current-user/isOrganizationAdmin'
import { can, members } from '../clients/clientsApi'
import { Loading, Pager } from '../clients/ClientControls'
import { getApiErrorMessage } from '../../lib/api'
import CaseClientSearch from './CaseClientSearch'
import { RecordForm } from '../clients/ClientControls'
import { clientFields } from '../clients/clientFields'
import { post, notify } from '../clients/clientsApi'
import { fetchLegalDocumentCatalog } from '../documents/documentsApi'
import { fetchUserPreferences } from '../current-user/preferencesApi'
import { createCaseWithTemplate } from '../templates/templatesApi'
import CaseTemplatePreview from './CaseTemplatePreview'
import MissingDetailsForm from './MissingDetailsForm'
import CaseTemplatePicker from './CaseTemplatePicker'
import { useCaseTemplatePreview } from './useCaseTemplatePreview'
import { useCaseTemplate } from './useCaseTemplate'
import '../../pages/cases.css'

const statuses={active:'Active',pending:'Pending',on_hold:'On hold',closed:'Closed'}
const types=['Civil','Criminal','Family','Divorce','Property dispute','Cheque bounce','Consumer','Labour','Corporate','Taxation','Constitutional','Other']
const fields=[['case_title','Case title','text',true],['case_type','Case type','text',true],['case_number','Case number'],['court_name','Court name'],['description','Description','textarea'],['status','Status','status',true],['filing_date','Filing date','date'],['next_hearing_date','Next hearing date','date']]


function LawyerPicker({selected,onChange,disabled}){
 const [search,setSearch]=useState(''),[page,setPage]=useState(1),[result,setResult]=useState({key:'',items:[],page:0,pagination:{},error:''}),[retry,setRetry]=useState(0)
 const key=JSON.stringify([search,retry])
 useEffect(()=>{let active=true;members(page,search).then(data=>{if(active)setResult({key,page,items:data.items,pagination:data.pagination,error:''})}).catch(e=>{if(active)setResult({key,page,items:[],pagination:{},error:getApiErrorMessage(e)})});return()=>{active=false}},[page,search,key])
 const loading=result.key!==key||result.page!==page,rows=loading?[]:result.items
 return <fieldset className="case-lawyer-picker" disabled={disabled}><legend>Select lawyers</legend><input className="case-lawyer-search" aria-label="Search lawyers" placeholder="Search by name or email" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/><div className="case-lawyer-options">{rows.map(u=>{const eligible=u.can_view_clients&&u.can_view_cases;return <label className="case-lawyer-choice" key={u.id}><input type="checkbox" disabled={!eligible||(!selected.some(x=>x.id===u.id)&&selected.length>=50)} checked={selected.some(x=>x.id===u.id)} onChange={e=>onChange(e.target.checked?[...selected,u]:selected.filter(x=>x.id!==u.id))}/><span className="case-choice-avatar">{(u.first_name||'?')[0]}{(u.last_name||'')[0]}</span><span className="case-choice-details"><strong>{u.first_name} {u.last_name}</strong><small>{u.role_name||'User'}</small>{!eligible&&<small className="case-choice-warning">Requires client and case viewing permissions</small>}</span></label>})}{loading&&<Loading/>}{!loading&&!rows.length&&!result.error&&<p>No matching lawyers.</p>}{!loading&&result.error&&<p role="alert">{result.error} <button type="button" onClick={()=>setRetry(v=>v+1)}>Retry</button></p>}</div>{!loading&&!result.error&&<div className="case-lawyer-pages"><Pager page={page} pagination={result.pagination} change={setPage}/></div>}<div className="case-selection-summary">{selected.length} selected{selected.length>0&&<span> · {selected.map(u=>u.first_name+' '+u.last_name).join(', ')}</span>}</div></fieldset>
}

export default function CaseCreationForm({user,close,saved,initialClient=null}){
 const [newClient,setNewClient]=useState(false)
 const [showLawyers,setShowLawyers]=useState(false),[customType,setCustomType]=useState(false)
 const [client,setClient]=useState(initialClient),[values,setValues]=useState({status:'pending'}),[lawyers,setLawyers]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const [catalog,setCatalog]=useState([]),[categoryError,setCategoryError]=useState(''),[catalogLoading,setCatalogLoading]=useState(true)
 const [language,setLanguage]=useState(null),[preference,setPreference]=useState({loading:true,language:'en',error:false})
 useEffect(()=>{let active=true;fetchUserPreferences().then(data=>{if(active)setPreference({loading:false,language:data.default_language||'en',error:false})}).catch(()=>{if(active)setPreference({loading:false,language:'en',error:true})});return()=>{active=false}},[])
 const documentLanguage=language??preference.language
 useEffect(()=>{let active=true;fetchLegalDocumentCatalog().then(c=>{if(active){setCatalog(c.categories||[]);setCatalogLoading(false)}}).catch(()=>{if(active){setCategoryError('Legal categories unavailable. You can still enter a custom case type.');setCatalogLoading(false)}});return()=>{active=false}},[])
 const category=catalog.find(c=>c.id===values.legal_category)
 const caseTypes=category?(category.document_types||[]):types.filter(t=>t!=='Other').map(t=>({id:t,label:t}))
 const selectedCaseType=customType?null:caseTypes.find(t=>t.label===values.case_type)
 const templateCaseType=category&&selectedCaseType?selectedCaseType.id:null
 const defaultTemplate=useCaseTemplate(values.legal_category,templateCaseType,documentLanguage,!preference.loading)
 const classificationKey=JSON.stringify([values.legal_category,templateCaseType,documentLanguage.trim().toLowerCase()])
 const [templateChoice,setTemplateChoice]=useState(null)
 const choice=templateChoice?.key===classificationKey?templateChoice.choice:null
 const selection=choice?.scope==='custom'?(choice.template&&choice.version?{template:choice.template,version:choice.version}:null):defaultTemplate.status==='ready'?defaultTemplate.selection:null
 const [detailValues,setDetailValues]=useState({})
 const detailKey=JSON.stringify([client?.id,selection?.version?.id])
 const preview=useCaseTemplatePreview(client?.id,values,selection,Boolean(templateCaseType&&can(user,'clients.view')),detailValues)
 const basicReady=Boolean(!busy&&!preference.loading&&!catalogLoading&&client?.id&&values.case_title?.trim()&&values.case_type?.trim())
 const previewReady=preview.status==='ready'&&Object.keys(preview.data.errors||{}).length===0
 const draftReady=basicReady&&Boolean(selection)&&previewReady
 const finalizeReady=draftReady&&preview.data.ready_to_finalize===true
 const plainReady=basicReady&&(!templateCaseType||(!selection&&choice?.scope!=='custom'&&defaultTemplate.status==='unavailable'))
 const pending=useRef(false)
 async function save(e){
  e.preventDefault()
  const mode=e.nativeEvent.submitter?.value
  if(pending.current)return
  if(!((mode==='draft'&&draftReady)||(mode==='finalize'&&finalizeReady)||(mode==='plain'&&plainReady))){setError('Complete the required information and select a creation action.');return}
  if(mode==='plain'&&templateCaseType&&!window.confirm('No published system template is available. Create the case without a primary template document?'))return
  pending.current=true;setBusy(true);setError('')
  try{
   const item=await createCaseWithTemplate(client.id,{...Object.fromEntries(fields.map(([k])=>[k,values[k]||null])),legal_category:values.legal_category||null,...(isOrganizationAdmin(user)?initialPaymentPayload(e.currentTarget):{}),initial_lawyer_ids:lawyers.map(u=>u.id),...(mode==='plain'?{}:{template:{template_id:selection.template.id,version_id:selection.version.id,document_language:selection.version.language_code,values:detailValues,mode}})})
   saved(item)
  }catch(err){setError(getApiErrorMessage(err)+' If the request timed out, check the case list before retrying.')}finally{pending.current=false;setBusy(false)}
 }
 return <><div className="cm-modal case-create-modal" inert={newClient ? true : undefined}><section className="legal-create-dialog" role="dialog" aria-modal="true" aria-label="Create case"><form onSubmit={save}><header className="case-heading"><div><h2>Create case</h2><p>{category?.label || "Case details"}{values.case_type ? " / "+values.case_type : ""}</p></div><button type="button" aria-label="Close" disabled={busy} onClick={()=>close()}>×</button></header><WorkspaceSteps basicReady={basicReady} templateReady={Boolean(selection)} previewReady={finalizeReady}/><SplitWorkspace showPreview={Boolean(selection&&can(user,'clients.view'))} preview={<CaseTemplatePreview preview={preview} language={selection?.version.language_code} disabled={busy}/>}><fieldset disabled={busy}><legend>Basic information</legend>{initialClient?<p>Client: {initialClient.first_name} {initialClient.last_name}</p>:<CaseClientSearch client={client} change={row=>{setDetailValues({});setClient(row)}} disabled={busy} create={can(user,"clients.create")?()=>setNewClient(true):null}/>}<label>Legal category<select disabled={catalogLoading} value={values.legal_category||''} onChange={e=>{setDetailValues({});setTemplateChoice(null);setCustomType(false);setValues({...values,legal_category:e.target.value,case_type:''})}}><option value="">General / Other</option>{catalog.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></label>{catalogLoading&&<Loading/>}{categoryError&&<small>{categoryError}</small>}<label className="case-type-label">Case type *<select required className="case-type-select" value={customType?'__custom__':values.case_type||''} onChange={e=>{const custom=e.target.value==='__custom__';setDetailValues({});setTemplateChoice(null);setCustomType(custom);setValues({...values,case_type:custom?'':e.target.value})}}><option value="">Select case type</option>{caseTypes.map(t=><option key={t.id} value={t.label}>{t.label}</option>)}<option value="__custom__">Other / Custom case type</option></select></label>{customType&&<label>Custom case type *<input required maxLength={100} value={values.case_type||''} onChange={e=>setValues({...values,case_type:e.target.value})} placeholder="Enter case type"/></label>}<label htmlFor="case-language">Document language</label><LanguageSelector id="case-language" value={documentLanguage} onChange={value=>{setDetailValues({});setTemplateChoice(null);setLanguage(value)}} disabled={preference.loading||busy}/>{preference.loading&&<small>Loading preferred language…</small>}{preference.error&&<small>Preference unavailable. English is the fallback.</small>}{templateCaseType&&<small>Template category: {category.label} · {selectedCaseType.label}</small>}<label>Case title *<input required maxLength={255} value={values.case_title||''} onChange={e=>setValues({...values,case_title:e.target.value})} placeholder="Enter case title"/></label><label>Status<select value={values.status} onChange={e=>setValues({...values,status:e.target.value})}>{Object.entries(statuses).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><details className="case-extra"><summary>Additional details (optional)</summary>{fields.filter(([k])=>!['case_title','case_type','status'].includes(k)).map(([k,label,type])=><label key={k}>{label}{type==='textarea'?<textarea value={values[k]||''} onChange={e=>setValues({...values,[k]:e.target.value})}/>:<input type={type||'text'} value={values[k]||''} onChange={e=>setValues({...values,[k]:e.target.value})}/>}</label>)}</details></fieldset>{templateCaseType&&!preference.loading&&documentLanguage.trim().length<=35&&/^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/.test(documentLanguage.trim().toLowerCase())&&<CaseTemplatePicker key={classificationKey} category={values.legal_category} caseType={templateCaseType} language={documentLanguage} defaultTemplate={defaultTemplate} choice={choice} onChoice={next=>{setDetailValues({});setTemplateChoice({key:classificationKey,choice:next})}} disabled={busy}/>}{selection&&<section className="cm-panel" aria-label="Template information"><h3>Document information</h3>{!can(user,'clients.view')?<p>Client viewing permission is required.</p>:preview.status==='idle'?<p>Select a client and enter the case title to populate information.</p>:preview.status==='loading'?<><Loading/><p role="status">{preview.preparing?'Identifying template fields…':'Populating document…'}</p></>:preview.status==='error'?<><p role="alert">{preview.error}</p><button type="button" disabled={busy} onClick={preview.retry}>Retry</button></>:<><CompletionProgress data={preview.data}/><PopulatedFields data={preview.data}/><p>{preview.data.missing_required_count} required and {preview.data.missing_optional_count} optional fields missing.</p><MissingDetailsForm key={detailKey} schema={preview.data.field_schema??selection.version.field_schema} preview={preview.data} details={detailValues} caseValues={values} canUpdateClient={can(user,'clients.update')} disabled={busy} onApply={(next,caseUpdates)=>{setDetailValues(next);setValues(old=>({...old,...caseUpdates}))}}/></>}</section>}{isOrganizationAdmin(user)&&<InitialPaymentFields caseLevel disabled={busy}/>}{can(user,'clients.assign')&&<><button type="button" className="case-secondary" onClick={()=>setShowLawyers(v=>!v)} aria-expanded={showLawyers}>{showLawyers?'Hide lawyer selection':'Assign lawyers (optional)'} · {lawyers.length} selected</button>{showLawyers&&<LawyerPicker selected={lawyers} onChange={setLawyers} disabled={busy}/>}</>} {selection&&<p>Apply any missing information before saving. Drafts may have missing required fields; finalization requires a valid preview.</p>}{error&&<p role="alert">{error}</p>}</SplitWorkspace><div className="legal-workspace-footer">{selection&&preview.status==='ready'&&<p className={preview.data.ready_to_finalize?'legal-auto-label':'legal-missing'}>{preview.data.ready_to_finalize?'Required information complete':preview.data.missing_required_count+' required fields remaining'}</p>}{selection?<><button type="submit" value="draft" disabled={!draftReady}>{busy?'Saving…':'Save as draft'}</button><button type="submit" value="finalize" className="primary-button" disabled={!finalizeReady}>Create finalized case</button></>:<button type="submit" value="plain" className="primary-button" disabled={!plainReady}>{busy?'Saving…':templateCaseType?'Create without template':'Create case'}</button>}<button type="button" disabled={busy} onClick={()=>close()}>{'Cancel'}</button></div></form></section></div>{newClient&&<RecordForm title="Create New Client" fields={clientFields} initial={{}} initialPayments={isOrganizationAdmin(user)} close={()=>setNewClient(false)} submit={async payload=>{const row=await post('/clients/',payload);setDetailValues({});setClient(row);notify('success','Client saved')}}/>}</>
}

