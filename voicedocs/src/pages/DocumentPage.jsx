import { getApiFieldErrors, getApiErrorMessage } from '../lib/api'
import PageBackButton from '../components/PageBackButton'
import UnsavedChangesDialog from '../components/UnsavedChangesDialog'
import AIContentWarning from '../components/formatting/AIContentWarning'
import ThemeToggle from '../components/ThemeToggle'
import '../components/legal-workspace.css'
import '../features/dashboard/home.css'
import './documentEditorV2.css'
import { isOrganizationAdmin } from '../features/current-user/isOrganizationAdmin'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Clock3, Download, FileText, Save, Trash2, Sparkles, History, RotateCcw, ExternalLink, Archive, X, LoaderCircle, PanelLeft, PanelRight, Settings2, Cloud, CheckCircle } from 'lucide-react'
import { useNavigate, useParams, useBlocker, useLocation } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import VoiceDictation from '../components/VoiceDictation'
import RichTextEditor from '../components/RichTextEditor'
import DocumentContentTabs from '../components/DocumentContentTabs'
import WorkspaceActivity from '../components/WorkspaceActivity'
import DocumentAssociationPicker from '../components/DocumentAssociationPicker'
import CaseCompletionPanel from '../features/cases/CaseCompletionPanel'
import { get, can } from '../features/clients/clientsApi'
import WorkspaceSidebar from '../components/WorkspaceSidebar'
import StorageStatus from '../components/StorageStatus'
import { getStorageStatus, storageLabel, needsBackup } from '../components/storageStatusUtils'
import { downloadDocumentPdf, downloadBlobFile } from '../features/documents/documentExport'
import { backupDocument, createDocument, deleteDocument, fetchDocument, requestDocumentEditAccess, updateDocument, formatDocument, checkLegalDraftCompleteness, fetchDocumentVersions, fetchDocumentVersion, createDocumentVersion, replaceDocumentVersion, backupDocumentVersion, exportDocumentDocx, fetchLegalDocumentCatalog, fetchDeletedDocumentVersions, deleteDocumentVersion, restoreDocumentVersion, permanentlyDeleteDocumentVersion } from '../features/documents/documentsApi'
import { fetchUserPreferences } from '../features/current-user/preferencesApi'
import { uploadBrowserRecording } from '../features/recordings/recordingsApi'


function versionLabel(version) {
  const labels = { pre_template_refresh: 'Preserved manual edits', template_improvement: 'AI improvement', template_local_format: 'Local formatting', ai_format: 'AI formatting', manual_save: 'Manual save' }
  return 'Version ' + version.version_number + ' · ' + (labels[version.version_source] || 'Saved version')
}

function formatDate(value) {
  if (!value) return 'Not available'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

const documentFormattingJobs = new Map()

export default function DocumentPage() {
  const { documentId } = useParams()
  const { user } = useAuth()
  return <DocumentWorkspace key={JSON.stringify([user?.account_id,user?.id,documentId])}/>
}

function DocumentWorkspace() {
  const { documentId } = useParams()
  // /documents/new is currently matched by a static route, so documentId can be undefined.
  const isNewDocument = !documentId || documentId === 'new'
  const [isDocumentTypePanelOpen, setIsDocumentTypePanelOpen] = useState(isNewDocument)
  const [editorPanel,setEditorPanel]=useState(isNewDocument?'details':'')
  const [navExpanded,setNavExpanded]=useState(()=>window.matchMedia('(min-width: 1001px)').matches)
  const [voiceActive,setVoiceActive]=useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const autoFormatRef = useRef(null)
  const saveInFlightRef = useRef(false)
  const { user } = useAuth()
  const jobKey = JSON.stringify([user?.account_id,user?.id,documentId])
  const mounted = useRef(false)
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[])
  const [association, setAssociation] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    return { client_id: params.get('client_id'), case_id: params.get('case_id') }
  })
  const [document, setDocument] = useState(null)
  const [title, setTitle] = useState('')
  const [titleError, setTitleError] = useState('')
  const titleInputRef = useRef(null)
  const [content, setContent] = useState('')
  const [formattedContent, setFormattedContent] = useState('')
  const [verifiedContent, setVerifiedContent] = useState(null)
  const [requiresVerification, setRequiresVerification] = useState(false)
  const [inlineWarning, setInlineWarning] = useState('')
  const [formatErrorMessage, setFormatErrorMessage] = useState('')
  const [versions, setVersions] = useState([])
  const [deletedVersions, setDeletedVersions] = useState([])
  const [isVersionTrashOpen, setIsVersionTrashOpen] = useState(false)
  const [selectedVersionId, setSelectedVersionId] = useState(null)

  const [activeTab, setActiveTab] = useState(()=>new URLSearchParams(window.location.search).get('tab')==='formatted'?'formatted':'original')
  const [isFormatting, setIsFormatting] = useState(false)
  const [draftProgress, setDraftProgress] = useState(0)
  const [draftProgressMessage, setDraftProgressMessage] = useState('Preparing your document…')
  const [isLoadingVersion, setIsLoadingVersion] = useState(false)
  const [isSavingVersion, setIsSavingVersion] = useState(false)
  const [isFormattedContentDirty, setIsFormattedContentDirty] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [defaultLanguage, setDefaultLanguage] = useState('en')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!error) return
    const timer = window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent('voicedocs:notification', {
        detail: { type: 'error', title: 'Something went wrong', message: error, documentId: document?.id, documentTitle: title.trim() || document?.title || '' },
      }))
      setError('')
    }, 0)
    return () => window.clearTimeout(timer)
  }, [error, document?.id, document?.title, title])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent('voicedocs:notification', {
        detail: { type: 'success', title: notice, documentId: document?.id, documentTitle: title.trim() || document?.title || '' },
      }))
      setNotice('')
    }, 0)
    return () => window.clearTimeout(timer)
  }, [notice, document?.id, document?.title, title])
  const [isRequestingAccess, setIsRequestingAccess] = useState(false)
  const [isDownloadMenuOpen, setIsDownloadMenuOpen] = useState(false)
  const [downloadFormat, setDownloadFormat] = useState('')
  const [pendingRecordings, setPendingRecordings] = useState([])
  const [isBackingUp, setIsBackingUp] = useState(false)
  const [legalCatalog, setLegalCatalog] = useState({ jurisdictions: [], categories: [] })
  const [isLegalCatalogLoading, setIsLegalCatalogLoading] = useState(true)
  const [formattingMode, setFormattingMode] = useState('general')
  const [documentMode, setDocumentMode] = useState('draft')
  const [legalPreflight, setLegalPreflight] = useState(null)
  const [legalPreflightAnswers, setLegalPreflightAnswers] = useState({})
  const [isLegalDetailsModalOpen, setIsLegalDetailsModalOpen] = useState(false)
  const [isContinuingLegalDraft, setIsContinuingLegalDraft] = useState(false)
  const [jurisdiction, setJurisdiction] = useState('IN')
  const [legalCategory, setLegalCategory] = useState('')
  const [legalDocumentType, setLegalDocumentType] = useState('')
  const contentTextareaRef = useRef(null)
  const draftFinishedEventRef = useRef(false)

  const selectedLegalCategory = legalCatalog.categories.find((item) => item.id === legalCategory)
  const legalMetadata = {
    formatting_mode: formattingMode,
    jurisdiction: formattingMode === 'legal' ? jurisdiction : null,
    legal_category: formattingMode === 'legal' ? legalCategory : null,
    document_type: formattingMode === 'legal' ? legalDocumentType : null,
  }
  const legalSelectionIsValid = formattingMode === 'general' || Boolean(jurisdiction === 'IN' && legalCategory && legalDocumentType)

  const isAccountAdmin = isOrganizationAdmin(user)
  // A newly opened draft belongs to the current user and must be editable
  // before it has a persisted owner_user_id from the API.
  const canManage = Boolean(isNewDocument || (document && (isAccountAdmin || document.owner_user_id === user?.id)))
  const canEdit = Boolean(isNewDocument || (document?.can_edit ?? canManage))
  const isTemplateDocument = document?.source_type === 'template'
  const originalTabLabel = isTemplateDocument ? 'Template Document' : document?.source_type === 'blank_case' ? 'Document' : 'Original Transcript'
  const canDelete = !isNewDocument && !document?.is_primary_case_document && (document?.can_delete ?? canManage)
  const selectedIsPreserved = versions.some(v => v.id === selectedVersionId && v.version_source === 'pre_template_refresh')
  const associationLocked = !isNewDocument && (isTemplateDocument || document?.source_type === 'blank_case')

  async function refreshCaseDocumentInPlace() {
    const refreshed = await fetchDocument(documentId)
    setDocument(refreshed)
    setContent(refreshed.content || '')
  }

  const loadDocument = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      let savedPreferences = {}
      try {
        savedPreferences = await fetchUserPreferences()
        setDefaultLanguage(savedPreferences.transcription_language || 'en')
        setJurisdiction(savedPreferences.jurisdiction_country || 'IN')
      } catch (preferencesError) {
        // A preferences endpoint/migration issue must not prevent document access.
        console.warn('Could not load speech preferences; using defaults.', preferencesError)
        setDefaultLanguage('en')
      }

      if (isNewDocument) {
        setDocument({ id: 'new', title: '', content: '', updated_at: null, owner_user_id: user?.id })
        setTitle('')
        setContent('')
        setFormattedContent('')
        setVersions([])
        setDeletedVersions([])
        setSelectedVersionId(null)
        setActiveTab(new URLSearchParams(window.location.search).get('tab')==='formatted'?'formatted':'original')
        setVoiceActive(false)
        setFormattingMode('general')
        setIsDocumentTypePanelOpen(true)
        setEditorPanel('details')
        setIsFormattedContentDirty(false)
        setDocumentMode('draft')
        setJurisdiction(savedPreferences.jurisdiction_country || 'IN')
        setLegalCategory('')
        setLegalDocumentType('')
        const params = new URLSearchParams(window.location.search)
        const caseId = params.get('case_id')
        if (caseId) {
          try {
            const [linkedCase, catalog] = await Promise.all([get('/cases/' + caseId), fetchLegalDocumentCatalog()])
            if (linkedCase.client_id !== params.get('client_id')) throw new Error('Case and client do not match.')
            const category = catalog.categories.find(item => item.id === linkedCase.legal_category)
            if (category) {
              const normalize = value => String(value || '').trim().toLowerCase()
              const type = category.document_types.find(item => normalize(item.id) === normalize(linkedCase.case_type) || normalize(item.label) === normalize(linkedCase.case_type))
              setFormattingMode('legal')
              setJurisdiction('IN')
              setLegalCategory(category.id)
              setLegalDocumentType(type?.id || '')
              if (!type) setNotice('Select a supported document type for this case.')
            }
          } catch {
            setError('Could not load case formatting details. Select the document type manually.')
          }
        }
        return
      }

      const result = await fetchDocument(documentId)
      setDocument(result)
      setTitle(result.title || '')
      setContent(result.content || '')
      setFormattingMode(result.formatting_mode || 'general')
      setIsFormattedContentDirty(false)
      setDocumentMode('draft')
      setJurisdiction(result.jurisdiction || savedPreferences.jurisdiction_country || 'IN')
      setIsDocumentTypePanelOpen(false)
      setEditorPanel(window.matchMedia('(min-width: 1051px)').matches ? 'details' : '')
      setLegalCategory(result.legal_category || '')
      setLegalDocumentType(result.document_type || '')
      setActiveTab(new URLSearchParams(window.location.search).get('tab')==='formatted'?'formatted':'original')
      setVoiceActive(false)
      try {
        const versionData = await fetchDocumentVersions(result.id)
        setVersions(versionData.items || [])
        setSelectedVersionId(versionData.active_version_id || null)
        try {
          const deletedData = await fetchDeletedDocumentVersions(result.id)
          setDeletedVersions(deletedData.items || [])
        } catch {
          setDeletedVersions([])
        }
        if (versionData.active_version_id) {
          const savedVersion = await fetchDocumentVersion(result.id, versionData.active_version_id)
          setFormattedContent(savedVersion.content_html || '')
        } else {
          setFormattedContent('')
        }
      } catch (versionError) {
        console.warn('Could not load formatted document versions.', versionError)
        setVersions([])
        setSelectedVersionId(null)
        setFormattedContent('')
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, { fallback: 'Could not load this document.' }))
    } finally {
      setIsLoading(false)
    }
  }, [documentId, isNewDocument, user])

  useEffect(() => {
    let cancelled = false
    fetchLegalDocumentCatalog()
      .then((catalog) => { if (!cancelled) setLegalCatalog(catalog) })
      .catch((catalogError) => {
        if (!cancelled) setError(getApiErrorMessage(catalogError, { fallback: 'Legal document options could not be loaded.' }))
      })
      .finally(() => { if (!cancelled) setIsLegalCatalogLoading(false) })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    let cancelled = false
    const startLoading = async () => {
      await Promise.resolve()
      if (!cancelled) await loadDocument()
    }
    void startLoading()
    return () => { cancelled = true }
  }, [loadDocument])

  function handleTranscriptInsert(transcript, recording = null, options = {}) {
    const editor = contentTextareaRef.current
    if (!editor) return
    if (!options.alreadyInserted && transcript?.trim()) editor.chain().focus().insertContent(transcript.trim()).run()
    if (recording?.blob?.size) {
      setPendingRecordings((current) => [...current, recording])
      setNotice('Transcription inserted. Audio will be saved to Google Drive when you create or save this document.')
    } else {
      setNotice('Transcription inserted. Save your document to keep the changes.')
    }
  }

  function handleLiveTranscriptInsert(phrase) {
    const editor = contentTextareaRef.current
    if (!editor || !phrase?.trim()) return
    editor.chain().focus().insertContent(`${phrase.trim()} `).run()
  }

  async function savePendingRecordings(savedDocumentId) {
    if (!pendingRecordings.length) return false
    let backupPending = false
    for (const recording of pendingRecordings) {
      const formData = new FormData()
      formData.append('file', recording.blob, recording.filename)
      formData.append('transcript', recording.transcript || '')
      const uploadResult = await uploadBrowserRecording(formData, {
        duration: recording.duration,
        language: recording.language,
        documentId: savedDocumentId,
      })
      if (uploadResult.backup_status !== 'backed_up') backupPending = true
      // Remove each successful upload immediately so retrying after a later
      // failure does not create duplicate Drive recordings.
      setPendingRecordings((current) => current.filter((item) => item !== recording))
    }
    return backupPending
  }

  async function handleSave(event, { forFormatting = false } = {}) {
    event?.preventDefault()
    if (!canEdit || saveInFlightRef.current || editorBusy || voiceActive || (!forFormatting && activeTab==='formatted'&&(!isFormattedContentDirty))) return
    if (!forFormatting && activeTab === 'formatted' && requiresVerification) {
      setInlineWarning('Please click Verify and review the formatted content before saving.')
      return
    }
    if (!title.trim()) {
      setTitleError('Document title is required.')
      titleInputRef.current?.focus()
      return
    }
    if (!legalSelectionIsValid) {
      setError('Select a legal category and document type before saving.')
      return
    }
    const createCase = Boolean(isNewDocument && association.client_id && !association.case_id && formattingMode === 'legal' && can(user, 'clients.view') && can(user, 'cases.create') && can(user, 'cases.view') && window.confirm('Create a new case for this client using the selected legal category and document type? Cancel saves the document against the client only.'))
    saveInFlightRef.current = true
    setIsSaving(true)
    setError('')
    setNotice('')
    try {
      if (!forFormatting && !isNewDocument && activeTab === 'formatted' && (selectedVersionId || isFormattedContentDirty)) {
        if (originalContentDirty) {
          const updatedOriginal = await updateDocument(documentId, { title: title.trim(), content, ...legalMetadata })
          setDocument(updatedOriginal)
        }
        const audioBackupPending = await savePendingRecordings(documentId)
        const savedVersion = !selectedVersionId || isTemplateDocument || selectedIsPreserved
          ? await createDocumentVersion(documentId, formattedContent)
          : await replaceDocumentVersion(documentId, selectedVersionId, formattedContent)
        setFormattedContent(savedVersion.content_html || formattedContent)
        setIsFormattedContentDirty(false)
        setSelectedVersionId(savedVersion.id)
        setDocument(current => ({...current, active_format_version_id: savedVersion.id}))
        setVersions(current => [{...current.find(item => item.id === savedVersion.id), ...savedVersion, version_source: 'manual_save', storage_status: undefined}, ...current.filter(item => item.id !== savedVersion.id)].sort((a,b) => b.version_number-a.version_number))
        setNotice(savedVersion.backup_status === 'backed_up' && !audioBackupPending
          ? 'Formatted version saved and backed up to Google Drive.'
          : 'Formatted version saved in DocsBee. A Google Drive backup is pending.')
        return true
      }
      const updated = isNewDocument
        ? await createDocument({ title: title.trim(), content, ...legalMetadata, create_case: createCase, ...(user?.account_id && ((user.role?.is_system_role && user.role?.name?.toLowerCase() === 'admin') || user.permission_codes?.includes('clients.view')) ? association : {}) })
        : originalContentDirty ? await updateDocument(documentId, { title: title.trim(), content, ...legalMetadata }) : document
      setDocument(updated)
      setTitle(updated.title)
      setContent(updated.content)
      try {
        const audioPending = await savePendingRecordings(updated.id)
        const refreshed = audioPending || pendingRecordings.length ? await fetchDocument(updated.id) : updated
        setDocument(refreshed)
        setNotice(refreshed.backup_status === 'backed_up' && refreshed.audio_backup_status !== 'not_backed_up' && !audioPending
          ? (isNewDocument ? 'Document and audio saved to Google Drive.' : 'Changes saved to Google Drive.')
          : 'Saved in DocsBee database. Google Drive backup is pending; use Back up to Google Drive when available.')
      } catch (audioError) {
        setError(getApiErrorMessage(audioError, { fallback: 'The document was saved, but audio upload failed. Your pending audio can be backed up later.' }))
      }
      if (isNewDocument && !forFormatting) {
        setIsDocumentTypePanelOpen(false)
        allowNavigationRef.current = true
        navigate(`/documents/${updated.id}`, { replace: true })
      }
      return forFormatting ? updated : true
    } catch (requestError) {
      const fields = getApiFieldErrors(requestError)
      if (fields.title) {
        setTitleError(fields.title)
        requestAnimationFrame(() => titleInputRef.current?.focus())
      }
      setError(getApiErrorMessage(requestError, { fallback: 'Could not save your changes.' }))
    } finally {
      saveInFlightRef.current = false
      setIsSaving(false)
    }
  }

  function publishDraftProgress(progress, message) {
    setDraftProgress(progress)
    setDraftProgressMessage(message)
    window.dispatchEvent(new CustomEvent('voicedocs:legal-draft-progress', {
      detail: { documentId: document?.id, title: title.trim() || document?.title || 'Preparing legal document', progress, message },
    }))
  }

  async function generateLegalDraft(legalDraftDetails = {}, sourceDocument = document) {
    const job = {status:'processing'}
    documentFormattingJobs.set(jobKey,job)
    draftFinishedEventRef.current = false
    window.dispatchEvent(new CustomEvent('voicedocs:legal-draft-started', {
      detail: { documentId: sourceDocument.id, title: title.trim() || sourceDocument.title || 'Preparing legal document', progress: 60, message: 'Starting legal draft preparation…' },
    }))
    publishDraftProgress(72, 'AI is preparing your document…')
    try {
      const result = await formatDocument(sourceDocument.id, {
        ...legalMetadata,
        drafting_mode: !isTemplateDocument && formattingMode === 'legal' && documentMode === 'draft',
        document_mode: isTemplateDocument ? 'format' : documentMode,
        legal_draft_details: isTemplateDocument ? {} : legalDraftDetails,
      })
      job.status='completed';job.content=result.content_html || ''
      publishDraftProgress(90, 'Applying document formatting…')
      if(mounted.current&&!job.discarded){
      setVerifiedContent(null)
      setRequiresVerification(true)
      setFormattedContent(result.content_html || '')
      setIsFormattedContentDirty(true)
      setSelectedVersionId(null)
      publishDraftProgress(96, 'Preparing the review…')
      setActiveTab('formatted')
      setIsDocumentTypePanelOpen(false)
      setNotice('Review, verify and save the formatted document.')
      publishDraftProgress(100, 'Your document is ready for review.')
      if(documentFormattingJobs.get(jobKey)===job)documentFormattingJobs.delete(jobKey)
      }
      const backupPending = false
      draftFinishedEventRef.current = true
      window.dispatchEvent(new CustomEvent('voicedocs:legal-draft-finished', {
        detail: { documentId: sourceDocument.id, title: title.trim() || sourceDocument.title, status: 'ready', backupPending },
      }))
    } catch (draftError) {
      job.status='failed';job.error=getApiErrorMessage(draftError)
      if(mounted.current&&documentFormattingJobs.get(jobKey)===job)documentFormattingJobs.delete(jobKey)
      draftFinishedEventRef.current = true
      window.dispatchEvent(new CustomEvent('voicedocs:legal-draft-finished', {
        detail: { documentId: sourceDocument.id, title: title.trim() || sourceDocument.title, status: 'failed' },
      }))
      throw draftError
    }
  }

  useEffect(()=>{
    if(isLoading||!canEdit)return
    const job=documentFormattingJobs.get(jobKey)
    if(!job)return
    const restore=()=>{
      if(job.status==='processing'){setIsFormatting(true);return}
      setIsFormatting(false)
      if(job.status==='completed'&&!job.discarded){
        setVerifiedContent(null);setRequiresVerification(true)
        setFormattedContent(job.content);setIsFormattedContentDirty(true)
        setSelectedVersionId(null);setActiveTab('formatted')
      }else if(job.status==='failed')setFormatErrorMessage(job.error)
      if(documentFormattingJobs.get(jobKey)===job)documentFormattingJobs.delete(jobKey)
    }
    restore()
    if(job.status!=='processing')return
    const timer=window.setInterval(()=>{if(job.status!=='processing'){window.clearInterval(timer);restore()}},300)
    return()=>window.clearInterval(timer)
  },[jobKey,isLoading,canEdit])

  async function handleFormatDocument() {
    if (!canEdit || saveInFlightRef.current || editorBusy || voiceActive || documentFormattingJobs.has(jobKey) || !title.trim() || (!isNewDocument && !document?.id)) return
    if (isFormattedContentDirty && !window.confirm('Generate a new formatted version and discard unsaved changes in the selected draft?')) return
    let sourceDocument = document
    if (originalDirty) {
      setInlineWarning('Saving original document before AI formatting…')
      sourceDocument = await handleSave(undefined, { forFormatting: true })
      if (!sourceDocument) { setInlineWarning('Could not save the original document. Please retry.'); return }
      setInlineWarning('')
      if (isNewDocument) {
        allowNavigationRef.current = true
        navigate(`/documents/${sourceDocument.id}`, { replace: true, state: { autoFormat: true } })
        return
      }
    }
    setFormatErrorMessage('')
    setIsFormatting(true); setActiveTab('formatted'); setError(''); setNotice(''); setLegalPreflight(null)
    draftFinishedEventRef.current = false
    publishDraftProgress(8, 'Checking document settings…')
    window.dispatchEvent(new CustomEvent('voicedocs:legal-draft-started', {
      detail: { documentId: document.id, title: title.trim() || document.title || 'Preparing legal document', progress: 8, message: 'Checking document settings…' },
    }))
    try {
      if (!legalSelectionIsValid) throw new Error('Select a legal category and document type before formatting.')
      publishDraftProgress(48, 'Checking required legal information…')
      if (!isTemplateDocument && formattingMode === 'legal' && documentMode === 'draft') {
        const assessment = await checkLegalDraftCompleteness(sourceDocument.id)
        publishDraftProgress(58, 'Completeness check finished…')
        if (assessment.status === 'needs_information') { window.dispatchEvent(new CustomEvent('voicedocs:legal-draft-dismissed', { detail: { documentId: document.id } })); setLegalPreflight(assessment); setLegalPreflightAnswers({}); setIsLegalDetailsModalOpen(false); setNotice(''); return }
      }
      await generateLegalDraft({}, sourceDocument)
    } catch (formatError) { if (!draftFinishedEventRef.current) window.dispatchEvent(new CustomEvent('voicedocs:legal-draft-finished', { detail: { documentId: document.id, title: title.trim() || document.title, status: 'failed' } })); setFormatErrorMessage(getApiErrorMessage(formatError, { fallback: 'Could not format this document. Please try again.' })) }
    finally { setIsFormatting(false); setDraftProgress(0) }
  }

  async function handleContinueLegalDraft(allowPlaceholders = false) {
    if (!legalPreflight || !document?.id) return
    if (originalDirty) { setError('Save the original document before continuing legal drafting.'); return }
    setIsContinuingLegalDraft(true); setDraftProgress(12); setDraftProgressMessage('Preparing the details you supplied…'); setError('')
    try {
      const placeholderValues = {
        notice_date: '[नोटीसची तारीख]',
        recipient_full_address: '[प्राप्तकर्त्याचा संपूर्ण पत्ता व पिनकोड]',
        sender_full_address: '[पाठविणाऱ्याचा संपूर्ण पत्ता]',
        dishonour_information_received_date: '[बँकेचा मेमो/अनादराची माहिती मिळाल्याची तारीख]',
        cheque_validity_confirmation: '[धनादेश वैधता कालावधीतील सादरीकरणाची पुष्टी]',
      }
      const unansweredRequired = legalPreflight.missing_information.filter((item) => item.importance.startsWith('required') && !(legalPreflightAnswers[item.field] || '').trim())
      if (unansweredRequired.length && !allowPlaceholders) {
        setError('Please fill the required details, or choose Generate Draft with Placeholders.')
        return
      }
      const legalDraftDetails = {}
      for (const item of legalPreflight.missing_information) {
        const answer = (legalPreflightAnswers[item.field] || '').trim()
        if (answer) legalDraftDetails[item.field] = answer
        else if (allowPlaceholders) legalDraftDetails[item.field] = placeholderValues[item.field] || '[माहिती उपलब्ध नाही — अंतिम वापरापूर्वी भरा]'
      }
      await generateLegalDraft(legalDraftDetails)
      setLegalPreflight(null); setLegalPreflightAnswers({}); setIsLegalDetailsModalOpen(false)
      if (allowPlaceholders && Object.values(legalDraftDetails).some((value) => value.startsWith('['))) {
        setNotice('Draft generated with clearly marked missing-information placeholders. Complete and legally review them before use.')
      }
    } catch (draftError) { setError(getApiErrorMessage(draftError, { fallback: 'Could not continue legal drafting.' })) }
    finally { setIsContinuingLegalDraft(false); setDraftProgress(0) }
  }

  async function handleBackupFormattedVersion() {
    if (!document?.id || !selectedVersionId) return
    setIsSavingVersion(true)
    setError('')
    setNotice('')
    try {
      await backupDocumentVersion(document.id, selectedVersionId)
      const versionData = await fetchDocumentVersions(document.id)
      setVersions(versionData.items || [])
      setNotice('Formatted version backed up to Google Drive. DocsBee database copy is retained.')
    } catch (backupError) {
      setError(getApiErrorMessage(backupError, { fallback: 'Formatted version backup failed. It remains saved in DocsBee.' }))
    } finally {
      setIsSavingVersion(false)
    }
  }

  async function handleViewVersion(versionId) {
    if (!versionId || editorBusy || voiceActive) return false
    if (versionId === selectedVersionId) return true
    setError('')
    setIsLoadingVersion(true)
    try {
      const selected = await fetchDocumentVersion(document.id, versionId)
      setSelectedVersionId(versionId)
      setFormattedContent(selected.content_html || ''); setRequiresVerification(false); setInlineWarning('')
      setIsFormattedContentDirty(false)
      return true
    } catch (loadError) {
      setError(getApiErrorMessage(loadError, { fallback: 'Could not load that formatted version.' }))
      return false
    } finally { setIsLoadingVersion(false) }
  }

  async function handleSelectVersion(versionId) {
    if (!versionId || !canEdit || editorBusy || voiceActive) return false
    if (versionId === selectedVersionId) return true
    if (isFormattedContentDirty && !window.confirm('Discard unsaved formatted edits and open another version?')) return false
    setError('')
    setIsLoadingVersion(true)
    try {
      // Browsing history is local to this editor; saving a version changes the active version.
      const selected = await fetchDocumentVersion(document.id, versionId)
      setSelectedVersionId(versionId)
      setFormattedContent(selected.content_html || ''); setRequiresVerification(false); setInlineWarning('')
      setIsFormattedContentDirty(false)
      setNotice(`Loaded formatted version ${selected.version_number}.`)
      return true
    } catch (loadError) {
      setError(getApiErrorMessage(loadError, { fallback: 'Could not load that formatted version.' }))
      return false
    } finally {
      setIsLoadingVersion(false)
    }
  }

  async function handleDeleteVersion() {
    if (!canManage || !selectedVersionId) return
    const selected = versions.find((item) => item.id === selectedVersionId)
    if (!selected) return
    if (!window.confirm(formattingMode === 'legal' ? 'Delete this formatted legal draft? The original transcript will remain available, and this draft can be restored from Version Trash for 30 days.' : `Move formatted version ${selected.version_number} to Version Trash?`)) return
    setIsSavingVersion(true)
    setError('')
    setNotice('')
    try {
      await deleteDocumentVersion(document.id, selectedVersionId)
      const [versionData, deletedData] = await Promise.all([
        fetchDocumentVersions(document.id),
        fetchDeletedDocumentVersions(document.id),
      ])
      setVersions(versionData.items || [])
      setDeletedVersions(deletedData.items || [])
      if (versionData.active_version_id) {
        const active = await fetchDocumentVersion(document.id, versionData.active_version_id)
        setSelectedVersionId(active.id)
        setFormattedContent(active.content_html || '')
      } else {
        setSelectedVersionId(null)
        setFormattedContent('')
        setActiveTab('original')
      }
      setIsFormattedContentDirty(false)
      setNotice(formattingMode === 'legal' ? 'Draft legal document moved to Version Trash. The original transcript is unchanged.' : 'Formatted version moved to Version Trash.')
    } catch (deleteError) {
      setError(getApiErrorMessage(deleteError, { fallback: 'Could not move this version to Trash.' }))
    } finally {
      setIsSavingVersion(false)
    }
  }

  async function handleRestoreVersion(versionId) {
    setIsSavingVersion(true)
    setError('')
    try {
      await restoreDocumentVersion(document.id, versionId)
      const [versionData, deletedData] = await Promise.all([
        fetchDocumentVersions(document.id),
        fetchDeletedDocumentVersions(document.id),
      ])
      setVersions(versionData.items || [])
      setDeletedVersions(deletedData.items || [])
      setNotice('Formatted version restored. Back it up to Google Drive when ready.')
    } catch (restoreError) {
      setError(getApiErrorMessage(restoreError, { fallback: 'Could not restore this version.' }))
    } finally {
      setIsSavingVersion(false)
    }
  }

  async function handlePermanentlyDeleteVersion(version) {
    if (!window.confirm(`Permanently delete formatted version ${version.version_number}? This cannot be undone.`)) return
    setIsSavingVersion(true)
    setError('')
    try {
      await permanentlyDeleteDocumentVersion(document.id, version.id)
      const deletedData = await fetchDeletedDocumentVersions(document.id)
      setDeletedVersions(deletedData.items || [])
      setNotice(`Formatted version ${version.version_number} permanently deleted.`)
    } catch (deleteError) {
      setError(getApiErrorMessage(deleteError, { fallback: 'Could not permanently delete this version.' }))
    } finally {
      setIsSavingVersion(false)
    }
  }

  async function handleBackup() {
    if (!document?.id || document.id === 'new') return
    setIsBackingUp(true)
    setError('')
    setNotice('')
    try {
      const result = await backupDocument(document.id)
      const refreshed = await fetchDocument(document.id)
      setDocument({ ...refreshed, audio_backup_status: result.audio_backup_status })
      setContent(refreshed.content || '')
      setNotice(result.audio_pending
        ? `Document backed up. ${result.audio_pending} audio file(s) still need backup; you can retry.`
        : 'Document and associated audio are backed up to Google Drive. DocsBee database copies are retained.')
    } catch (backupError) {
      setError(getApiErrorMessage(backupError, { fallback: 'Backup failed. Your document and audio remain stored in DocsBee.' }))
    } finally {
      setIsBackingUp(false)
    }
  }

  async function handleRequestEditAccess() {
    setIsRequestingAccess(true)
    setError('')
    setNotice('')
    try {
      const result = await requestDocumentEditAccess(documentId)
      setNotice(result.edit_request_status === 'pending' ? 'Your edit access request has been sent to the document owner.' : 'Your edit access request was submitted.')
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, { fallback: 'Could not request edit access.' }))
    } finally {
      setIsRequestingAccess(false)
    }
  }

  async function handleDelete() {
    if (!canDelete) return
    if (!window.confirm('Move this document to Trash? You can restore it later. Its Google Drive backups will be removed.')) return
    try {
      await deleteDocument(documentId)
      navigate('/', { replace: true })
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, { fallback: 'Could not delete this document.' }))
    }
  }

  async function handleDownload(format) {
    if(canEdit && dirty){setError('Save your changes before exporting the document.');return}
    if(activeTab==='formatted' && canEdit && requiresVerification){setInlineWarning('Please verify the formatted content before exporting.');return}
    setDownloadFormat(format)
    setError('')
    setNotice('')
    try {
      const exportTitle = canEdit ? title : document.title
      const exportContent = activeTab === 'formatted' ? formattedContent : (canEdit ? content : document.content)
      if (format === 'pdf') {
        await downloadDocumentPdf(exportTitle, exportContent, document.document_language || defaultLanguage)
      } else {
        if (!document?.id || document.id === 'new') {
          throw new Error('Save the document before downloading it as Word.')
        }
        const blob = await exportDocumentDocx(document.id, exportContent)
        downloadBlobFile(blob, exportTitle)
      }
      setNotice(format === 'pdf' ? 'PDF document download started.' : 'Word document download started.')
    } catch (downloadError) {
      console.error('Document export failed:', downloadError)
      setError('Could not generate the download. Please try again.')
    } finally {
      setDownloadFormat('')
      setIsDownloadMenuOpen(false)
    }
  }

  const editorBusy=isSaving||isFormatting||isContinuingLegalDraft||isSavingVersion||isBackingUp||isLoadingVersion||isRequestingAccess||Boolean(downloadFormat)
  const originalContentDirty=Boolean(isNewDocument||title!==document?.title||content!==(document?.content||'')||formattingMode!==(document?.formatting_mode||'general')||(formattingMode==='legal'&&(legalCategory!==(document?.legal_category||'')||legalDocumentType!==(document?.document_type||'')||jurisdiction!==document?.jurisdiction)))
  const originalDirty=originalContentDirty||pendingRecordings.length>0
  const dirty=originalDirty||isFormattedContentDirty
  const allowNavigationRef=useRef(false)
  useEffect(()=>{allowNavigationRef.current=false},[documentId])
  const blocker=useBlocker(({currentLocation,nextLocation})=>canEdit&&dirty&&!isLoading&&!allowNavigationRef.current&&(currentLocation.pathname!==nextLocation.pathname||currentLocation.search!==nextLocation.search))
  useEffect(()=>{
    if(!canEdit||!dirty||isLoading)return
    const warn=event=>{event.preventDefault();event.returnValue=''}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[canEdit,dirty,isLoading])
  async function saveAndLeave(){
    const saved=await handleSave()
    if(saved&&blocker.state==='blocked')blocker.proceed()
  }
  useEffect(()=>{
    if (!location.state?.autoFormat || isLoading || isNewDocument || !document || document.id !== documentId || editorBusy || !legalSelectionIsValid || autoFormatRef.current === documentId) return
    autoFormatRef.current = documentId
    void handleFormatDocument()
    // The route state requests a single formatting run after the new document loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[location.state, isLoading, isNewDocument, document, documentId, editorBusy, legalSelectionIsValid])
  function changeEditorTab(next){
    if(voiceActive||editorBusy||next===activeTab)return
    setActiveTab(next)
    if(next==='formatted'&&!selectedVersionId&&!isFormattedContentDirty)setEditorPanel('versions')
  }

  if (isLoading) {
    return (
      <main className="document-page-shell workspace-with-sidebar">
        <WorkspaceSidebar dashboard/>
                <section className="document-page-content"><div className="documents-state"><LoaderCircle className="app-loading-spinner" size={30} /><span>Opening your document…</span></div></section>
      </main>
    )
  }

  if (error && !document) {
    return (
      <main className="document-page-shell">
        <div className="document-editor-card">
          {document && !isNewDocument && (associationLocked || document.case_title) && <p className="editor-hint">{document.is_primary_case_document ? 'Primary document · Protected' : isTemplateDocument ? 'Supporting document' : document.source_type === 'blank_case' ? 'Blank case document' : 'Case document'}{document.document_language ? ' · ' + document.document_language.toUpperCase() : ''}{document.case_title ? ' · ' + document.case_title : ''}{associationLocked ? ' · Case association locked' : ''}</p>}
          <p className="alert alert-error" role="alert">{error}</p>
          <PageBackButton fallback="/documents"/>
        </div>
      </main>
    )
  }

  if (!document) {
    return (
      <main className="document-page-shell workspace-with-sidebar">
        <WorkspaceSidebar dashboard/>
        <section className="document-page-content">
          <div className="document-editor-card"><p className="alert alert-error">The document could not be opened. Please return to your documents and try again.</p><PageBackButton fallback="/documents"/></div>
        </section>
      </main>
    )
  }

  return (
    <main className={'document-page-shell workspace-with-sidebar de-shell vd-sidebar-theme '+(navExpanded?'de-nav-expanded':'vd-collapsed')}>{blocker.state==='blocked'&&<UnsavedChangesDialog busy={editorBusy&&!isFormatting&&!isContinuingLegalDraft} saveDisabled={isNewDocument||isFormatting||isContinuingLegalDraft||voiceActive} onSave={saveAndLeave} onStay={()=>blocker.reset()} onDiscard={()=>{const job=documentFormattingJobs.get(jobKey);if(job){job.discarded=true;documentFormattingJobs.delete(jobKey)}blocker.proceed()}}/>} 
      <WorkspaceSidebar dashboard/>

      <section className="document-page-content">
        {(isFormatting || isContinuingLegalDraft) && <WorkspaceActivity title="Preparing your draft" detail={draftProgressMessage} progress={draftProgress} />}
        {!isFormatting && !isContinuingLegalDraft && (isSaving || isBackingUp || Boolean(downloadFormat) || isSavingVersion || isRequestingAccess || isLoadingVersion) && (
          <WorkspaceActivity
            title={isSaving ? 'Saving document…' : isBackingUp ? 'Backing up to Google Drive…' : downloadFormat ? `Preparing ${downloadFormat.toUpperCase()} download…` : isSavingVersion ? 'Saving formatted version…' : isRequestingAccess ? 'Sending access request…' : 'Loading formatted version…'}
            detail="Please wait while DocsBee completes this action."
          />
        )}
        <div className="document-editor-card legal-word-workspace de-workspace">
          <header className="de-header">
            <div className="de-heading">
              <button className="icon-button de-nav-toggle" type="button" onClick={()=>setNavExpanded(v=>!v)} aria-expanded={navExpanded} aria-label={navExpanded?'Collapse sidebar':'Expand sidebar'}><PanelLeft size={19}/></button>
              <PageBackButton fallback={document.case_id?`/cases/${document.case_id}`:"/documents"}/>
              <div className="de-title">
                {canEdit?<form id="document-editor-form" onSubmit={handleSave} noValidate><input ref={titleInputRef} id="edit-document-title" aria-label="Document title (required)" aria-invalid={Boolean(titleError)} onBlur={event=>setTitleError(event.target.value.trim()?'':'Document title is required.')} aria-describedby={titleError?"document-title-error":undefined} value={title} onChange={event=>{setTitle(event.target.value);if(titleError)setTitleError(event.target.value.trim()?'':'Document title is required.')}} maxLength={255} required placeholder="Enter document title" disabled={editorBusy} style={titleError?{borderColor:"#dc2626",outline:"1px solid #dc2626"}:undefined}/>{titleError&&<p id="document-title-error" role="alert" style={{color:"#dc2626",fontSize:12,margin:"4px 0 0"}}>{titleError}</p>}</form>:<h1>{document.title}</h1>}
                <div className="de-save-state" role="status">{!canEdit?<><FileText size={13}/> View only</>:isSaving?<><LoaderCircle className="app-loading-spinner" size={13}/> Saving…</>:dirty?<><Clock3 size={13}/> {isNewDocument?'Not yet created':'Unsaved changes'}</>:<><CheckCircle size={13}/> Saved</>}<span>· {document.is_primary_case_document?'Primary case document · Protected':isTemplateDocument?'Template document':'Document'}</span></div>
              </div>
            </div>
            <div className="de-header-actions"><ThemeToggle/>
              {!isNewDocument && document.drive_web_view_link && (
                <a className="icon-button" href={document.drive_web_view_link} target="_blank" rel="noreferrer" title="Open in Google Drive" aria-label="Open in Google Drive"><ExternalLink size={17} /></a>
              )}
              {!isNewDocument && canEdit && (
                <button className="de-action de-format" type="button" onClick={handleFormatDocument} disabled={editorBusy||voiceActive||!title.trim()||!content.trim()||!legalSelectionIsValid}><Sparkles size={17}/>{isTemplateDocument?'Improve document':formattingMode==='legal'?'Draft legal document':'Format document'}</button>
              )}
              {canEdit && (
                <button className="de-action de-save" type="submit" form="document-editor-form" disabled={editorBusy||voiceActive||(!isNewDocument&&!title.trim())||(!legalSelectionIsValid&&(!isNewDocument||Boolean(title.trim())))||(activeTab==='formatted'&&(!isFormattedContentDirty))}><Save size={17}/>{isSaving?'Saving…':isNewDocument?'Create document':activeTab==='formatted'?'Save formatted document':'Save document'}</button>
              )}
              <div className="document-download-wrap">
                <button
                  className="secondary-button document-download-button"
                  type="button"
                  onClick={() => setIsDownloadMenuOpen((open) => !open)}
                  aria-expanded={isDownloadMenuOpen}
                  aria-haspopup="menu"
                  disabled={Boolean(downloadFormat)||editorBusy||voiceActive}
                >
                  <Download size={17} /> <span>Export</span>
                </button>
                {isDownloadMenuOpen && (
                  <div className="document-download-menu" role="menu" aria-label="Choose download format">
                    <button type="button" role="menuitem" onClick={() => void handleDownload('pdf')} disabled={Boolean(downloadFormat)||editorBusy||voiceActive}>
                      <FileText size={16} /> Download as PDF
                    </button>
                    <button type="button" role="menuitem" onClick={() => void handleDownload('word')} disabled={isNewDocument||Boolean(downloadFormat)||editorBusy||voiceActive}>
                      <FileText size={16} /> Download as Word (.docx)
                    </button>
                  </div>
                )}
              </div>
              {!canEdit && <button className="de-action de-save" type="button" onClick={handleRequestEditAccess} disabled={editorBusy}>{isRequestingAccess?'Sending request…':'Request edit access'}</button>}
              {canDelete && (
                <button className="icon-button delete-button" type="button" onClick={handleDelete} disabled={editorBusy||voiceActive} title="Delete document" aria-label="Delete document">
                  <Trash2 size={17} />
                </button>
              )}
            </div>

            <div className="de-header-status">{!isNewDocument&&<><Clock3 size={13}/><span>Last updated {formatDate(document.updated_at)}</span><span className="storage-status-group"><StorageStatus item={document}/>{document.audio_backup_status==='not_backed_up'&&<StorageStatus item={{backup_status:'not_backed_up'}} label="Audio" compact/>}</span></>}</div>
          </header>
          <div className="de-tabbar">
            {!isNewDocument?<DocumentContentTabs activeTab={activeTab} onChange={changeEditorTab} originalLabel={originalTabLabel} disabled={voiceActive||editorBusy}/>:<span className="de-new-tab">New document</span>}
            <div className="de-panel-buttons"><button type="button" className={'de-panel-button '+(editorPanel==='details'?'active':'')} onClick={()=>setEditorPanel(v=>v==='details'?'':'details')} aria-expanded={editorPanel==='details'}><Settings2 size={16}/> Details</button>{!isNewDocument&&<button type="button" className={'de-panel-button '+(editorPanel==='versions'?'active':'')} onClick={()=>setEditorPanel(v=>v==='versions'?'':'versions')} aria-expanded={editorPanel==='versions'}><History size={16}/> Versions</button>}<button type="button" className="icon-button" aria-label="Toggle details panel" aria-expanded={Boolean(editorPanel)} onClick={()=>setEditorPanel(v=>v?'':'details')}><PanelRight size={17}/></button></div>
          </div>
          {(isFormatting||isContinuingLegalDraft)&&<p role="status" className="de-hint">Formatting is in progress. You can continue working in DocsBee, but please do not refresh the page or close this browser tab until formatting is complete.</p>}
          {editorBusy&&<div className="de-progress" role="status"><LoaderCircle size={16} className="app-loading-spinner"/>{isFormatting||isContinuingLegalDraft?draftProgressMessage:isSaving?'Saving document…':isBackingUp?'Backing up…':isLoadingVersion?'Loading formatted version…':isRequestingAccess?'Sending access request…':downloadFormat?'Preparing download…':'Updating formatted version…'}{(isFormatting||isContinuingLegalDraft)&&<progress max="100" value={draftProgress}/>}</div>}
          {isVersionTrashOpen && canManage && (
            <div className="legal-details-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setIsVersionTrashOpen(false) }}>
              <section className="legal-details-modal version-trash-modal" role="dialog" aria-modal="true" aria-labelledby="version-trash-title">
                <div className="legal-details-modal-heading">
                  <div><h2 id="version-trash-title">Deleted drafts</h2><p>Restore a deleted formatted version or permanently delete it.</p></div>
                  <button className="legal-details-modal-close" type="button" onClick={() => setIsVersionTrashOpen(false)} aria-label="Close deleted drafts">×</button>
                </div>
                {deletedVersions.length === 0 ? <p className="version-trash-empty">No deleted drafts.</p> : deletedVersions.map((version) => (
                  <div className="version-trash-row" key={version.id}>
                    <span>Version {version.version_number} · Deleted {formatDate(version.deleted_at)}</span>
                    <div>
                      <button className="secondary-button" type="button" onClick={() => void handleRestoreVersion(version.id)} disabled={isSavingVersion}><RotateCcw size={14} /> Restore</button>
                      <button className="danger-button" type="button" onClick={() => void handlePermanentlyDeleteVersion(version)} disabled={isSavingVersion}><Trash2 size={14} /> Delete permanently</button>
                    </div>
                  </div>
                ))}
              </section>
            </div>
          )}
          {legalPreflight && !isLegalDetailsModalOpen && (
            <div className="legal-details-modal-backdrop" role="presentation">
              <section className="legal-details-modal legal-preflight-choice-modal" role="dialog" aria-modal="true" aria-labelledby="legal-preflight-title">
                <div className="legal-details-modal-heading">
                  <h2 id="legal-preflight-title">Missing information before legal drafting</h2>
                  <button
                    type="button"
                    className="legal-details-modal-close"
                    onClick={() => { setLegalPreflight(null); setIsLegalDetailsModalOpen(false); setError('') }}
                    aria-label="Close missing information dialog"
                    title="Close"
                  >
                    <X size={18} />
                  </button>
                </div>
                <p>DocsBee found details that may be needed. Add the missing details, or generate a draft with clearly marked placeholders. This check does not certify legal compliance.</p>
                <div className="document-sticky-actions">
                  <button type="button" className="primary-button" onClick={() => { setError(''); setIsLegalDetailsModalOpen(true) }} disabled={isContinuingLegalDraft}>Add Missing Details</button>
                  <button type="button" className="secondary-button" onClick={() => void handleContinueLegalDraft(true)} disabled={isContinuingLegalDraft}>{isContinuingLegalDraft ? "Preparing draft…" : "Generate Draft with Placeholders"}</button>
                  <button type="button" className="secondary-button" onClick={() => setLegalPreflight(null)} disabled={isContinuingLegalDraft}>Cancel</button>
                </div>
                <p className="legal-review-note">{legalPreflight.notice}</p>
              </section>
            </div>
          )}
          {legalPreflight && isLegalDetailsModalOpen && (
            <div className="legal-details-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !isContinuingLegalDraft) setIsLegalDetailsModalOpen(false) }}>
              <section className="legal-details-modal" role="dialog" aria-modal="true" aria-labelledby="legal-details-modal-title">
                <div className="legal-details-modal-heading">
                  <div>
                    <h2 id="legal-details-modal-title">Add missing legal details</h2>
                    <p>Fill in the information you know. You can leave unknown fields blank.</p>
                  </div>
                  <button type="button" className="legal-details-modal-close" onClick={() => setIsLegalDetailsModalOpen(false)} disabled={isContinuingLegalDraft} aria-label="Close">×</button>
                </div>
                {legalPreflight.missing_information.map((item) => (
                  <div className="legal-preflight-question" key={item.field}>
                    <label htmlFor={`legal-preflight-${item.field}`}>{item.question}</label>
                    <p>{item.reason}</p>
                    <input id={`legal-preflight-${item.field}`} value={legalPreflightAnswers[item.field] || ''} onChange={(event) => setLegalPreflightAnswers((current) => ({ ...current, [item.field]: event.target.value }))} placeholder="Enter details, if available" />
                  </div>
                ))}
                {error && <p className="alert alert-error" role="alert">{error}</p>}
                <div className="document-sticky-actions">
                  <button type="button" className="primary-button" onClick={() => void handleContinueLegalDraft()} disabled={isContinuingLegalDraft}>{isContinuingLegalDraft ? "Generating draft…" : "Generate Legal Draft"}</button>
                  <button type="button" className="secondary-button" onClick={() => setIsLegalDetailsModalOpen(false)} disabled={isContinuingLegalDraft}>Back</button>
                </div>
              </section>
            </div>
          )}

          <div className="de-body">
            <div className="de-edit-main document-editor-form">
              {canEdit && (activeTab==='original'||isNewDocument) && <VoiceDictation editorRef={contentTextareaRef} key={documentId} defaultLanguage={document?.document_language || defaultLanguage} disabled={editorBusy} onActivityChange={setVoiceActive} onTranscript={handleTranscriptInsert} onLiveTranscript={handleLiveTranscriptInsert} />}
              {!canEdit&&<div className="readonly-notice">You have view access. Request edit access from the owner to make changes.</div>}
              {formatErrorMessage&&<div className="alert alert-error" role="alert"><p>{formatErrorMessage}</p><button className="de-action de-format" type="button" disabled={editorBusy||voiceActive} onClick={handleFormatDocument}><RotateCcw size={16}/> Retry AI formatting</button></div>}
              {inlineWarning&&<p className="alert alert-error" role="alert">{inlineWarning}</p>}
              {activeTab==='formatted'&&formattedContent&&requiresVerification&&<AIContentWarning key={selectedVersionId} content={formattedContent} verifiedContent={verifiedContent} onVerify={value=>{setVerifiedContent(value);setRequiresVerification(false);setInlineWarning('')}} disabled={editorBusy||!canEdit}/>}
              {activeTab==='formatted'&&selectedVersionId&&<div className="de-current-version"><History size={14}/><span>{versions.find(v=>v.id===selectedVersionId)?versionLabel(versions.find(v=>v.id===selectedVersionId)):'Selected version'}</span><StorageStatus item={versions.find(v=>v.id===selectedVersionId)}/></div>}
              {activeTab==='formatted'&&selectedIsPreserved&&<p className="de-hint">Preserved content. Saving creates a new version; the preserved copy stays unchanged.</p>}
              {activeTab==='formatted'&&!selectedVersionId&&!isFormattedContentDirty&&<div className="de-empty" style={{minHeight:0,padding:'24px 16px'}}><FileText size={28}/><strong>No formatted version yet</strong><p>{canEdit?'Format your original document or choose an available version.':'No formatted document is available.'}</p></div>}
              {(activeTab==='original'||selectedVersionId||isFormattedContentDirty)&&<RichTextEditor key={documentId+'-'+activeTab} workspace locked={editorBusy} editorRef={activeTab==='original'&&canEdit?contentTextareaRef:undefined} value={activeTab==='formatted'?formattedContent:canEdit?content:document.content||''} onChange={canEdit?(activeTab==='formatted'?(value)=>{setFormattedContent(value);setIsFormattedContentDirty(true)}:setContent):undefined} editable={canEdit} documentMode={canEdit?formattingMode:document.formatting_mode||'general'}/>}
            </div>
            <aside className="de-panel document-editor-form" hidden={!editorPanel} aria-label={editorPanel==='versions'?'Version history':'Document details'}>
              <div className="de-panel-head"><strong>{editorPanel==='versions'?'Version history':'Document details'}</strong><button type="button" className="icon-button" onClick={()=>setEditorPanel('')} aria-label="Close panel"><X size={18}/></button></div>
              <div hidden={editorPanel!=='details'} className="de-panel-content">
                {canEdit?<>
              {!isNewDocument && !isTemplateDocument && !isDocumentTypePanelOpen && (
                <div className="document-type-change-row">
                  <span>Current mode: {formattingMode==='legal'?'Legal document':'General document'}</span>
                  <button className="secondary-button" type="button" onClick={() => setIsDocumentTypePanelOpen(true)}>Change Document Type</button>
                </div>
              )}
              {(isNewDocument || (!isTemplateDocument && isDocumentTypePanelOpen)) && (
                <div className={isNewDocument ? 'document-type-setup-inline' : 'de-type-inline'}>
                  <section className={isNewDocument ? 'document-format-mode-panel' : 'document-format-mode-panel de-type-panel'} >
                    {!isNewDocument && (
                      <div className="document-type-modal-heading">
                        <div>
                          <span className="eyebrow">DOCUMENT SETTINGS</span>
                          <h2 id="change-document-type-title">Change document type</h2>
                          <p>Choose how DocsBee should prepare this document. Your original transcript will remain unchanged.</p>
                        </div>
                        <button className="legal-details-modal-close" type="button" onClick={() => setIsDocumentTypePanelOpen(false)} aria-label="Close document type settings">×</button>
                      </div>
                    )}
                <label htmlFor="document-format-mode">Formatting mode</label>
                <select
                  id="document-format-mode"
                  value={formattingMode}
                  onChange={(event) => {
                    const nextMode = event.target.value
                    setFormattingMode(nextMode)
                    if (nextMode === 'legal') setDocumentMode('draft')
                    if (nextMode === 'general') {
                      setLegalCategory('')
                      setLegalDocumentType('')
                    }
                  }}
                >
                  <option value="general">General Document</option>
                  <option value="legal">Legal Document</option>
                </select>
                {formattingMode === 'general' ? (
                  <div className="document-preparation-mode">
                    <label htmlFor="document-preparation-mode">Document preparation</label>
                    <select
                      id="document-preparation-mode"
                      value={documentMode}
                      onChange={(event) => setDocumentMode(event.target.value)}
                    >
                      <option value="draft">AI Document Drafting (recommended)</option>
                      <option value="format">Formatting Only (preserve original wording)</option>
                    </select>
                    <p className="legal-jurisdiction-note">
                      {documentMode === 'draft'
                        ? 'DocsBee turns rough speech or notes into a complete, professional document while preserving supplied facts.'
                        : 'DocsBee improves headings, paragraphs, lists and layout without rewriting your original wording.'}
                    </p>
                  </div>
                ) : (
                  <>
                  {jurisdiction !== 'IN' && <p className="settings-warning">Legal drafting templates are currently available for India only. Change your default country in Profile &amp; Settings under Settings to India to use legal drafting.</p>}
                  <p className="de-hint">Jurisdiction: {jurisdiction==='IN'?'India':jurisdiction}</p>
                  <p className="legal-jurisdiction-note">When enabled, DocsBee transforms narration into a formal legal draft while preserving supplied facts. Review the draft with a qualified legal professional.</p>
                  <div className="legal-document-selectors">
                    <div>
                      <label htmlFor="legal-category">Legal Category</label>
                      <select id="legal-category" value={legalCategory} disabled={isLegalCatalogLoading} onChange={(event) => { setLegalCategory(event.target.value); setLegalDocumentType('') }}>
                        <option value="">Select legal category</option>
                        {legalCatalog.categories.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="legal-document-type">Document Type</label>
                      <select id="legal-document-type" value={legalDocumentType} disabled={!selectedLegalCategory} onChange={(event) => setLegalDocumentType(event.target.value)}>
                        <option value="">Select document type</option>
                        {(selectedLegalCategory?.document_types || []).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                      </select>
                    </div>
                  </div>
                  </>
                )}
                    {isDocumentTypePanelOpen && !isNewDocument && (
                      <div className="document-type-change-actions">
                        <button className="primary-button" type="button" disabled={editorBusy||voiceActive||!title.trim()||!legalSelectionIsValid} onClick={async () => { if(editorBusy||voiceActive||!legalSelectionIsValid||!title.trim())return; setIsSaving(true); try { const updated = await updateDocument(document.id, { title: title.trim(), content, ...legalMetadata }); setDocument(updated); setIsDocumentTypePanelOpen(false); setNotice('Document type and formatting settings updated.') } catch (saveError) { setError(getApiErrorMessage(saveError, { fallback: 'Could not update document type.' })) } finally { setIsSaving(false) } }}>Save Document Type</button>
                        <button className="secondary-button" type="button" onClick={() => { setFormattingMode(document.formatting_mode || 'general'); setJurisdiction(document.jurisdiction || jurisdiction); setLegalCategory(document.legal_category || ''); setLegalDocumentType(document.document_type || ''); setIsDocumentTypePanelOpen(false) }}>Cancel</button>
                      </div>
                    )}
                  </section>
                </div>
              )}
              {formattingMode === 'legal' && isNewDocument && <p className="legal-review-note">Review the formatted document with a qualified legal professional before use.</p>}

              {!associationLocked && <DocumentAssociationPicker key={documentId || 'new'} user={user} documentId={isNewDocument ? null : documentId} value={association} change={setAssociation} disabled={editorBusy||voiceActive} />}

                </>:<p className="de-hint">Document type: {document.formatting_mode==='legal'?'Legal document':'General document'}</p>}
                {isTemplateDocument&&<p className="de-hint">Document type: {formattingMode==='legal'?'Legal document':'General document'}</p>}
                {associationLocked&&<p className="de-hint">Linked case: {document.case_title||'Existing case'}. This document cannot be moved to another case.</p>}
                {!isNewDocument && document.is_primary_case_document && document.case_id && <details className="legal-case-sidebar" open><summary>Case details</summary><CaseCompletionPanel key={document.id} document={document} user={user} dirty={content !== (document.content || '') || title !== document.title || isFormattedContentDirty || pendingRecordings.length > 0} disabled={editorBusy||voiceActive} onRefresh={refreshCaseDocumentInPlace} onStatus={status=>setDocument(old=>({...old,template_completion_status:status}))}/></details>}
                <div className="de-storage"><Cloud size={18}/><strong>Google Drive</strong>{!isNewDocument?<><StorageStatus item={document}/>{canManage&&getStorageStatus(document)!=='expired'&&(needsBackup(document)||document.audio_backup_status==='not_backed_up')&&<button className="secondary-button" type="button" onClick={handleBackup} disabled={editorBusy||voiceActive||dirty}>Back up</button>}</>:<p>Save your document first.</p>}</div>
              </div>
              <div hidden={editorPanel!=='versions'} className="de-panel-content">
                <p className="de-hint">Source content stays separate from formatted drafts.</p>
                {!versions.length&&<p className="de-hint">No formatted versions yet.</p>}
                <div className="de-versions">{versions.map(version=><button key={version.id} type="button" disabled={editorBusy||voiceActive||getStorageStatus(version)==='expired'} className={'de-version '+(selectedVersionId===version.id?'active':'')} onClick={async()=>{if(await (canEdit?handleSelectVersion(version.id):handleViewVersion(version.id)))setActiveTab('formatted')}}><strong>{versionLabel(version)}</strong><small>{formatDate(version.created_at)}</small><span>{storageLabel(version)}</span></button>)}</div>
                {canEdit&&<div className="de-version-controls">
                    <div className="formatted-version-actions">
                      <button className="icon-button" type="button" onClick={handleFormatDocument} disabled={editorBusy||voiceActive||!title.trim()||!content.trim()||!legalSelectionIsValid} title={isFormatting ? 'Preparing document…' : 'Format again'} aria-label="Format again"><Sparkles size={17} /></button>
                      {canManage && selectedVersionId && versions.some((version) => version.id === selectedVersionId && getStorageStatus(version) !== 'expired' && (needsBackup(version) || version.backup_status === 'not_backed_up')) && (
                        <button className="icon-button" type="button" onClick={handleBackupFormattedVersion} disabled={editorBusy||voiceActive} title={isSavingVersion ? 'Backing up formatted version' : 'Back up formatted version'} aria-label="Back up formatted version"><Save size={17} /></button>
                      )}
                      {canManage && selectedVersionId && (
                        <button className="icon-button delete-button" type="button" onClick={handleDeleteVersion} disabled={editorBusy||voiceActive} title="Delete draft legal document" aria-label="Delete draft legal document">
                          <Trash2 size={17} />
                        </button>
                      )}
                      {canManage && (
                        <button className="icon-button" type="button" onClick={() => setIsVersionTrashOpen(true)} disabled={editorBusy||voiceActive} title="View deleted drafts" aria-label="View deleted drafts">
                          <Archive size={17} />
                          {deletedVersions.length > 0 && <span className="icon-count">{deletedVersions.length}</span>}
                        </button>
                      )}
                    </div>

                </div>}
              </div>
            </aside>
          </div>
        </div>
      </section>
    </main>
  )
}
