import { useEffect, useState, useRef } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { fetchTemplate, fetchTemplateVersions, updateTemplateVersion } from './templatesApi'
import { getApiErrorMessage } from '../../lib/api'
import { Loading, Pager } from '../clients/ClientControls'

import TemplateVersionActions from './TemplateVersionActions'
import PlaceholderPicker from './PlaceholderPicker'
import RichTextEditor from '../../components/RichTextEditor'
import VoiceDictation from '../../components/VoiceDictation'
import WorkspaceActionButton from '../../components/WorkspaceActionButton'
import DocumentContentTabs from '../../components/DocumentContentTabs'
import { saveTemplateWorkspace, formatTemplateWorkspace, retryTemplateAnalysis, fetchTemplateAnalysisStatus, createTemplateRevision } from './templatesApi'
import WorkspaceActivity from '../../components/WorkspaceActivity'

const tools = [
  ['Paragraph', c=>c.setParagraph()], ['Heading 1', c=>c.toggleHeading({level:1})],
  ['Heading 2', c=>c.toggleHeading({level:2})], ['Heading 3', c=>c.toggleHeading({level:3})],
  ['Bold', c=>c.toggleBold()], ['Italic', c=>c.toggleItalic()],
  ['Bullets', c=>c.toggleBulletList()], ['Numbering', c=>c.toggleOrderedList()],
  ['Undo', c=>c.undo()], ['Redo', c=>c.redo()],
]
function DraftEditor({template,version,editable,admin,editMode,refresh}) {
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
  return <div className="cm-panel template-editor">
    <div className="cm-tabs" role="group" aria-label="Document view">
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
      {editor?<EditorContent editor={editor}/>:<Loading/>}
      <PlaceholderPicker editor={editor} fields={fields} change={setFields} editable={editable} busy={locked}/>
      {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
    </div>
    <TemplateVersionActions template={template} version={version} admin={admin} editMode={editMode} busy={busy} onWorking={setWorkflowBusy} refresh={refresh}/>
  </div>
}
function CustomWorkspace({template,version,editable,refresh,onDirtyChange,onBusyChange}) {
  const [content,setContent]=useState(version.original_content_html ?? version.content_html)
  const [formatted,setFormatted]=useState(version.formatted_content_html ?? '')
  const [formattedFrom,setFormattedFrom]=useState(version.original_content_html ?? version.content_html)
  const formattedStale=Boolean(formatted&&content!==formattedFrom)
  const [tab,setTab]=useState(version.active_content_variant==='formatted'&&version.formatted_content_html?'formatted':'original')
  const [activeVariant,setActiveVariant]=useState(version.active_content_variant==='formatted'&&version.formatted_content_html?'formatted':'original')
  const [busy,setBusy]=useState(false)
  const [dictating,setDictating]=useState(false)
  const dictationRef=useRef(false)
  function handleDictationActivity(active){dictationRef.current=active;setDictating(active)}
  const [error,setError]=useState('')
  const [formatting,setFormatting]=useState(false)
  const [recovery,setRecovery]=useState(version.analysis_status==='failed'?'failed':'')
  const [savedSnapshot,setSavedSnapshot]=useState(version.analysis_status==='failed'?JSON.stringify([content,formatted,activeVariant]):null)
  const snapshot=JSON.stringify([content,formatted,activeVariant])
  const [baseline,setBaseline]=useState(snapshot)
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
  },[dirty,busy,dictating])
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
    if(!editable||pending.current||dictationRef.current)return
    if(!new DOMParser().parseFromString(content,'text/html').body.textContent.trim()){
      setError('Enter template content before formatting.');return
    }
    if(formatted&&!window.confirm('Replace the existing formatted version? The original template will be preserved.'))return
    pending.current=true;setBusy(true);setFormatting(true);setError('')
    try{
      const result=await formatTemplateWorkspace(template.id,content)
      if(!result.formatted_content_html)throw new Error('No formatted content returned.')
      setFormatted(result.formatted_content_html)
      setFormattedFrom(content)
      setTab('formatted')
      setActiveVariant('formatted')
    }catch(err){setError(getApiErrorMessage(err))}
    finally{pending.current=false;setBusy(false);setFormatting(false)}
  }
  async function recover(retry=false){
    if(!editable||pending.current||dictationRef.current)return
    if(retry&&savedSnapshot!==snapshot){setError('Content has changed. Save Template to analyze your changes.');return}
    pending.current=true;setBusy(true);setError('')
    try{
      const result=await (retry?retryTemplateAnalysis(template.id,version.id):fetchTemplateAnalysisStatus(template.id,version.id))
      if(result.activated){
        if(savedSnapshot!==snapshot&&!window.confirm('A saved version is active. Reload it and discard local changes?'))return
        refresh('Template saved and available for case creation.')
      }else{
        setRecovery(result.analysis_status)
        setError(result.analysis_status==='failed'?'Saved draft analysis failed. Retry analysis or save your changes.':'Analysis is not yet activated. Check status again.')
      }
    }catch(err){setError(getApiErrorMessage(err))}
    finally{pending.current=false;setBusy(false)}
  }
  async function save(){
    if(!editable||pending.current||dictationRef.current)return
    const hasText=html=>Boolean(new DOMParser().parseFromString(html,'text/html').body.textContent.trim())
    if(!hasText(content)||(formatted&&!hasText(formatted))||(activeVariant==='formatted'&&!hasText(formatted))){setError('Enter non-empty content in each saved template version.');return}
    if([content,formatted].some(html=>html.length>200000)){setError('Each template version must be at most 200,000 characters.');return}
    if([content,formatted].some(html=>/[{}]/.test(new DOMParser().parseFromString(html,'text/html').body.textContent))){setError('Remove curly braces and internal placeholders. Fields are identified automatically.');return}
    if(activeVariant==='formatted'&&formattedStale&&!window.confirm('The original template has changed since formatting. Save using the existing formatted version anyway?'))return
    pending.current=true;setBusy(true);setError('')
    try {
      const result=await saveTemplateWorkspace(template.id,{
        version_id:version.id,language_code:version.language_code,
        original_content_html:content,
        formatted_content_html:formatted||null,
        active_content_variant:activeVariant,
      })
      if(result.activated)refresh('Template saved and available for case creation.')
      else {setBaseline(snapshot);setSavedSnapshot(snapshot);setRecovery('failed');setError('Draft saved, but automatic analysis failed. Retry analysis or save your changes.')}
    } catch(err){setRecovery('unknown');setSavedSnapshot(null);setError(getApiErrorMessage(err)+' Check saved status before retrying.')}
    finally{pending.current=false;setBusy(false)}
  }
  return <div className="document-editor-card">
    <div className="editor-toolbar">
      <span>{template.status==='archived'?'Archived':version.activated_at?'Active':version.published_at?'Published':recovery==='failed'?'Analysis failed':recovery==='unknown'?'Status unknown':recovery==='pending'?'Analysis pending':'Draft'}{dirty?' · Unsaved changes':''}</span>
      <div className="document-toolbar-actions">
        {editable&&<WorkspaceActionButton action="format" label="Format Template" title="Format Template" disabled={busy||dictating} onClick={format}/>}
        {editable&&<WorkspaceActionButton action="save" label="Save Template" title={busy?'Saving template…':'Save Template'} disabled={busy||dictating} onClick={save}/>}
      </div>
    </div>
    {busy&&<WorkspaceActivity title={formatting?'Formatting template':'Saving template'} message={formatting?'AI is formatting your template…':'Saving and analyzing template…'}/>}
    {busy&&<p role="status">{formatting?'AI is formatting your template…':'Saving and analyzing template…'}</p>}
    {dictating&&<p role="status">Finish dictation or audio transcription before saving, formatting or switching tabs.</p>}
    {error&&<p role="alert">{error}</p>}
    {editable&&recovery&&<div className="cm-row">
      <button type="button" disabled={busy||dictating} onClick={()=>recover(false)}>Check saved status</button>
      {recovery==='failed'&&savedSnapshot===snapshot&&<button type="button" disabled={busy||dictating} onClick={()=>recover(true)}>Retry Analysis</button>}
    </div>}
    <DocumentContentTabs activeTab={tab} onChange={next=>{if(!pending.current&&!dictationRef.current)setTab(next)}} originalLabel="Template Document"/>
    {editable&&formattedStale&&<p role="status">The original template has changed since formatting. Review or regenerate the formatted version before using it for cases.</p>}
    {editable&&<label>Use for case creation <select value={activeVariant} disabled={busy||dictating} onChange={e=>setActiveVariant(e.target.value)}>
      <option value="original">Template Document</option>
      <option value="formatted" disabled={!formatted}>Formatted Version</option>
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
  if(version.analysis_status==='failed')return 'Analysis failed'
  if(version.review_status==='pending_review')return 'Pending review'
  if(version.review_status==='approved')return 'Approved'
  return 'Draft'
}
function versionDate(value){
  if(!value)return '—'
  const date=new Date(value)
  return Number.isNaN(date.getTime())?'—':date.toLocaleString()
}

export default function TemplateEditor({templateId,admin,editMode}){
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
  const key=JSON.stringify([templateId,admin,page,revision,language])
  useEffect(()=>{
    const controller=new AbortController()
    const options={include_managed:admin,signal:controller.signal}
    Promise.all([fetchTemplate(templateId,options),fetchTemplateVersions(templateId,{...options,page,language_code:language})])
      .then(([template,versions])=>{if(!controller.signal.aborted)setResult({key,template,versions})})
      .catch(err=>{if(!controller.signal.aborted)setResult({key,error:getApiErrorMessage(err)})})
    return()=>controller.abort()
  },[templateId,admin,page,key,language])
  if(result?.key!==key)return <Loading/>
  if(result.error)return <div role="alert"><p>{result.error}</p><button type="button" onClick={()=>setRevision(v=>v+1)}>Retry</button></div>
  const {template,versions}=result
  const version=versions.items.find(v=>v.id===selected)||versions.items[0]
  const editable=Boolean(editMode&&admin&&template.template_scope==='custom'&&template.status!=='archived'&&version?.review_status==='draft'&&!version?.activated_at&&!version?.published_at)
  const canRevise=Boolean(editMode&&admin&&template.template_scope==='custom'&&template.status!=='archived'&&version?.original_content_html&&(version.activated_at||version.published_at))
  async function editTemplate(){
    if(!canRevise||revisionPending.current)return
    if(!window.confirm('Create a new editable revision? Existing cases will retain their original version.'))return
    revisionPending.current=true;setCreatingRevision(true);setRevisionError('');setNotice('')
    try{
      const draft=await createTemplateRevision(template.id,version.id)
      setSelected(draft.id)
      setLanguage(draft.language_code)
      setPage(1)
      setNotice('New draft created. Edit and save to activate it.')
      setRevision(v=>v+1)
    }catch(err){setRevisionError(getApiErrorMessage(err)+' Check version history before retrying.')}
    finally{revisionPending.current=false;setCreatingRevision(false)}
  }
  return <>
    <h2>{template.name}</h2><p>{template.status} · {template.template_kind}</p>
    {notice&&<p role="status">{notice}</p>}
    {revisionError&&<p role="alert">{revisionError}</p>}
    {canRevise&&<button type="button" disabled={creatingRevision||workspaceBusy} onClick={editTemplate}>{creatingRevision?'Creating draft…':'Edit Template'}</button>}
    {creatingRevision&&<WorkspaceActivity title="Creating template revision" message="Creating an editable draft…"/>}
    <label>Filter versions by language <input maxLength={35} value={language} disabled={creatingRevision||workspaceBusy} onChange={e=>{if(confirmSwitch('Change language filter? Unsaved edits will be discarded.')){setLanguage(e.target.value);setPage(1);setSelected(null)}}} placeholder="All languages"/></label>
    {version?<><label>Version <select value={version.id} disabled={creatingRevision||workspaceBusy} onChange={e=>{if(confirmSwitch('Switch version? Unsaved edits will be discarded.'))setSelected(e.target.value)}}>
      {versions.items.map(v=><option key={v.id} value={v.id}>{v.language_code} · v{v.version_number} · {versionStatus(v)}</option>)}
    </select></label>
    {template.template_scope==='custom' ? <CustomWorkspace key={version.id+':'+editable} template={template} version={version} editable={editable} onDirtyChange={setWorkspaceDirty} onBusyChange={setWorkspaceBusy} refresh={message=>{setNotice(message);setRevision(v=>v+1)}}/> : <DraftEditor key={version.id+':'+editable} template={template} version={version} editable={editable} admin={admin} editMode={editMode} refresh={()=>setRevision(v=>v+1)}/>}</>:<p>No accessible versions.</p>}
    <section className="cm-panel" aria-label="Version history">
      <h3>Version history</h3>
      <p>Activated and published versions are retained for existing cases.</p>
      {versions.items.map(v=><div className="cm-card" key={v.id}>
        <div className="cm-row">
          <strong>Version {v.version_number} · {v.language_code}</strong>
          <span>{versionStatus(v)}{template.status==='published'&&versions.latest_usable_versions?.[v.language_code]===v.version_number?' · Latest available':''}</span>
          <button type="button" disabled={creatingRevision||workspaceBusy||v.id===version?.id} onClick={()=>{if(confirmSwitch('Switch version? Unsaved edits will be discarded.'))setSelected(v.id)}}>{v.id===version?.id?'Viewing':'View version'}</button>
        </div>
        <p>Created: {versionDate(v.created_at)}{(v.activated_at||v.published_at)&&<> · Available since: {versionDate(v.activated_at||v.published_at)}</>}</p>
      </div>)}
    </section>
    {(workspaceBusy||creatingRevision)&&<p role="status">Finish the active operation before switching versions or leaving the workspace.</p>}
    <Pager page={page} pagination={versions.pagination} change={next=>{if(confirmSwitch('Change version page? Unsaved edits will be discarded.')){setSelected(null);setPage(next)}}}/>
  </>
}
