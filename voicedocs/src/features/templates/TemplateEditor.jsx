import { useAuth } from '../../context/useAuth'
import AIContentWarning from '../../components/formatting/AIContentWarning'
import { useEffect, useState, useRef } from 'react'
import { Link } from 'react-router-dom'
import { FileText, Pencil, Lock, CheckCircle } from 'lucide-react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { fetchTemplate, fetchTemplateVersions, fetchTemplateVersion, updateTemplateVersion } from './templatesApi'
import { getApiErrorMessage } from '../../lib/api'
import { Loading, Pager } from '../clients/ClientControls'

import TemplateVersionActions from './TemplateVersionActions'
import PlaceholderPicker from './PlaceholderPicker'
import RichTextEditor from '../../components/RichTextEditor'
import VoiceDictation from '../../components/VoiceDictation'
import WorkspaceActionButton from '../../components/WorkspaceActionButton'
import DocumentContentTabs from '../../components/DocumentContentTabs'
import { saveTemplateWorkspace, formatTemplateWorkspace, createTemplateRevision, detectWorkspaceFields, confirmWorkspaceFields } from './templatesApi'
import WorkspaceActivity from '../../components/WorkspaceActivity'
import StorageStatus from '../../components/StorageStatus'
import { getStorageStatus } from '../../components/storageStatusUtils'
import FormattingMethodSelector from '../../components/FormattingMethodSelector'
import LocalFieldReview from '../cases/LocalFieldReview'

const tools = [
  ['Paragraph', c=>c.setParagraph()], ['Heading 1', c=>c.toggleHeading({level:1})],
  ['Heading 2', c=>c.toggleHeading({level:2})], ['Heading 3', c=>c.toggleHeading({level:3})],
  ['Bold', c=>c.toggleBold()], ['Italic', c=>c.toggleItalic()],
  ['Bullets', c=>c.toggleBulletList()], ['Numbering', c=>c.toggleOrderedList()],
  ['Undo', c=>c.undo()], ['Redo', c=>c.redo()],
]
function DraftEditor({template,version,editable,admin,editMode,refresh,information}) {
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('')
  const [tab,setTab]=useState('document')
  const [fields,setFields]=useState(version.field_schema.fields)
  const pending=useRef(false)
  const [workflowBusy,setWorkflowBusy]=useState(false)
  const locked=busy||workflowBusy
  const editor=useEditor({
    extensions:[StarterKit.configure({heading:{levels:[1,2,3]},link:false,underline:false,strike:false,code:false,codeBlock:false,blockquote:false,horizontalRule:false,trailingNode:false})],
    content:version.content_html,editable,
    editorProps:{attributes:{class:'rich-text-content legal-document-content','aria-label':'Template document'}},
  })
  useEffect(()=>{editor?.setEditable(editable&&!locked)},[editor,editable,locked])
  async function save(){
    if(!editor||!editable||locked||pending.current)return
    const html=editor.getHTML()
    const parsed=new DOMParser().parseFromString(html,'text/html')
    const allowed=new Set(['H1','H2','H3','P','STRONG','EM','OL','UL','LI','BR'])
    if([...parsed.body.querySelectorAll('*')].some(el=>!allowed.has(el.tagName)||el.attributes.length)){
      setError('Unsupported formatting. Use paragraphs, headings, bold, italic and standard lists only.');return
    }
    const found=new Set()
    const walker=parsed.createTreeWalker(parsed.body,NodeFilter.SHOW_TEXT)
    while(walker.nextNode()){
      const text=walker.currentNode.nodeValue
      for(const match of text.matchAll(/\{\{([a-z][a-z0-9_]*\.[a-z][a-z0-9_]*)\}\}/g))found.add(match[1])
      if(/[{}]/.test(text.replace(/\{\{[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*\}\}/g,''))){
        setError('Invalid or split placeholder. Insert it again using the field picker.');return
      }
    }
    if([...found].some(k=>!fields.some(f=>f.key===k))||fields.some(f=>!found.has(f.key))){
      setError('Every placeholder must have a matching field definition, and every defined field must appear in the document.');return
    }
    pending.current=true;setBusy(true);setError('');setMessage('')
    try{
      await updateTemplateVersion(template.id,version.id,{language_code:version.language_code,content_html:html,field_schema:{schema_version:1,fields}})
      setMessage('Draft saved.')
      refresh()
    }catch(err){setError(getApiErrorMessage(err))}
    finally{pending.current=false;setBusy(false)}
  }
  return <div className="vt-editor-layout"><div className="cm-panel template-editor vt-editor-main"><header className="vt-editor-heading"><div><h3>Document preview</h3><p><Lock size={13}/> Read-only version</p></div></header>
    <div className="cm-tabs vt-content-tabs" role="group" aria-label="Document view">
      <button type="button" aria-pressed={tab==='document'} onClick={()=>setTab('document')}>Template Document</button>
      <button type="button" aria-pressed={tab==='formatted'} onClick={()=>setTab('formatted')}>Formatted Version</button>
    </div>
    {tab==='formatted'&&<p>AI formatting for templates is not available yet.</p>}
    <div hidden={tab!=='document'}>
      {editable&&<div className="template-editor-toolbar" role="toolbar" aria-label="Template formatting">
        {tools.map(([label,run])=><button key={label} type="button" disabled={!editor||locked} onMouseDown={e=>e.preventDefault()} onClick={()=>run(editor.chain().focus()).run()}>{label}</button>)}
        <button type="button" className="primary-button" disabled={!editor||locked} onClick={save}>{busy?'Saving…':'Save draft'}</button>
      </div>}
      {!editable&&<p>Read-only version</p>}
      <div className="vt-paper-stage">{editor?<EditorContent editor={editor}/>:<Loading/>}</div>
      {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
    </div>
    </div><aside className="vt-editor-side">{information}<div hidden={tab!=='document'}><PlaceholderPicker editor={editor} fields={fields} change={setFields} editable={editable} busy={locked}/></div><TemplateVersionActions template={template} version={version} admin={admin} editMode={editMode} busy={busy} onWorking={setWorkflowBusy} refresh={refresh}/></aside>
  </div>
}
const templateFormattingJobs = new Map()
function CustomWorkspace({template,version,editable,refresh,onDirtyChange,onBusyChange}) {
  const {user}=useAuth()
  const jobKey=JSON.stringify([user?.account_id,user?.id,template.id,version.id])
  const mounted=useRef(false)
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[])
  const [content,setContent]=useState(version.original_content_html ?? version.content_html)
  const [fieldSchema,setFieldSchema]=useState(version.field_schema ?? {schema_version:1,fields:[]})
  const [fieldSchemaConfirmed,setFieldSchemaConfirmed]=useState(version.analysis_status==='completed')
  const [fieldDetection,setFieldDetection]=useState(null)
  const [detectingFields,setDetectingFields]=useState(false)
  const [formatted,setFormatted]=useState(version.formatted_content_html ?? '')
  const [formattedFrom,setFormattedFrom]=useState(version.original_content_html ?? version.content_html)
  const formattedStale=Boolean(formatted&&content!==formattedFrom)
  const formattedHasFields=fieldSchema.fields.every(field=>formatted.includes(`{{${field.key}}}`))
  const [tab,setTab]=useState(new URLSearchParams(window.location.search).get('tab')==='formatted'||(version.active_content_variant==='formatted'&&version.formatted_content_html)?'formatted':'original')
  const [activeVariant,setActiveVariant]=useState(version.active_content_variant==='formatted'&&version.formatted_content_html?'formatted':'original')
  const [busy,setBusy]=useState(false)
  const [formattingMethod,setFormattingMethod]=useState('quick')
  const [formattingNotice,setFormattingNotice]=useState('')
  const [dictating,setDictating]=useState(false)
  const dictationRef=useRef(false)
  function handleDictationActivity(active){dictationRef.current=active;setDictating(active)}
  const [error,setError]=useState('')
  const [formatting,setFormatting]=useState(false)
  const snapshot=JSON.stringify([content,formatted,activeVariant])
  const [baseline]=useState(snapshot)
  const dirty=editable&&snapshot!==baseline
  useEffect(()=>{
    onDirtyChange(dirty)
    onBusyChange(busy||dictating)
    return ()=>{onDirtyChange(false);onBusyChange(false)}
  },[dirty,busy,dictating,onDirtyChange,onBusyChange])
  useEffect(()=>{
    if(!dirty&&!busy&&!dictating)return
    const warn=event=>{event.preventDefault();event.returnValue=''}
    const guard=event=>{
      if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return
      const link=event.target instanceof Element?event.target.closest('a[href]'):null
      if(!link||link.target==='_blank'||link.hasAttribute('download')||link.href===window.location.href)return
      if(formatting&&!dictating)return
      if(busy||dictating||!window.confirm('Leave this template? Unsaved changes may be lost.')){
        event.preventDefault()
        event.stopPropagation()
      }
    }
    window.addEventListener('beforeunload',warn)
    document.addEventListener('click',guard,true)
    return ()=>{
      window.removeEventListener('beforeunload',warn)
      document.removeEventListener('click',guard,true)
    }
  },[dirty,busy,dictating,formatting])
  const pending=useRef(false)
  const editorRef=useRef(null)
  function insertTranscript(text){
    const editor=editorRef.current
    if(!editable||pending.current||!editor?.isEditable||!text?.trim())return
    editor.chain().focus().insertContent({type:'text',text:text.trim()+' '}).run()
  }
  function handleTranscript(transcript, _recording, options={}){
    if(!options.alreadyInserted)insertTranscript(transcript)
  }
  async function format(){
    if(!editable||pending.current||dictationRef.current||templateFormattingJobs.has(jobKey))return
    if(!new DOMParser().parseFromString(content,'text/html').body.textContent.trim()){
      setError('Enter template content before formatting.');return
    }
    if(formatted&&!window.confirm('Replace the existing formatted version? The original template will be preserved.'))return
    pending.current=true;setBusy(true);setFormatting(true);setTab('formatted');setError('')
    const id='template-format:'+jobKey
    const emit=(name,detail)=>window.dispatchEvent(new CustomEvent('voicedocs:'+name,{detail}))
    emit('activity-updated',{id,title:'Formatting template',message:formattingMethod==='ai'?'AI is formatting your template…':'Applying Quick Format locally…'})
    const job={content,status:'processing'}
    templateFormattingJobs.set(jobKey,job)
    try{
      const result=await formatTemplateWorkspace(template.id,content,formattingMethod)
      if(!result.formatted_content_html)throw new Error('No formatted content returned.')
      job.status='completed';job.formatted=result.formatted_content_html
      const fallbackMessage=result.formatting_method==='local'
        ?'AI formatting did not complete. A safe local layout was used and the original wording was preserved.'
        :result.formatting_method==='quick'?'Quick Format completed locally without external AI.':''
      job.notice=fallbackMessage
      if(mounted.current)setFormattingNotice(fallbackMessage)
      if(mounted.current){setFormatted(job.formatted);setFormattedFrom(content);setActiveVariant('formatted')}
      emit('notification',{type:'success',title:'Template formatting completed',message:'Return to the template to review and save the formatted version.',category:'general',templateId:template.id})
    }catch(err){
      job.status='failed';job.error=getApiErrorMessage(err)
      if(mounted.current)setError(job.error)
      emit('notification',{type:'error',title:'Template formatting failed',message:'Return to the template to retry.',templateId:template.id})
    }finally{
      emit('activity-finished',{id})
      if(mounted.current){templateFormattingJobs.delete(jobKey);pending.current=false;setBusy(false);setFormatting(false);setFormattingMethod('quick')}
    }
  }
  useEffect(()=>{
    const job=templateFormattingJobs.get(jobKey)
    if(!job)return
    const restore=()=>{
      if(job.status==='processing'){pending.current=true;setBusy(true);setFormatting(true);return}
      pending.current=false;setBusy(false);setFormatting(false)
      if(job.status==='completed'){setContent(job.content);setFormatted(job.formatted);setFormattedFrom(job.content);setActiveVariant('formatted');setFormattingNotice(job.notice||'');setTab('formatted')}
      else setError(job.error)
      templateFormattingJobs.delete(jobKey)
    }
    restore()
    if(job.status!=='processing')return
    const timer=window.setInterval(()=>{if(job.status!=='processing'){window.clearInterval(timer);restore()}},300)
    return()=>window.clearInterval(timer)
  },[jobKey])

  async function save(){
    if(!editable||pending.current||dictationRef.current)return
    const hasText=html=>Boolean(new DOMParser().parseFromString(html,'text/html').body.textContent.trim())
    if(!hasText(content)||(formatted&&!hasText(formatted))||(activeVariant==='formatted'&&!hasText(formatted))){setError('Enter non-empty content in each saved template version.');return}
    if([content,formatted].some(html=>html.length>200000)){setError('Each template version must be at most 200,000 characters.');return}
    if(activeVariant==='formatted'&&formattedStale&&!window.confirm('The original template has changed since formatting. Save using the existing formatted version anyway?'))return
    pending.current=true;setBusy(true);setError('')
    try {
      const result=await saveTemplateWorkspace(template.id,{
        version_id:version.id,language_code:version.language_code,
        original_content_html:content,
        formatted_content_html:formatted||null,
        active_content_variant:activeVariant,
        ...(fieldSchemaConfirmed?{field_schema:fieldSchema,confirm_no_fields:fieldSchema.fields.length===0}:{}),
      })
      if(result.activated)refresh('Template saved successfully.')
      else setError('Template was not activated. Reload the version history before retrying.')
    } catch(err){setError(getApiErrorMessage(err)+' If saving may have completed, reload the version history before retrying.')}
    finally{pending.current=false;setBusy(false)}
  }
  async function detectFields(){
    if(!editable||pending.current||busy||activeVariant!=='original')return
    setDetectingFields(true);setError('')
    try{
      const detection=await detectWorkspaceFields(template.id,{version_id:version.id,language_code:version.language_code,source_html:content})
      setFieldDetection(detection)
    }catch(err){setError(getApiErrorMessage(err))}
    finally{setDetectingFields(false)}
  }
  async function applyFieldConfirmation(confirmation){
    const result=await confirmWorkspaceFields(template.id,{version_id:version.id,source_html:content,
      source_hash:fieldDetection.source_hash,field_schema:confirmation.field_schema,
      insertions:confirmation.insertions,confirm_no_fields:confirmation.confirm_no_fields})
    if(confirmation.field_schema.fields.length)setContent(result.content_html)
    setFieldSchema(result.field_schema)
    setFieldSchemaConfirmed(true)
    setFieldDetection(null)
    setError('Reviewed field configuration is ready. Save Template to create the next active version.')
  }
  const workspaceRef=useRef(null), toolbarRef=useRef(null)
  useEffect(()=>{
    const toolbar=toolbarRef.current, workspace=workspaceRef.current
    if(!toolbar||!workspace)return
    const measure=()=>workspace.style.setProperty('--vt-action-height',toolbar.offsetHeight+'px')
    measure()
    const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(measure):null
    observer?.observe(toolbar)
    return()=>observer?.disconnect()
  },[])
  return <div ref={workspaceRef} className="document-editor-card legal-word-workspace vt-custom-editor vt-editor-main">
    <div ref={toolbarRef} className="editor-toolbar">
      <div><h3>{editable?'Template editor':'Document preview'}</h3><span className="vt-editor-caption">{!editable&&<Lock size={13}/>} {template.status==='archived'?'Archived':version.activated_at?'Active':version.published_at?'Published':'Draft'}{dirty?' · Unsaved changes':''}{!editable?' · Read-only version':''}</span></div>
      <div className="document-toolbar-actions">
        {editable&&<FormattingMethodSelector value={formattingMethod} onChange={setFormattingMethod} disabled={busy||dictating}/>}
        {editable&&<WorkspaceActionButton action="fields" label={detectingFields?'Identifying fields…':'Identify Fields'} title="Review reusable template fields locally" disabled={busy||dictating||detectingFields||activeVariant!=='original'} onClick={detectFields}/>}
        {editable&&<WorkspaceActionButton action="format" label="Format Template" title="Format Template" disabled={busy||dictating} onClick={format}/>}
        {editable&&<WorkspaceActionButton action="save" label="Save Template" title={busy?'Saving template…':'Save Template'} disabled={busy||dictating} onClick={save}/>}
      </div>
    </div>
    {editable&&activeVariant==='formatted'&&<p role="status">Choose Template Document as the version for cases before identifying fields.</p>}
    {editable&&fieldSchema.fields.length>0&&!formattedHasFields&&<p role="status">The formatted version does not contain the confirmed field markers. Keep Template Document selected for case creation.</p>}
    {fieldDetection&&<LocalFieldReview key={fieldDetection.source_hash} detection={fieldDetection} method="local" showMethodSelector={false} onConfirm={applyFieldConfirmation}/>}
    {busy&&!formatting&&<WorkspaceActivity title="Saving template" detail="Saving template…"/>}
    {formatting&&<p role="status">{formattingMethod==='ai'?'AI is formatting your template…':'Applying Quick Format locally…'}</p>}
    {busy&&!formatting&&<p role="status">Saving template…</p>}
    {dictating&&<p role="status">Finish dictation or audio transcription before saving, formatting or switching tabs.</p>}
    {error&&<p role="alert">{error}</p>}
    {formattingNotice&&<p role="status">{formattingNotice}</p>}
    <DocumentContentTabs activeTab={tab} onChange={next=>{if((!pending.current||formatting)&&!dictationRef.current)setTab(next)}} originalLabel="Template Document"/>
    {tab==='formatted'&&formatted&&<AIContentWarning key={version.id} content={formatted} disabled={busy||!editable}/>}
    {editable&&formattedStale&&<p role="status">The original template has changed since formatting. Review or regenerate the formatted version before using it for cases.</p>}
    {editable&&<label className="vt-active-variant">Use for case creation <select value={activeVariant} disabled={busy||dictating} onChange={e=>setActiveVariant(e.target.value)}>
      <option value="original">Template Document</option>
      <option value="formatted" disabled={!formatted||!formattedHasFields}>Formatted Version</option>
    </select></label>}
    {editable&&!busy&&tab==='original'&&<VoiceDictation defaultLanguage={version.language_code} onTranscript={handleTranscript} onLiveTranscript={insertTranscript} onActivityChange={handleDictationActivity}/>}
    {tab==='original'?<RichTextEditor key="original" value={content} onChange={setContent} editorRef={editorRef} editable={editable&&!busy} templateMode documentMode="legal" placeholder="Start writing your template…"/>:
      formatted?<RichTextEditor key="formatted" value={formatted} onChange={setFormatted} editable={editable&&!busy} templateMode documentMode="legal"/>:
      <p>No formatted version yet. Select Format Template to generate one.</p>}
  </div>
}
function versionStatus(version){
  if(version.activated_at)return 'Activated'
  if(version.published_at)return 'Published'
  if(version.review_status==='pending_review')return 'Pending review'
  if(version.review_status==='approved')return 'Approved'
  return 'Draft'
}
function versionDate(value){
  if(!value)return '—'
  const date=new Date(value)
  return Number.isNaN(date.getTime())?'—':date.toLocaleString()
}

export default function TemplateEditor({templateId,admin,editMode,librarySearch}){
  const [result,setResult]=useState(null),[page,setPage]=useState(1),[selected,setSelected]=useState(null)
  const [revision,setRevision]=useState(0)
  const [notice,setNotice]=useState('')
  const [workspaceDirty,setWorkspaceDirty]=useState(false)
  const [workspaceBusy,setWorkspaceBusy]=useState(false)
  const [creatingRevision,setCreatingRevision]=useState(false)
  const [revisionError,setRevisionError]=useState('')
  const revisionPending=useRef(false)
  const confirmSwitch=message=>!revisionPending.current&&!workspaceBusy&&(!workspaceDirty||window.confirm(message))
  useEffect(()=>{
    if(!creatingRevision)return
    const warn=event=>{event.preventDefault();event.returnValue=''}
    const guard=event=>{
      const link=event.target instanceof Element?event.target.closest('a[href]'):null
      if(link&&event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey&&link.target!=='_blank'&&!link.hasAttribute('download')&&link.href!==window.location.href){event.preventDefault();event.stopPropagation()}
    }
    window.addEventListener('beforeunload',warn)
    document.addEventListener('click',guard,true)
    return()=>{window.removeEventListener('beforeunload',warn);document.removeEventListener('click',guard,true)}
  },[creatingRevision])
  const [language,setLanguage]=useState('')
  const [selectedVersionResult,setSelectedVersionResult]=useState(null)
  const key=JSON.stringify([templateId,admin,page,revision,language])
  useEffect(()=>{
    const controller=new AbortController()
    const options={include_managed:admin,signal:controller.signal}
    Promise.all([fetchTemplate(templateId,options),fetchTemplateVersions(templateId,{...options,page,page_size:10,language_code:language})])
      .then(([template,versions])=>{if(!controller.signal.aborted)setResult({key,template,versions})})
      .catch(err=>{if(!controller.signal.aborted)setResult({key,error:getApiErrorMessage(err)})})
    return()=>controller.abort()
  },[templateId,admin,page,key,language])
  const currentResult=result?.key===key?result:null
  const template=currentResult?.template
  const versions=currentResult?.versions
  const metadataVersion=versions?.items.find(v=>v.id===selected)||versions?.items[0]
  const selectedVersionKey=metadataVersion?JSON.stringify([templateId,admin,metadataVersion.id]):''
  useEffect(()=>{
    if(!metadataVersion||currentResult?.key!==key)return
    if(selectedVersionResult?.key===selectedVersionKey)return
    const controller=new AbortController()
    fetchTemplateVersion(templateId,metadataVersion.id,{include_managed:admin,signal:controller.signal})
      .then(data=>{if(!controller.signal.aborted)setSelectedVersionResult({key:selectedVersionKey,data})})
      .catch(err=>{if(!controller.signal.aborted)setSelectedVersionResult({key:selectedVersionKey,error:getApiErrorMessage(err)})})
    return()=>controller.abort()
  },[templateId,admin,metadataVersion,selectedVersionKey,selectedVersionResult,currentResult,key])
  const version=selectedVersionResult?.key===selectedVersionKey?selectedVersionResult.data:null
  if(!currentResult)return <Loading/>
  if(currentResult.error)return <div role="alert"><p>{currentResult.error}</p><button type="button" onClick={()=>setRevision(v=>v+1)}>Retry</button></div>
  if(selectedVersionResult?.key===selectedVersionKey&&selectedVersionResult.error)return <div role="alert"><p>{selectedVersionResult.error}</p><button type="button" onClick={()=>setRevision(v=>v+1)}>Retry</button></div>
  if(!version)return <Loading/>
  const editable=Boolean(version&&getStorageStatus(version)!=='expired'&&editMode&&admin&&template.template_scope==='custom'&&template.status!=='archived'&&version?.review_status==='draft'&&!version?.activated_at&&!version?.published_at)
  const canRevise=Boolean(version&&getStorageStatus(version)!=='expired'&&editMode&&admin&&template.template_scope==='custom'&&template.status!=='archived'&&(version.activated_at||version.published_at))
  async function editTemplate(){
    if(!canRevise||revisionPending.current)return
    if(!window.confirm('Create a new editable revision? Existing cases will retain their original version.'))return
    revisionPending.current=true;setCreatingRevision(true);setRevisionError('');setNotice('')
    try{
      const draft=await createTemplateRevision(template.id,version.id)
      setSelected(draft.id)
      setLanguage(draft.language_code)
      setPage(1)
      setSelectedVersionResult({key:JSON.stringify([templateId,admin,draft.id]),data:draft})
      setNotice('New draft created. Edit and save to activate it.')
      setRevision(v=>v+1)
    }catch(err){setRevisionError(getApiErrorMessage(err)+' Check version history before retrying.')}
    finally{revisionPending.current=false;setCreatingRevision(false)}
  }
  const label=value=>String(value||'').replace(/[-_]/g,' ').replace(/\b\w/g,c=>c.toUpperCase())
  const scope=template.template_scope==='custom'?'Organization':'System'
  const canManage=admin&&template.template_scope==='custom'&&template.status!=='archived'
  const information=<section className="vt-info-card"><h3>Template information</h3><dl className="vt-info-list">{[['Scope',scope],['Legal category',label(template.legal_category)],['Case type',label(template.case_type)],['Document type',label(template.document_type)],['Template type',label(template.template_kind)],['Language',version?.language_code],['Jurisdiction',template.jurisdiction==='IN'?'India':template.jurisdiction]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||'—'}</dd></div>)}</dl>{version&&<StorageStatus item={version}/>}</section>
  return <div className="vt-detail">
    <header className="vt-hero"><span className="vt-hero-icon"><FileText size={25}/></span><div className="vt-hero-copy"><small>{scope} template / {label(template.template_kind)}</small><h1>{template.name}</h1><div className="vt-summary-tags"><span className="vt-status" data-status={template.status}>{label(template.status)}</span><span>{label(template.legal_category)}{version?' · '+version.language_code.toUpperCase():''}</span></div></div>
      {canManage&&!editMode&&<Link className="primary-button" to={'/templates/'+encodeURIComponent(template.id)+'/edit'} state={{librarySearch}}><Pencil size={16}/> Edit template</Link>}
      {canRevise&&<button type="button" className="primary-button" disabled={creatingRevision||workspaceBusy} onClick={editTemplate}><Pencil size={16}/> {creatingRevision?'Creating draft…':'Edit template'}</button>}
    </header>
    {notice&&<p role="status">{notice}</p>}
    {revisionError&&<p role="alert">{revisionError}</p>}
    {creatingRevision&&<WorkspaceActivity title="Creating template revision" message="Creating an editable draft…"/>}
    <div className="vt-versionbar"><label>Filter versions by language <input maxLength={35} value={language} disabled={creatingRevision||workspaceBusy} onChange={e=>{if(confirmSwitch('Change language filter? Unsaved edits will be discarded.')){setLanguage(e.target.value);setPage(1);setSelected(null)}}} placeholder="All languages"/></label>
    {version&&<label>Document version <select value={version.id} disabled={creatingRevision||workspaceBusy} onChange={e=>{if(confirmSwitch('Switch version? Unsaved edits will be discarded.'))setSelected(e.target.value)}}>
      {versions.items.map(v=><option key={v.id} value={v.id}>{v.language_code} · v{v.version_number} · {versionStatus(v)}</option>)}
    </select></label>}{version&&<StorageStatus item={version}/>}</div>
    {version?<>
    {getStorageStatus(version)==='expired'?<p role="alert">This template version has expired. Its version history is retained.</p>:template.template_scope==='custom' ? <div className="vt-editor-layout"><CustomWorkspace key={version.id+':'+editable} template={template} version={version} editable={editable} onDirtyChange={setWorkspaceDirty} onBusyChange={setWorkspaceBusy} refresh={message=>{setNotice(message);setRevision(v=>v+1)}}/><aside className="vt-editor-side">{information}<section className="vt-info-card"><h3>Automatic fields</h3><p>Fields are identified automatically from saved template content. Write natural document text.</p></section><p className="vt-note">Existing cases retain their original template version.</p></aside></div> : <DraftEditor key={version.id+':'+editable} template={template} version={version} editable={editable} admin={admin} editMode={editMode} information={information} refresh={()=>setRevision(v=>v+1)}/>}</>:<p>No accessible versions.</p>}
    <section className="cm-panel vt-history" aria-label="Version history">
      <h3>Version history</h3>
      <p>Activated and published versions are retained for existing cases.</p>
      {versions.items.map(v=><article className="vt-history-row" key={v.id}>
        <div className="cm-row">
          <strong>Version {v.version_number} · {v.language_code}</strong>
          <span className="vt-status" data-status={v.activated_at?'activated':v.published_at?'published':v.review_status}>{versionStatus(v)}{template.status==='published'&&versions.latest_usable_versions?.[v.language_code]===v.version_number?' · Latest available':''}</span>
          <button type="button" disabled={creatingRevision||workspaceBusy||v.id===version?.id} onClick={()=>{if(confirmSwitch('Switch version? Unsaved edits will be discarded.'))setSelected(v.id)}}>{v.id===version?.id?<><CheckCircle size={14}/> Viewing</>:'View version'}</button>
        </div>
        <StorageStatus item={v}/>
        <p>Created: {versionDate(v.created_at)}{(v.activated_at||v.published_at)&&<> · Available since: {versionDate(v.activated_at||v.published_at)}</>}</p>
      </article>)}
    
    {(workspaceBusy||creatingRevision)&&<p role="status">Finish the active operation before switching versions or leaving the workspace.</p>}
    <Pager profileLayout recordCount={versions.items.length} disabled={workspaceBusy||creatingRevision} page={page} pagination={versions.pagination} change={next=>{if(confirmSwitch('Change version page? Unsaved edits will be discarded.')){setSelected(null);setPage(next)}}}/>
  </section></div>
}
