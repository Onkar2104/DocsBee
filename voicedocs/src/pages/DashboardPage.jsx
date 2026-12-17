import { getApiErrorMessage } from '../lib/api'
import PageBackButton from '../components/PageBackButton'
import ThemeToggle from '../components/ThemeToggle'
import { useCallback, useEffect, useState } from 'react'
import { FileText, Plus, Search, RefreshCw, Trash2, Clock3, Files, Filter, X, PanelLeft, LayoutGrid, List } from 'lucide-react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import WorkspaceSidebar from '../components/WorkspaceSidebar'
import HomeOverview from '../features/dashboard/HomeOverview'
import '../features/dashboard/home.css'
import StorageStatus from '../components/StorageStatus'
import { getStorageStatus, needsBackup } from '../components/storageStatusUtils'
import { useAuth } from '../context/useAuth'
import { backupDocument, deleteDocument, fetchDocuments, fetchSharingSummary } from '../features/documents/documentsApi'

function getDocumentPreview(content) {
  if (!content?.trim()) return ''
  return content
    .replace(/<br\s*\/?\s*>/gi, ' ')
    .replace(/<\/(p|h[1-6]|li|div|blockquote|tr)>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

function formatDate(value) {
  if (!value) return 'Recently updated'
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

export default function DashboardPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { hash } = useLocation()
  useEffect(() => {
    if (hash !== '#vd-documents') return
    const frame = window.requestAnimationFrame(() => window.document.getElementById('vd-documents')?.scrollIntoView({block:'start'}))
    return () => window.cancelAnimationFrame(frame)
  }, [hash])
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 680px)').matches)
  const [documentRevision, setDocumentRevision] = useState(0)
  const [documentView, setDocumentView] = useState(() => {
    try { return window.localStorage.getItem('voicedocs_document_view') === 'grid' ? 'grid' : 'list' }
    catch { return 'list' }
  })
  function changeDocumentView(view) {
    setDocumentView(view)
    try { window.localStorage.setItem('voicedocs_document_view', view) }
    catch { /* The current view still works when browser storage is unavailable. */ }
  }
  const [documents, setDocuments] = useState([])
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({ page: 1, total_pages: 1, total_records: 0, has_next: false, has_previous: false })
  const [activeSection, setActiveSection] = useState('my')
  const [sharedByMeCount, setSharedByMeCount] = useState(0)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [legalCategory, setLegalCategory] = useState('')
  const [documentType, setDocumentType] = useState('')
  const [caseId, setCaseId] = useState('')
  const [caseLabel, setCaseLabel] = useState('')
  const [availableFilters, setAvailableFilters] = useState({ legal_categories: [], document_types: [] })
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [backingUpDocumentId, setBackingUpDocumentId] = useState(null)

  const fullName = [user?.first_name, user?.last_name].filter(Boolean).join(' ')
  const organizationName = user?.account?.name || 'Your organization'
  const isAccountAdmin = user?.role?.name?.trim().toLowerCase() === 'admin'
  const currentSection = activeSection === 'shared_by_me' && sharedByMeCount === 0 ? 'my' : activeSection

  const loadSharingSummary = useCallback(async () => {
    try {
      const summary = await fetchSharingSummary()
      setSharedByMeCount(Number(summary?.shared_by_me_count || 0))
    } catch {
      setSharedByMeCount(0)
    }
  }, [])

  const loadDocuments = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const result = await fetchDocuments(currentSection, page, 10, { search: debouncedSearch, legalCategory, documentType, caseId })
      setDocuments(Array.isArray(result?.items) ? result.items : Array.isArray(result) ? result : [])
      setPagination(result?.pagination || { page: 1, total_pages: 1, total_records: Array.isArray(result) ? result.length : 0, has_next: false, has_previous: false })
      setAvailableFilters(result?.filters || { legal_categories: [], document_types: [] })
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, { fallback: 'Could not load your documents. Please try again.' }))
    } finally {
      setIsLoading(false)
    }
  }, [currentSection, page, debouncedSearch, legalCategory, documentType, caseId])

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 350)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    let cancelled = false
    const startLoading = async () => {
      await Promise.resolve()
      if (!cancelled) await loadDocuments()
    }
    void startLoading()
    return () => { cancelled = true }
  }, [loadDocuments])

  useEffect(() => {
    let cancelled = false
    const startLoading = async () => {
      await Promise.resolve()
      if (!cancelled) await loadSharingSummary()
    }
    void startLoading()
    return () => { cancelled = true }
  }, [loadSharingSummary])

  const visibleDocuments = documents

  async function handleDelete(documentId) {
    if (!window.confirm('Move this document to Trash? You can restore it later. Its Google Drive backups will be removed.')) return
    try {
      const result = await deleteDocument(documentId)
      setDocuments((current) => current.filter((document) => document.id !== documentId))
      if (documents.length === 1 && page > 1) setPage((current) => current - 1)
      else await loadDocuments()
      setDocumentRevision(current => current + 1)
      if (result.drive_cleanup_pending) setError('The document was moved to Trash, but some Google Drive backups could not be removed. Reconnect Google Drive and permanently delete the document from Trash to retry cleanup.')
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, { fallback: 'Could not delete the document.' }))
    }
  }

  async function handleBackup(documentId) {
    setBackingUpDocumentId(documentId)
    setError('')
    try {
      const result = await backupDocument(documentId)
      await loadDocuments()
      if (result.audio_pending) {
        setError(`Document backed up, but ${result.audio_pending} audio file(s) still need backup. Try again when Google Drive is available.`)
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, { fallback: 'Backup failed. The document and audio remain stored in DocsBee.' }))
    } finally {
      setBackingUpDocumentId(null)
    }
  }

  return (
    <main className={`dashboard-shell workspace-with-sidebar vd-home ${collapsed ? 'vd-collapsed' : ''}`}>
      <WorkspaceSidebar dashboard />

      <div className="vd-main">
      <header className="vd-topbar">
        <div><button type="button" className="vd-icon-button" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} onClick={() => setCollapsed(current => !current)}><PanelLeft size={19}/></button><PageBackButton/><strong className="vd-crumb">Dashboard</strong></div>
        <div><label className="vd-top-search"><Search size={17}/><input aria-label="Search documents from dashboard" value={search} onChange={event => { setSearch(event.target.value); setPage(1) }} placeholder="Search documents" onKeyDown={event => { if (event.key === 'Enter') window.document.getElementById('vd-documents')?.scrollIntoView({behavior:'smooth',block:'start'}) }}/></label><ThemeToggle/><span className="vd-notification-slot" aria-hidden="true"/><Link className="vd-top-avatar" to="/profile" aria-label="Profile and settings">{(fullName || user?.email || 'U').split(/\s+/).slice(0,2).map(n=>n[0]?.toUpperCase()).join('')}</Link></div>
      </header>
      <section className="dashboard-content">
        <div className="vd-welcome">
          <div>
            <p className="eyebrow">{new Intl.DateTimeFormat('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date()).toUpperCase()}</p>
            <h1>Welcome back{fullName ? `, ${fullName}` : ''}!</h1>
            <p className="dashboard-intro">Manage your legal practice, all in one place. · {organizationName}</p>
          </div>
          <button className="primary-button create-button" type="button" onClick={() => navigate('/documents/new')}>
            <Plus size={17} /> New document
          </button>
        </div>



        <HomeOverview user={user} documentRevision={documentRevision} onDocumentsRefresh={() => { void loadDocuments(); void loadSharingSummary() }} />

        <section className="documents-section" id="vd-documents" style={{scrollMarginTop:80}}>
          <div className="documents-toolbar">
            <div>
              <p className="eyebrow">DOCUMENT LIBRARY</p>
              <h2>Recent documents <span className="document-count">{pagination.total_records}</span></h2>
              <p className="documents-subtitle">Find, filter and manage your workspace documents.</p>
            </div>
            <div className="vd-document-tools">
              <div className="vd-view-toggle" role="group" aria-label="Document view">
                <button type="button" aria-label="Grid view" aria-pressed={documentView === 'grid'} title="Grid view" onClick={() => changeDocumentView('grid')}><LayoutGrid size={16} /> Grid</button>
                <button type="button" aria-label="List view" aria-pressed={documentView === 'list'} title="List view" onClick={() => changeDocumentView('list')}><List size={16} /> List</button>
              </div>
              <button className="icon-button documents-refresh" type="button" onClick={() => { void loadDocuments(); void loadSharingSummary(); setDocumentRevision(current => current + 1) }} aria-label="Refresh documents" title="Refresh">
              <RefreshCw size={17} />
            </button></div>
          </div>

          <div className="document-section-switcher" role="tablist" aria-label="Document sections">
            <button
              className={`document-section-tab ${activeSection === 'my' ? 'active' : ''}`}
              type="button"
              role="tab"
              aria-selected={activeSection === 'my'}
              onClick={() => { setActiveSection('my'); setPage(1) }}
            >
              <Files size={18} />
              <span>My Documents</span>
            </button>
            <button
              className={`document-section-tab ${activeSection === 'shared' ? 'active' : ''}`}
              type="button"
              role="tab"
              aria-selected={activeSection === 'shared'}
              onClick={() => { setActiveSection('shared'); setPage(1) }}
            >
              <FileText size={18} />
              <span>Shared with Me</span>
            </button>
            {sharedByMeCount > 0 && (
              <button
                className={`document-section-tab ${activeSection === 'shared_by_me' ? 'active' : ''}`}
                type="button"
                role="tab"
                aria-selected={activeSection === 'shared_by_me'}
                onClick={() => { setActiveSection('shared_by_me'); setPage(1) }}
              >
                <Files size={18} />
                <span>Shared by Me</span>
                <span className="document-count">{sharedByMeCount}</span>
              </button>
            )}
          </div>

          <div className="document-query-panel">
            <div className="document-query-heading">
              <div className="document-query-title">
                <span className="document-query-icon"><Filter size={16} /></span>
                <div>
                  <strong>Search and filters</strong>
                  <span>Search by title or words inside a document</span>
                </div>
              </div>
              {(search || legalCategory || documentType || caseId) && (
                <button className="clear-document-filters" type="button" onClick={() => { setSearch(''); setDebouncedSearch(''); setLegalCategory(''); setDocumentType(''); setCaseId(''); setCaseLabel(''); setPage(1) }}>
                  <X size={14} /> Clear all
                </button>
              )}
            </div>
            <div className="document-query-controls">
              <label className="document-search-field">
                <Search size={17} />
                <input aria-label="Search document titles and content" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Search by document title or content..." />
                {search && <button type="button" aria-label="Clear search" onClick={() => { setSearch(''); setPage(1) }}><X size={15} /></button>}
              </label>
              <label className="document-filter-field">
                <span>Legal category</span>
                <select value={legalCategory} onChange={(event) => { setLegalCategory(event.target.value); setPage(1) }}>
                  <option value="">All categories</option>
                  {availableFilters.legal_categories.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
              <label className="document-filter-field">
                <span>Document type</span>
                <select value={documentType} onChange={(event) => { setDocumentType(event.target.value); setPage(1) }}>
                  <option value="">All types</option>
                  {availableFilters.document_types.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
            </div>
            {caseId && <p>Case: {caseLabel} <button type="button" onClick={() => { setCaseId(''); setCaseLabel(''); setPage(1) }}>Clear case filter</button></p>}
            <div className="document-query-footer">
              <span>{isLoading ? 'Updating results…' : `${pagination.total_records} ${pagination.total_records === 1 ? 'document' : 'documents'} found`}</span>
              <span>Search applies across all pages</span>
            </div>
          </div>

          {error && <p className="alert alert-error" role="alert">{error}</p>}

          {isLoading ? (
            <div className="documents-state"><RefreshCw className="spin-icon" size={22} /><p>Loading {activeSection === 'my' ? 'your' : activeSection === 'shared' ? 'shared' : 'documents you shared'}…</p></div>
          ) : visibleDocuments.length === 0 ? (
            <div className="documents-empty">
              <span className="empty-icon"><Files size={25} /></span>
              <h3>{search || legalCategory || documentType || caseId ? 'No matching documents' : activeSection === 'my' ? 'No documents yet' : activeSection === 'shared' ? 'Nothing shared with you yet' : 'No documents shared by you'}</h3>
              <p>{search || legalCategory || documentType || caseId ? 'Try changing your search or filters.' : activeSection === 'my' ? 'Create your first document to get started.' : activeSection === 'shared' ? 'Documents shared with you by your teammates will appear here.' : 'Documents you have shared with teammates will appear here.'}</p>
              {activeSection === 'my' && !search && <button className="primary-button empty-create-button" type="button" onClick={() => navigate('/documents/new')}><Plus size={16} /> Create your first document</button>}
            </div>
          ) : (
            <div className={`document-grid vd-${documentView}-view`}>
              {visibleDocuments.map((document) => (
                <article className="document-card" key={document.id}>
                  <div className="document-card-top">
                    <span className="document-icon"><FileText size={20} /></span>
                    {!document.is_primary_case_document && (document.can_delete ?? (isAccountAdmin || document.owner_user_id === user?.id)) && (
                      <button className="icon-button delete-button" type="button" onClick={() => handleDelete(document.id)} aria-label={`Delete ${document.title}`} title="Delete document">
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                  <Link className="document-open-link" to={`/documents/${document.id}`} aria-label={`Open ${document.title}`}>
                    <h3>{document.title}</h3>
                  </Link>
                  <p className="shared-by-label">{document.is_primary_case_document ? 'Primary document · Protected' : document.source_type === 'template' ? 'Supporting document' : document.source_type === 'blank_case' ? 'Blank document' : 'Document'}{document.document_language ? ' · ' + document.document_language.toUpperCase() : ''}</p>
                  {document.case_id && <div className="shared-by-label"><span>{document.client_name} · </span><Link to={'/cases/' + document.case_id}>{document.case_title}</Link> <button type="button" className="secondary-button" onClick={() => { setCaseId(document.case_id); setCaseLabel(document.case_title); setPage(1) }}>Filter by case</button></div>}
                  <p className="document-preview">{getStorageStatus(document)==='expired'?'Content expired. Document metadata is retained.':getDocumentPreview(document.content)||(getStorageStatus(document)==='drive'?'Open this document to view its Google Drive content.':activeSection==='my'?'No content yet. Open this document to add your notes.':'No content yet. Open this document to view it.')}</p>
                  <div className="document-card-footer">
                    <span><Clock3 size={14} /> {formatDate(document.updated_at)}</span>
                    <span>{activeSection === 'my' ? 'Owned by you' : activeSection === 'shared' ? 'Shared with you' : 'Shared by you'}</span>
                  </div>
                  <div className="storage-status-group">
                    <StorageStatus item={document}/>
                    {document.audio_backup_status==='not_backed_up'&&<StorageStatus item={{backup_status:'not_backed_up'}} label="Audio" compact/>}
                  </div>
                  {activeSection === 'my' && (isAccountAdmin || document.owner_user_id === user?.id)
                    && getStorageStatus(document)!=='expired' && (needsBackup(document) || document.audio_backup_status === 'not_backed_up') && (
                    <button className="secondary-button" type="button" onClick={() => void handleBackup(document.id)} disabled={backingUpDocumentId === document.id}>
                      {backingUpDocumentId === document.id ? 'Backing up…' : 'Back up to Google Drive'}
                    </button>
                  )}
                  {activeSection === 'shared' && (
                    <p className="shared-by-label">Shared with Me by <strong>{document.shared_by_name || 'A teammate'}</strong></p>
                  )}
                </article>
              ))}
            </div>
          )}

          {!isLoading && pagination.total_pages > 1 && (
            <div className="document-pagination" aria-label="Document pagination">
              <button className="secondary-button" type="button" disabled={!pagination.has_previous} onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</button>
              <span>Page {pagination.page} of {pagination.total_pages} · {pagination.total_records} documents</span>
              <button className="secondary-button" type="button" disabled={!pagination.has_next} onClick={() => setPage((current) => current + 1)}>Next</button>
            </div>
          )}

        </section>
      </section>
      </div>
    </main>
  )
}
