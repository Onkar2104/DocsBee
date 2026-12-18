import { SplitWorkspace, CompletionProgress, LanguageSelector, WorkspaceSteps, PopulatedFields } from '../../components/LegalWorkspace'
import { useCallback, useEffect, useState, useRef } from 'react'
import { FileText, ChevronRight, CheckCircle, Circle, X } from 'lucide-react'
import InitialPaymentFields from '../payments/InitialPaymentFields'
import { initialPaymentPayload, hasPaymentInput, validatePaymentFields } from '../payments/paymentUtils'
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
import { createCaseWithTemplate, formatCaseDraft } from '../templates/templatesApi'
import { useBlocker } from 'react-router-dom'
import AIContentWarning from '../../components/formatting/AIContentWarning'
import VoiceDictation from '../../components/VoiceDictation'
import RichTextEditor from '../../components/RichTextEditor'
import CaseTemplatePreview from './CaseTemplatePreview'
import MissingDetailsForm from './MissingDetailsForm'
import CaseTemplatePicker from './CaseTemplatePicker'
import CaseTemplateDropdown from './CaseTemplateDropdown'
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

export default function CaseCreationForm({user,close,saved,initialClient=null,fullPage=false}){
 const [newClient,setNewClient]=useState(false),[wizardStep,setWizardStep]=useState(initialClient?2:1),[fieldErrors,setFieldErrors]=useState({}),[paymentErrors,setPaymentErrors]=useState({}),[clientError,setClientError]=useState(''),[templateSearch,setTemplateSearch]=useState(''),[templateScope,setTemplateScope]=useState(''),[templatePage,setTemplatePage]=useState(1),[templateRows,setTemplateRows]=useState(null),[showTemplatePreview,setShowTemplatePreview]=useState(true)
 const draftEditor=useRef(null)
 const [voiceActive,setVoiceActive]=useState(false)
 function insertDraftTranscript(phrase){if(phrase?.trim())draftEditor.current?.chain().focus().insertContent({type:'text',text:phrase.trim()+' '}).run()}
 const [documentOption,setDocumentOption]=useState('none')
 const [formattedDraft,setFormattedDraft]=useState(''),[verifiedDraft,setVerifiedDraft]=useState(''),[draftTab,setDraftTab]=useState('original'),[formattingDraft,setFormattingDraft]=useState(false)
 const formattingPending=useRef(false),allowNavigation=useRef(false)
 const [draftTitle,setDraftTitle]=useState(null),[draftContent,setDraftContent]=useState('')
 const [templateListOpen,setTemplateListOpen]=useState(false)
 const templateRequest=useRef(0)
 const wizardScroll=useRef(null)
 const [templatePicking,setTemplatePicking]=useState(false),[templateRetry,setTemplateRetry]=useState(0)
 const openTemplateList=useCallback(next=>{
   if(!next){templateRequest.current++;setTemplatePicking(false)}
   setTemplateListOpen(next)
 },[])
 const [previewSize,setPreviewSize]=useState(()=>{try{const p=JSON.parse(localStorage.getItem('docsbee.casePreviewSize')||'null');return {width:Math.max(30,Math.min(75,Number(p?.width)||55)),height:Math.max(200,Math.min(1000,Number(p?.height)||360))}}catch{return {width:55,height:360}}})
 function resizePreview(e,axis){
   if(e.button!==0)return
   e.preventDefault()
   const edge=e.currentTarget,grid=edge.closest('.v6-template-step'),rect=grid.getBoundingClientRect(),x=e.clientX,y=e.clientY,initial=previewSize
   edge.setPointerCapture(e.pointerId)
   let next=initial
   const move=event=>{next={width:axis==='height'?initial.width:Math.max(30,Math.min(75,initial.width+(x-event.clientX)*100/rect.width)),height:axis==='width'?initial.height:Math.max(200,Math.min(1000,initial.height+event.clientY-y))};setPreviewSize(next)}
   const finish=()=>{edge.removeEventListener('pointermove',move);edge.removeEventListener('lostpointercapture',finish);try{localStorage.setItem('docsbee.casePreviewSize',JSON.stringify(next))}catch{/* storage optional */}}
   edge.addEventListener('pointermove',move);edge.addEventListener('lostpointercapture',finish)
 }
 function resetPreviewSize(){const next={width:55,height:360};setPreviewSize(next);try{localStorage.setItem('docsbee.casePreviewSize',JSON.stringify(next))}catch{/* storage optional */}}
 const extraDialog=useRef(null)
 const [showLawyers,setShowLawyers]=useState(false),[customType,setCustomType]=useState(false)
 const [client,setClient]=useState(initialClient),[values,setValues]=useState({status:'active'}),[lawyers,setLawyers]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const draftName=draftTitle??(values.case_title?values.case_title.slice(0,247)+' - Draft':'')
 const hasDraftText=html=>{const body=new DOMParser().parseFromString(html,'text/html').body;body.querySelectorAll('script,style,iframe,object,embed,svg,math').forEach(node=>node.remove());return Boolean(body.textContent.replace(/[\u200b\ufeff\u2060]/g,'').trim())}
 const canDraft=can(user,'clients.view')&&can(user,'cases.view')
 const draftValid=Boolean(canDraft&&draftName.trim()&&draftName.trim().length<=255&&draftContent.length<=300000&&hasDraftText(draftContent))
 const draftVerified=!formattedDraft||(verifiedDraft===formattedDraft&&formattedDraft.length<=300000&&hasDraftText(formattedDraft))
 const draftDirty=Boolean(draftTitle||hasDraftText(draftContent)||formattedDraft)
 const draftLocked=busy||formattingDraft||voiceActive
 function clearDraft(){setDraftTitle(null);setDraftContent('');setFormattedDraft('');setVerifiedDraft('');setDraftTab('original')}
 function changeDraftContent(html){setDraftContent(html);setFormattedDraft('');setVerifiedDraft('')}
 function chooseDocumentOption(option){
   if(documentOption===option)return
   if(documentOption==='draft'&&draftDirty&&!window.confirm('Discard the unsaved case draft and switch document options?'))return
   if(documentOption==='draft')clearDraft()
   openTemplateList(false);setDocumentOption(option);setError('')
 }
 async function formatDraft(){
   if(!draftValid||formattingPending.current||draftLocked)return
   if(!window.confirm('Format this draft using AI? Its text will be sent to the external AI processing service. Nothing will be saved yet.'))return
   formattingPending.current=true;setFormattingDraft(true);setError('')
   try{
     const result=await formatCaseDraft(client.id,{title:draftName.trim(),content:draftContent})
     if(!result.content_html||!hasDraftText(result.content_html))throw new Error('Empty formatting result')
     setFormattedDraft(result.content_html);setVerifiedDraft('');setDraftTab('formatted')
   }catch(err){setError(getApiErrorMessage(err))}
   finally{formattingPending.current=false;setFormattingDraft(false)}
 }
 function validateDraft(){
   if(!draftValid){setError('Enter a document title and content (up to 300,000 HTML characters).');return false}
   if(!/^[a-zA-Z]{2,8}(-[a-zA-Z0-9]{1,8})*$/.test(documentLanguage)){setError('Choose a valid document language.');return false}
   if(!draftVerified){setError('Review and verify the formatted draft before creating the case, or discard the formatted version.');setDraftTab('formatted');return false}
   return true
 }
 const [catalog,setCatalog]=useState([]),[categoryError,setCategoryError]=useState(''),[catalogLoading,setCatalogLoading]=useState(true)
 const [language,setLanguage]=useState(null),[preference,setPreference]=useState({loading:true,language:'en',error:false})
 useEffect(()=>{let active=true;fetchUserPreferences().then(data=>{if(active)setPreference({loading:false,language:data.default_language||'en',error:false})}).catch(()=>{if(active)setPreference({loading:false,language:'en',error:true})});return()=>{active=false}},[])
 const documentLanguage=language??preference.language
 useEffect(()=>{let active=true;fetchLegalDocumentCatalog().then(c=>{if(active){setCatalog(c.categories||[]);setCatalogLoading(false)}}).catch(()=>{if(active){setCategoryError('Legal categories unavailable. You can still enter a custom case type.');setCatalogLoading(false)}});return()=>{active=false}},[])
 const category=catalog.find(c=>c.id===values.legal_category)
 const caseTypes=category?(category.document_types||[]):types.filter(t=>t!=='Other').map(t=>({id:t,label:t}))
 const selectedCaseType=customType?null:caseTypes.find(t=>t.label===values.case_type)
 const templateCaseType=category&&selectedCaseType?selectedCaseType.id:null
 const defaultTemplate=useCaseTemplate(values.legal_category,templateCaseType,documentLanguage,!preference.loading&&!fullPage)
 const classificationKey=JSON.stringify([values.legal_category,templateCaseType,documentLanguage.trim().toLowerCase()])
 const [templateChoice,setTemplateChoice]=useState(null)
 const choice=templateChoice?.choice||null
 const selection=fullPage&&documentOption!=='template'?null:choice?.template&&choice?.version?{template:choice.template,version:choice.version}:!fullPage&&defaultTemplate.status==='ready'?defaultTemplate.selection:null
 const [detailValues,setDetailValues]=useState({})
 const preview=useCaseTemplatePreview(client?.id,values,selection,Boolean(selection&&can(user,'clients.view')),detailValues)
 const basicReady=Boolean(!busy&&!preference.loading&&!catalogLoading&&client?.id&&values.case_title?.trim()&&values.case_type?.trim())
 const previewReady=preview.status==='ready'&&Object.keys(preview.data.errors||{}).length===0
 const draftReady=basicReady&&Boolean(selection)&&previewReady
 const finalizeReady=draftReady&&preview.data.ready_to_finalize===true
 const plainReady=basicReady
 const pending=useRef(false)
 async function save(e){
  e.preventDefault()
  const mode=e.nativeEvent.submitter?.value
  if(pending.current||templatePicking||voiceActive||formattingPending.current)return
  if(fullPage&&(wizardStep<3||!['plain','payment'].includes(mode)))return
  if(fullPage&&documentOption==='draft'&&!validateDraft()){setWizardStep(3);return}
  if(fullPage&&documentOption==='template'&&!selection){setError('Select a template or another document option.');setWizardStep(3);return}
  if(selection&&!previewReady){setError('Complete template field review and preview before creating the case.');if(fullPage)setWizardStep(3);return}
  if(fullPage&&selection&&(selection.template.legal_category!==values.legal_category||selection.template.case_type!==templateCaseType)){setWizardStep(3);setError('The selected template does not match this case. Change or remove the template before creating the case.');return}
   if(fullPage){if(!client?.id){setClientError('Please select a client to continue.');setWizardStep(1);return}if(!validateCaseInformation()){setWizardStep(2);return}}else if(!plainReady){setError('Complete the required information before creating the case.');return}
  pending.current=true;setBusy(true);setError('')
  try{
   if(mode==='plain'&&wizardStep===4&&isOrganizationAdmin(user)&&hasPaymentInput(e.currentTarget)&&!window.confirm('Skip payment details and discard the financial information entered?'))return
   if(mode==='payment'&&wizardStep===4&&isOrganizationAdmin(user)){const paymentError=validatePaymentFields(e.currentTarget);if(paymentError){setPaymentErrors({[paymentError.field]:paymentError.message});setError(paymentError.message);return}setPaymentErrors({})}
   const item=await createCaseWithTemplate(client.id,{...Object.fromEntries(fields.map(([k])=>[k,values[k]||null])),legal_category:values.legal_category||null,...(wizardStep===4&&isOrganizationAdmin(user)&&mode==='payment'?initialPaymentPayload(e.currentTarget,{alwaysOpen:true}):{}),initial_lawyer_ids:lawyers.map(u=>u.id),...(fullPage&&documentOption==='draft'?{draft:{title:draftName.trim(),content:draftContent,document_language:documentLanguage,...(formattedDraft?{formatted_content:formattedDraft,formatted_verified:verifiedDraft===formattedDraft}:{})}}:{}),...(selection?{template:{template_id:selection.template.id,version_id:selection.version.id,document_language:selection.version.language_code,values:detailValues,mode:'draft'}}:{})})
   allowNavigation.current=true; saved(item)
  }catch(err){const message=getApiErrorMessage(err);const detail=err.response?.data?.detail;if(fullPage&&err.response?.status===422&&Array.isArray(detail)){const text=JSON.stringify(detail.map(issue=>issue.loc||[])).toLowerCase();if(detail.some(issue=>issue.loc?.includes('draft'))){setWizardStep(3);setError('Check the draft title, content, language and verification.')}else if(text.includes('client')){setWizardStep(1);setClientError('The selected client is no longer available. Select an accessible client.')}else if(text.includes('template_id')||text.includes('template')){setWizardStep(3);setError('The selected template is no longer eligible for this case. Change or remove the template and try again.')}else if(text.includes('case_title')||text.includes('case_type')||text.includes('filing_date')||text.includes('hearing')){setWizardStep(2);setFieldErrors({case_title:text.includes('case_title')?'Check the case title.':'',case_type:text.includes('case_type')?'Check the case type.':'',filing_date:text.includes('filing_date')?'Check the filing date.':'',next_hearing_date:text.includes('hearing')?'Next hearing date cannot precede filing date.':''})}else setError(message)}else setError(message+' If the request timed out, check the case list before retrying.')}finally{pending.current=false;setBusy(false)}
 }
 function clearPaymentError(field){setPaymentErrors(old=>({...old,[field]:undefined}));setError('')}
 useEffect(()=>{
   if(!fullPage)return
   const guard=event=>{if(busy||voiceActive||formattingDraft||(!draftDirty&&(client||Object.keys(values).some(key=>key!=='status'&&values[key])||lawyers.length)&&!window.confirm('Leave case creation? Unsaved changes will be lost.')))event.preventDefault()}
   window.addEventListener('docsbee:page-back',guard)
   return()=>window.removeEventListener('docsbee:page-back',guard)
 },[fullPage,busy,voiceActive,formattingDraft,draftDirty,client,values,lawyers])
 const blocker=useBlocker(({currentLocation,nextLocation})=>fullPage&&!allowNavigation.current&&(draftDirty||draftLocked)&&(currentLocation.pathname!==nextLocation.pathname||currentLocation.search!==nextLocation.search))
 useEffect(()=>{if(blocker.state==='blocked'){if(draftLocked||!window.confirm('Leave case creation? Your unsaved draft will be lost.'))blocker.reset();else blocker.proceed()}},[blocker,draftLocked])
 useEffect(()=>{if(!fullPage||!draftDirty)return;const warn=event=>{event.preventDefault();event.returnValue=''};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[fullPage,draftDirty])
  const closeForm=()=>{if(!draftLocked&&(!fullPage||(!client&&!values.case_title&&!lawyers.length)||window.confirm('Leave case creation? Unsaved changes will be lost.'))){allowNavigation.current=true;close()}}
 const stepLabels=['Client information','Case information','Document','Payment details']
 const step=fullPage?wizardStep-1:0
 function validateCaseInformation(){const next={};if(!values.case_type?.trim())next.case_type='Case type is required.';if(!values.case_title?.trim())next.case_title='Case title is required.';if(values.filing_date&&values.next_hearing_date&&values.next_hearing_date<values.filing_date)next.next_hearing_date='Next hearing date cannot precede filing date.';setFieldErrors(next);const first=Object.keys(next).find(key=>key!=='template');if(first)setTimeout(()=>{if(['filing_date','next_hearing_date'].includes(first)&&extraDialog.current&&!extraDialog.current.open)extraDialog.current.showModal();const field=document.querySelector('[data-case-field="'+first+'"]');if(field){field.focus();const rect=field.getBoundingClientRect();if(rect.top<0||rect.bottom>window.innerHeight)field.scrollIntoView({block:'nearest',behavior:'smooth'})}},0);return Object.keys(next).length===0}
 function goToStep(next){openTemplateList(false);setError('');setWizardStep(next)}
 useEffect(()=>{if(fullPage)wizardScroll.current?.scrollTo({top:0,behavior:'instant'})},[fullPage,wizardStep])
 const wizardTemplateKey=JSON.stringify([templateSearch,templateScope,templatePage,client?.id,values.legal_category,templateCaseType,templateRetry])
 useEffect(()=>{
    if(!fullPage||wizardStep!==3||!templateCaseType||!templateListOpen)return
    const controller=new AbortController()
    const timer=setTimeout(()=>import('../templates/templatesApi').then(({fetchTemplates})=>fetchTemplates({page:templatePage,page_size:10,search:templateSearch,legal_category:values.legal_category||undefined,case_type:templateCaseType,template_scope:templateScope||undefined,template_kind:'primary',preferred_case_type:templateCaseType,signal:controller.signal})).then(data=>{if(!controller.signal.aborted)setTemplateRows({key:wizardTemplateKey,data})}).catch(err=>{if(!controller.signal.aborted)setTemplateRows({key:wizardTemplateKey,error:getApiErrorMessage(err)})}),300)
    return()=>{clearTimeout(timer);controller.abort()}
  },[fullPage,wizardStep,templateListOpen,wizardTemplateKey,templatePage,templateSearch,templateScope,templateCaseType,values.legal_category])
 if(fullPage){


  const rows=!templateCaseType?{data:{items:[],pagination:{has_next:false}}}:templateRows?.key===wizardTemplateKey?templateRows:null
  const mismatch=selection&&(selection.template.legal_category!==values.legal_category||selection.template.case_type!==templateCaseType)
  function removeTemplate(){openTemplateList(false);setTemplateChoice(null);setDetailValues({});setError('')}


  async function chooseTemplate(row){
     const request=++templateRequest.current
     setTemplatePicking(true);setError('')
     try{
       const {fetchTemplateVersions,fetchTemplate}=await import('../templates/templatesApi')
       const versions=await fetchTemplateVersions(row.id,{page:1,page_size:10})
       const version=versions.items.find(v=>v.version_number===versions.latest_usable_versions?.[v.language_code])||versions.items[0]
       if(!version)throw new Error('No published version is available.')
       const template=await fetchTemplate(row.id)
       if(request!==templateRequest.current)return
       setTemplateListOpen(false);setShowTemplatePreview(true);setTemplateChoice({key:classificationKey,choice:{template,version}});setDetailValues({});setError('')
     }catch(err){if(request===templateRequest.current)setError(getApiErrorMessage(err))}
     finally{if(request===templateRequest.current)setTemplatePicking(false)}
   }
  const caseForm=<fieldset disabled={busy} className="v2-form-card v2-case-fields v4-case-fields"><div className="v4-context v2-wide-field"><div><small>Selected client</small><strong>{client?.first_name} {client?.last_name}</strong></div>{!initialClient&&<button type="button" disabled={busy} onClick={()=>goToStep(1)}>Change</button>}</div><label className="v2-case-title v2-wide-field">Case title *<input data-case-field="case_title" maxLength={255} value={values.case_title||''} onChange={e=>{setValues({...values,case_title:e.target.value});setFieldErrors(old=>({...old,case_title:''}))}} placeholder="Enter case title"/>{fieldErrors.case_title&&<small className="wizard-field-error" role="alert">{fieldErrors.case_title}</small>}</label><div className="v2-case-classification"><label>Legal Category<select disabled={catalogLoading} value={values.legal_category||''} onChange={e=>{setValues({...values,legal_category:e.target.value,case_type:''});setCustomType(false);setFieldErrors({})}}><option value="">General / Other</option>{catalog.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></label><label>Case Type *{customType?<input data-case-field="case_type" maxLength={100} value={values.case_type||''} onChange={e=>{setValues({...values,case_type:e.target.value});setFieldErrors(old=>({...old,case_type:''}))}}/>:<select data-case-field="case_type" value={values.case_type||''} onChange={e=>{if(e.target.value==='__custom__'){setCustomType(true);setValues({...values,case_type:''})}else setValues({...values,case_type:e.target.value});setFieldErrors(old=>({...old,case_type:''}))}}><option value="">Select case type</option>{caseTypes.map(t=><option key={t.id} value={t.label}>{t.label}</option>)}<option value="__custom__">Other / Custom case type</option></select>}{fieldErrors.case_type&&<small className="wizard-field-error" role="alert">{fieldErrors.case_type}</small>}</label></div><div className="v2-case-meta"><label>Document language<LanguageSelector id="case-language" value={documentLanguage} onChange={setLanguage} disabled={preference.loading||busy}/></label><label>Status<select value={values.status} onChange={e=>setValues({...values,status:e.target.value})}>{Object.entries(statuses).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label></div>{catalogLoading&&<Loading/>}{categoryError&&<small>{categoryError}</small>}{can(user,'clients.assign')&&<section className="v4-lawyers v2-wide-field"><div className="v4-context"><div><strong>Assigned lawyers</strong><small>{lawyers.length?lawyers.map(u=>u.first_name+' '+u.last_name).join(', '):'No additional lawyers assigned'}</small></div><button type="button" disabled={busy} onClick={()=>setShowLawyers(v=>!v)} aria-expanded={showLawyers}>{showLawyers?'Hide lawyer selector':'+ Assign lawyer'}</button></div>{showLawyers&&<LawyerPicker selected={lawyers} onChange={setLawyers} disabled={busy}/>}</section>}<div className="v4-context v5-extra-summary"><div><strong>Additional details</strong><small>Optional case information</small></div><button type="button" onClick={()=>extraDialog.current?.showModal()}>Add / edit details</button></div><dialog ref={extraDialog} className="v5-extra-dialog" onCancel={()=>{}}><header><h2>Additional details</h2><button type="button" onClick={()=>extraDialog.current?.close()} aria-label="Close additional details"><X size={18}/></button></header>{fields.filter(([k])=>!['case_title','case_type','status'].includes(k)).map(([k,label,type])=><label key={k}>{label}{type==='textarea'?<textarea data-case-field={k} value={values[k]||''} onChange={e=>{setValues({...values,[k]:e.target.value});setFieldErrors(old=>({...old,[k]:''}))}}/>:<input data-case-field={k} type={type||'text'} value={values[k]||''} onChange={e=>{setValues({...values,[k]:e.target.value});setFieldErrors(old=>({...old,[k]:''}))}}/>}{fieldErrors[k]&&<small className="wizard-field-error" role="alert">{fieldErrors[k]}</small>}</label>)}<button type="button" className="primary-button" onClick={()=>extraDialog.current?.close()}>Save details</button></dialog></fieldset>
  const templateList=<section className="v2-form-card v2-template-step v5-template-step v6-template-step v7-template-step v8-template-step" style={{"--preview-width":previewSize.width+"%","--preview-height":previewSize.height+"px"}}><header className="v5-template-heading"><h2>Select case template</h2><p>Optional — choose a template for your case.</p></header><div className="v3-template-left"><span className="v5-classification">{category?.label||'General / Other'} / {values.case_type}</span>{mismatch&&<p className="wizard-template-warning" role="status">Selected template category or case type differs from this case. Selection retained.</p>}<CaseTemplateDropdown selection={selection} open={templateListOpen} onOpen={openTemplateList} search={templateSearch} onSearch={value=>{if(value!==templateSearch){setTemplateSearch(value);setTemplatePage(1);setTemplateRows(null)}}} scope={templateScope} onScope={value=>{if(value!==templateScope){setTemplateScope(value);setTemplatePage(1);setTemplateRows(null)}}} page={templatePage} onPage={value=>{setTemplatePage(value);setTemplateRows(null)}} rows={rows} onRetry={()=>setTemplateRetry(value=>value+1)} onChoose={chooseTemplate} onRemove={removeTemplate} picking={templatePicking} disabled={busy}/>{selection&&!templateListOpen&&can(user,'clients.view')&&<section className="v6-required-details">{preview.status==='ready'?<><PopulatedFields data={preview.data}/><MissingDetailsForm key={selection.version.id} inline schema={preview.data.field_schema??selection.version.field_schema} preview={preview.data} details={detailValues} caseValues={values} canUpdateClient={can(user,'clients.update')} disabled={busy} onApply={(next,updates)=>{setDetailValues(next);setValues(old=>({...old,...updates}))}}/></>:preview.status==='error'?<p role="alert">{preview.error}</p>:<Loading/>}</section>}</div>{selection&&!templateListOpen&&can(user,'clients.view')&&<div className="v2-template-preview v7-resizable-preview">{showTemplatePreview&&["width","height","both"].map(axis=><span key={axis} aria-hidden="true" className={"v7-edge v7-edge-"+axis} onPointerDown={e=>resizePreview(e,axis)} onDoubleClick={resetPreviewSize}/>)}<header><h3>Template preview</h3><button type="button" onClick={()=>setShowTemplatePreview(value=>!value)} aria-expanded={showTemplatePreview}>{showTemplatePreview?'Hide preview':'Show preview'}</button></header>{showTemplatePreview&&<>{preview.status==='loading'?<Loading/>:preview.status==='ready'?<CaseTemplatePreview preview={preview} language={selection.version.language_code} disabled={busy}/>:preview.status==='error'?<p role="alert">{preview.error}</p>:<p>Select a client and enter a case title in Step 2 to preview.</p>}{preview.status==='error'&&<button type="button" onClick={preview.retry}>Retry preview</button>}</>}</div>}<p className="v5-template-status">{selection?'Template selected. You can remove it or choose another.':'No template selected. You can create the case without a template.'}</p></section>
  return <><div className="case-create-page"><section className="legal-create-dialog case-create-full"><form onSubmit={save}><div className="v8-wizard-scroll" ref={wizardScroll}><header className="case-heading"><div><div className="v2-breadcrumb">Cases / Create new case</div><h1>Create new case</h1></div><button type="button" disabled={draftLocked} onClick={closeForm}>Cancel</button></header><nav className="v2-create-steps" aria-label="Creation progress">{stepLabels.map((label,i)=><div key={label} aria-current={i===step?'step':undefined}>{i<step?<CheckCircle size={18}/>:<Circle size={18}/>}<span>{label}</span>{i<3&&<ChevronRight size={14}/>}</div>)}</nav>{wizardStep===1&&<section className={'v2-form-card'+(clientError?' has-error':'')}><CaseClientSearch client={client} change={row=>{if(client&&client.id!==row?.id&&!window.confirm('Changing the client clears payment information and the unsaved draft. General case information will be preserved. Continue?'))return false;if(client?.id!==row?.id)clearDraft();setClient(row);setDetailValues({});setPaymentErrors({});setClientError('');if(row?.id)goToStep(2);return true}} disabled={busy} create={can(user,'clients.create')?()=>{if(!draftDirty||window.confirm('Creating a different client will discard your unsaved case draft. Continue?'))setNewClient(true)}:null}/>{clientError&&<p role="alert" className="wizard-field-error">{clientError}</p>}</section>}{wizardStep===2&&<><h2 className="v4-step-heading">Case information</h2>{caseForm}{Object.values(fieldErrors).some(Boolean)&&<p role="alert" className="wizard-missing-message">{fieldErrors.template||'Please complete the required fields highlighted above.'}</p>}</>}{wizardStep===3&&<><section className="v2-form-card"><h2>Choose a document option</h2><div className="case-document-options" role="group" aria-label="Document option">{[['template','Use a template','Create from an existing case template'],['draft','Create a draft','Write or dictate a new document'],['none','Continue without a document','Add documents after creating the case']].map(([option,label,description])=><label key={option} className={documentOption===option?'is-selected':''}><input type="radio" name="case-document-option" checked={documentOption===option} disabled={draftLocked||(option==='draft'&&!canDraft)} onChange={()=>chooseDocumentOption(option)}/><span><strong>{label}</strong><small>{description}</small></span></label>)}</div>{!canDraft&&<p className="editor-hint">Draft creation requires access to view clients and cases.</p>}</section>{documentOption==='template'&&templateList}{documentOption==='draft'&&<section className="v2-form-card case-draft-editor"><div className="case-draft-fields"><label>Document title<input maxLength={255} value={draftName} disabled={draftLocked} onChange={e=>setDraftTitle(e.target.value)}/></label><label>Document language<LanguageSelector value={documentLanguage} onChange={setLanguage} disabled={draftLocked}/></label></div><div className="case-draft-tabs" role="group" aria-label="Draft version"><button type="button" aria-pressed={draftTab==='original'} disabled={draftLocked} onClick={()=>setDraftTab('original')}>Original</button><button type="button" aria-pressed={draftTab==='formatted'} disabled={!formattedDraft||draftLocked} onClick={()=>setDraftTab('formatted')}>Formatted</button><button type="button" disabled={!draftValid||draftLocked} onClick={formatDraft}>{formattingDraft?'Formatting…':'AI format'}</button>{formattedDraft&&<button type="button" disabled={draftLocked} onClick={()=>{setFormattedDraft('');setVerifiedDraft('');setDraftTab('original')}}>Discard formatted version</button>}</div>{draftTab==='original'?<><VoiceDictation key={documentLanguage} defaultLanguage={documentLanguage} disabled={busy||formattingDraft} onActivityChange={setVoiceActive} onLiveTranscript={insertDraftTranscript} onTranscript={(transcript,recording,options)=>{if(!options?.alreadyInserted)insertDraftTranscript(transcript)}}/><p className="editor-hint">Dictation inserts text into your draft. Audio recordings are not saved in this wizard.</p><RichTextEditor key="original" editorRef={draftEditor} value={draftContent} onChange={changeDraftContent} editable={!busy&&!formattingDraft} placeholder="Write your case draft…"/></>:<><RichTextEditor key="formatted" value={formattedDraft} onChange={html=>{setFormattedDraft(html);setVerifiedDraft('')}} editable={!draftLocked}/><AIContentWarning content={formattedDraft} verifiedContent={verifiedDraft} onVerify={setVerifiedDraft} disabled={draftLocked}/></>}<p className="editor-hint">Your draft will be saved to this case and Home Documents when you create the case.</p></section>}{documentOption==='none'&&<p>No document will be created. You can add documents later.</p>}{error&&<p role="alert">{error}</p>}</>}<div hidden={wizardStep!==4} aria-hidden={wizardStep!==4}>{isOrganizationAdmin(user)?<><div className="v3-case-payment-context"><span>Client: {client?.first_name} {client?.last_name}</span><span>Case: {values.case_title}</span><span>Status: {statuses[values.status]}</span><span>Document: {documentOption==='draft'?draftName:selection?.template?.name||'No document selected'}</span></div><InitialPaymentFields key={client?.id||'no-client'} caseLevel alwaysOpen disabled={busy} errors={paymentErrors} clearError={clearPaymentError}/></>:<p>Payment setup is available to organization administrators. You can create the case without payment details.</p>}</div>{error&&wizardStep!==3&&<p role="alert">{error}</p>}</div><footer className="legal-workspace-footer v2-wizard-footer">{wizardStep>1&&<button type="button" disabled={draftLocked} onClick={()=>goToStep(wizardStep-1)}>Back</button>}{wizardStep===1&&<button type="button" className="primary-button" disabled={busy} onClick={()=>{if(!client?.id){setClientError('Please select a client to continue.');return}goToStep(2)}}>Next</button>}{wizardStep===2&&<button type="button" className="primary-button" onClick={()=>{if(validateCaseInformation())goToStep(3)}}>Next</button>}{wizardStep===3&&<><button type="submit" value="plain" className="primary-button" disabled={draftLocked||templatePicking}>{busy?'Creating…':'Create Case'}</button><button type="button" disabled={draftLocked||templatePicking} onClick={()=>{if(documentOption==='draft'&&!validateDraft())return;if(documentOption==='template'&&!selection){setError('Select a template or another document option.');return}if(selection&&!previewReady){setError('Complete template field review and preview before continuing.');return}goToStep(4)}}>Add Payment Details</button></>}{wizardStep===4&&<><button type="submit" value="plain" formNoValidate disabled={busy}>Skip &amp; Create Case</button><button type="submit" value="payment" className="primary-button" disabled={busy}>{busy?'Creating…':'Create Case'}</button></>}</footer></form></section></div>{newClient&&<RecordForm title="Create New Client" fields={clientFields} initial={{}} initialPayments={isOrganizationAdmin(user)} close={()=>setNewClient(false)} submit={async payload=>{const row=await post('/clients/',payload);clearDraft();setClient(row);setDetailValues({});setPaymentErrors({});setClientError('');try{const ids=JSON.parse(localStorage.getItem('docsbee_recent_case_clients')||'[]');localStorage.setItem('docsbee_recent_case_clients',JSON.stringify([row.id,...ids.filter(id=>id!==row.id)].slice(0,5)))}catch{/* recent client history is optional */}notify('success','Client saved');setNewClient(false);goToStep(2)}}/>}</>
 }
 const modalTemplate=<CaseTemplatePicker category={values.legal_category} caseType={templateCaseType} language={documentLanguage} defaultTemplate={defaultTemplate} choice={choice} onChoice={next=>setTemplateChoice({key:classificationKey,choice:next})} disabled={busy}/>
 return <><div className="cm-modal case-create-modal"><section className="legal-create-dialog" role="dialog" aria-modal="true" aria-label="Create case"><form onSubmit={save}><header className="case-heading"><div><h2>Create case</h2><p>{category?.label||'Case details'}{values.case_type?' / '+values.case_type:''}</p></div><button type="button" disabled={busy} onClick={closeForm}>?</button></header><WorkspaceSteps basicReady={basicReady} templateReady={Boolean(selection)} previewReady={finalizeReady}/><SplitWorkspace showPreview={Boolean(selection&&can(user,'clients.view'))} preview={selection&&can(user,'clients.view')?<CaseTemplatePreview preview={preview} language={selection.version.language_code} disabled={busy}/>:<div className="v2-preview-empty"><FileText size={30}/><h3>Primary document preview</h3></div>}><fieldset disabled={busy}><legend>Basic information</legend><CaseClientSearch client={client} change={setClient} disabled={busy}/><label>Legal category<select value={values.legal_category||''} onChange={e=>setValues({...values,legal_category:e.target.value})}><option value="">General / Other</option>{catalog.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></label><label>Case type<input value={values.case_type||''} onChange={e=>setValues({...values,case_type:e.target.value})}/></label><label>Case title<input value={values.case_title||''} onChange={e=>setValues({...values,case_title:e.target.value})}/></label><label>Status<select value={values.status} onChange={e=>setValues({...values,status:e.target.value})}>{Object.entries(statuses).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><details><summary>Additional Details</summary>{fields.filter(([k])=>!['case_title','case_type','status'].includes(k)).map(([k,label,type])=><label key={k}>{label}<input type={type||'text'} value={values[k]||''} onChange={e=>setValues({...values,[k]:e.target.value})}/></label>)}</details>{templateCaseType&&!preference.loading&&modalTemplate}{selection&&<section className="cm-panel">{preview.status==='ready'?<><CompletionProgress data={preview.data}/><PopulatedFields data={preview.data}/><MissingDetailsForm schema={preview.data.field_schema??selection.version.field_schema} preview={preview.data} details={detailValues} caseValues={values} canUpdateClient={can(user,'clients.update')} disabled={busy} onApply={(next,updates)=>{setDetailValues(next);setValues(old=>({...old,...updates}))}}/></>:<p>Template preview will appear when available.</p>}</section>}{isOrganizationAdmin(user)&&<InitialPaymentFields caseLevel disabled={busy}/>}{can(user,'clients.assign')&&<button type="button" onClick={()=>setShowLawyers(v=>!v)}>Assign lawyers ? {lawyers.length}</button>}{showLawyers&&<LawyerPicker selected={lawyers} onChange={setLawyers} disabled={busy}/>}</fieldset>{error&&<p role="alert">{error}</p>}</SplitWorkspace><footer className="legal-workspace-footer"><button type="submit" value="plain" className="primary-button" disabled={!plainReady||busy}>Create case</button><button type="button" onClick={closeForm}>Cancel</button></footer></form></section></div></>

}

