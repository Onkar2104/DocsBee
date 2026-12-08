import { fetchSecurityActivity,securityEventLabel } from '../features/current-user/securityApi'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import { isOrganizationAdmin } from '../features/current-user/isOrganizationAdmin'
import PaymentNotifications from '../features/payments/PaymentNotifications'
import { usePaymentNotifications } from '../features/payments/usePaymentNotifications'
import { useRetentionNotices } from '../features/recordings/useRetentionNotices'
import './BackgroundDraftNotification.css'
import { useStorageClock } from './useStorageClock'
import { AlertCircle, Bell, CheckCircle2, FileText, Info, LoaderCircle, X, RefreshCw, CheckCheck, Trash2, ArrowUpRight } from 'lucide-react'

const DISMISS_AFTER_MS = 5000

export default function BackgroundDraftNotification() {
  const {user,isAuthenticated}=useAuth()
  if(!isAuthenticated||!user)return null
  return <NotificationDock key={user.id+':'+user.account_id+':'+isOrganizationAdmin(user)} paymentEnabled={isOrganizationAdmin(user)} scope={user.account_id+':'+user.id}/>
}

function NotificationDock({paymentEnabled,scope}) {
  const storageKey='docsbee:notification-cleared:'+scope
  const [clearedAt,setClearedAt]=useState(()=>{try{return Number(localStorage.getItem(storageKey))||0}catch{return 0}})
  const [draft, setDraft] = useState(null)
  const [activities, setActivities] = useState([])
  const [history, setHistory] = useState([])
  const [visibleIds, setVisibleIds] = useState([])
  const [isHistoryOpen, setIsHistoryOpen] = useState(false)
  const navigate = useNavigate()
  const [filter,setFilter]=useState('all')
  const [securityData,setSecurityData]=useState(null),[securityBusy,setSecurityBusy]=useState(false),[securityError,setSecurityError]=useState('')
  async function loadSecurity(page=1){setSecurityBusy(true);setSecurityError('');try{setSecurityData(await fetchSecurityActivity(page))}catch{setSecurityError('Unable to load security activity.')}finally{setSecurityBusy(false)}}
  const showSecurity=filter==='all'||filter==='security'
  const {data:paymentData,error:paymentError,busy:paymentBusy,load:loadPayments}=usePaymentNotifications(paymentEnabled)
  const {data:storageData,error:storageError,busy:storageBusy,load:loadStorage}=useRetentionNotices()
  const storagePage=storageData?.pagination?.page||1
  const storageUnread=storageData?.unread||0
  const showPayment=paymentEnabled&&(filter==='all'||filter==='payment')
  const showStorage=filter==='all'||filter==='storage'
  const paymentPage=paymentData?.pagination?.page||1
  const paymentUnread=paymentData?.unread||0
  const localHistory=filter==='all'?history:history.filter(item=>item.category===filter)
  const combined=[...localHistory.map(item=>({key:item.id,created:item.createdAt.getTime(),item})),...(showPayment?(paymentData?.items||[]).map(item=>({key:'payment-'+item.id,created:Date.parse(item.created_at)||0,payment:item})):[]),...(showStorage?(storageData?.items||[]).map(item=>({key:'storage-'+item.id,created:Date.parse(item.created_at)||0,storage:item})):[]),...(showSecurity?(securityData?.items||[]).map(item=>({key:'security-'+item.id,created:Date.parse(item.created_at)||0,security:item})):[])].filter(entry=>entry.created>clearedAt).sort((a,b)=>b.created-a.created)
  const count=history.length+paymentUnread+storageUnread
  const notificationBusy=paymentBusy||storageBusy||securityBusy
  function refreshAll(){if(paymentEnabled)void loadPayments(1,true);void loadStorage(1,true);void loadSecurity(1)}
  function markAllRead(){if(paymentEnabled&&paymentUnread)void loadPayments(1,false,'all');if(storageUnread)void loadStorage(1,false,'all')}

  const visibleNotifications = useMemo(
    () => visibleIds.map((id) => history.find((item) => item.id === id)).filter(Boolean),
    [history, visibleIds],
  )

  function addNotification(detail = {}) {
    const id = `notice-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const item = {
      id,
      type: detail.type || 'info',
      category: detail.category || 'general',
      title: detail.title || 'DocsBee notification',
      message: detail.message || '',
      documentId: detail.documentId || null,
      templateId: detail.templateId || null,
      documentTitle: detail.documentTitle || '',
      createdAt: new Date(),
    }
    setHistory((current) => [item, ...current])
    setVisibleIds((current) => [...current, id])
  }

  useEffect(() => {
    if (!visibleIds.length) return undefined
    const timers = visibleIds.map((id) => {
      const item = history.find((entry) => entry.id === id)
      if (!item) return null
      const elapsed = Date.now() - item.createdAt.getTime()
      const remaining = Math.max(0, DISMISS_AFTER_MS - elapsed)
      return window.setTimeout(() => {
        setVisibleIds((current) => current.filter((itemId) => itemId !== id))
      }, remaining)
    }).filter(Boolean)
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [visibleIds, history])

  useEffect(() => {
    function handleDraftStarted(event) {
      const detail = event.detail || {}
      setDraft({
        documentId: detail.documentId || null,
        title: detail.title || 'Preparing document',
        progress: Number.isFinite(detail.progress) ? detail.progress : 0,
        message: detail.message || 'Preparing your document…',
      })
    }

    function handleDraftProgress(event) {
      const detail = event.detail || {}
      setDraft((current) => current ? {
        ...current,
        ...detail,
        progress: Number.isFinite(detail.progress) ? detail.progress : current.progress,
      } : current)
    }

    function handleDraftFinished(event) {
      const detail = event.detail || {}
      setDraft((current) => current?.documentId && detail.documentId && current.documentId !== detail.documentId ? current : null)
      const failed = detail.status === 'failed'
      addNotification({
        type: failed ? 'error' : 'success',
        title: failed ? 'Legal draft preparation failed' : 'Legal draft is ready',
        message: failed
          ? 'Open the document to review the error and try again.'
          : detail.backupPending
            ? 'Saved in DocsBee. Google Drive backup is pending.'
            : 'Your document has been prepared successfully.',
        documentId: detail.documentId,
        documentTitle: detail.title || '',
      })
    }

    function handleDraftDismissed(event) {
      const detail = event.detail || {}
      setDraft((current) => current?.documentId === detail.documentId ? null : current)
    }

    function handleNotification(event) {
      addNotification(event.detail || {})
    }

    function handleActivityUpdated(event) {
      const detail = event.detail || {}
      if (!detail.id) return
      setActivities((current) => current.some((item) => item.id === detail.id)
        ? current.map((item) => item.id === detail.id ? { ...item, ...detail } : item)
        : [...current, detail])
    }

    function handleActivityFinished(event) {
      const id = event.detail?.id
      if (id) setActivities((current) => current.filter((item) => item.id !== id))
    }

    window.addEventListener('voicedocs:legal-draft-started', handleDraftStarted)
    window.addEventListener('voicedocs:legal-draft-progress', handleDraftProgress)
    window.addEventListener('voicedocs:legal-draft-finished', handleDraftFinished)
    window.addEventListener('voicedocs:legal-draft-dismissed', handleDraftDismissed)
    window.addEventListener('voicedocs:notification', handleNotification)
    window.addEventListener('voicedocs:activity-updated', handleActivityUpdated)
    window.addEventListener('voicedocs:activity-finished', handleActivityFinished)
    return () => {
      window.removeEventListener('voicedocs:legal-draft-started', handleDraftStarted)
      window.removeEventListener('voicedocs:legal-draft-progress', handleDraftProgress)
      window.removeEventListener('voicedocs:legal-draft-finished', handleDraftFinished)
      window.removeEventListener('voicedocs:legal-draft-dismissed', handleDraftDismissed)
      window.removeEventListener('voicedocs:notification', handleNotification)
      window.removeEventListener('voicedocs:activity-updated', handleActivityUpdated)
      window.removeEventListener('voicedocs:activity-finished', handleActivityFinished)
    }
  }, [])

  function clearAllNotifications() {
    const cutoff=Date.now()
    setClearedAt(cutoff)
    try{localStorage.setItem(storageKey,String(cutoff))}catch{/* Storage may be unavailable. */}
    setHistory([])
    setVisibleIds([])
    markAllRead()
  }

  function openDocument(documentId) {
    if (documentId) navigate(`/documents/${documentId}?tab=formatted`)
    setIsHistoryOpen(false)
  }

  const notificationIcon = (type) => {
    if (type === 'success') return <CheckCircle2 size={17} />
    if (type === 'error') return <AlertCircle size={17} />
    return <Info size={17} />
  }

  return (
    <div className="voicedocs-notification-dock" aria-live="polite">
      {draft && (
        <section className="voicedocs-draft-wrap">
          <div className="voicedocs-draft-hover-details" role="tooltip">
            <div className="voicedocs-draft-details-heading">
              <FileText size={18} />
              <div>
                <strong>{draft.title}</strong>
                <span>Legal document preparation</span>
              </div>
            </div>
            <div className="voicedocs-draft-details-progress">
              <strong>{Math.round(draft.progress)}%</strong>
              <span>{draft.message}</span>
            </div>
            <div className="voicedocs-draft-progress-track">
              <span style={{ width: `${Math.min(100, Math.max(0, draft.progress))}%` }} />
            </div>
            <p className="voicedocs-draft-details-hint">Formatting is in progress. You can continue working in DocsBee, but please do not refresh the page or close this browser tab until formatting is complete.</p>
          </div>
          <button
            type="button"
            className="voicedocs-draft-card"
            onClick={() => openDocument(draft.documentId)}
            title="Open the document being prepared"
          >
            <span className="voicedocs-draft-card-icon"><FileText size={17} /></span>
            <span className="voicedocs-draft-card-copy">
              <strong>{draft.title}</strong>
              <span>{draft.message}</span>
              <small>Please do not refresh or close this browser tab.</small>
              <span className="voicedocs-draft-card-track">
                <span style={{ width: `${Math.min(100, Math.max(0, draft.progress))}%` }} />
              </span>
            </span>
            <strong className="voicedocs-draft-percent">{Math.round(draft.progress)}%</strong>
          </button>
        </section>
      )}

      {activities.map((activity) => (
        <article className="voicedocs-toast voicedocs-toast-activity" key={activity.id} role="status">
          <span className="voicedocs-toast-icon"><LoaderCircle size={17} className="app-loading-spinner" /></span>
          <div className="voicedocs-toast-content voicedocs-activity-content">
            <strong>{activity.title}</strong>
            {activity.message && <span>{activity.message}</span>}
            {/formatting template|preparing your draft/i.test(activity.title||'')&&<small>Formatting is in progress. You can continue working in DocsBee, but please do not refresh the page or close this browser tab until formatting is complete.</small>}
            {Number.isFinite(activity.progress) && (
              <span className="voicedocs-toast-progress">
                <span style={{ width: `${Math.min(100, Math.max(0, activity.progress))}%` }} />
              </span>
            )}
          </div>
        </article>
      ))}

      {visibleNotifications.map((item) => (
        <article className={`voicedocs-toast voicedocs-toast-${item.type}`} key={item.id}>
          <span className="voicedocs-toast-icon">{notificationIcon(item.type)}</span>
          <button
            type="button"
            className="voicedocs-toast-content"
            onClick={() => {if(item.templateId){navigate('/templates/'+item.templateId+'/edit');setIsHistoryOpen(false)}else if(item.documentId)openDocument(item.documentId)}}
            disabled={!item.documentId&&!item.templateId}
          >
            <strong>{item.title}</strong>
            {item.message && <span>{item.message}</span>}
            {item.documentTitle && <small>{item.documentTitle}</small>}
          </button>
          <button
            type="button"
            className="voicedocs-toast-close"
            aria-label="Dismiss notification"
            onClick={() => setVisibleIds((current) => current.filter((id) => id !== item.id))}
          >
            <X size={15} />
          </button>
        </article>
      ))}

      {isHistoryOpen && (
        <section className="voicedocs-notification-history" aria-label="Notification history">
          <header>
            <div>
              <strong>Notifications</strong>
              <span>{paymentUnread+storageUnread} unread</span>
            </div>
            <button type="button" onClick={()=>setIsHistoryOpen(false)} aria-label="Close notifications" title="Close notifications">
              <X size={17} />
            </button>
          </header>
          <nav className="voicedocs-notification-tabs" aria-label="Notification filters">
            <button type="button" aria-pressed={filter==='all'} onClick={()=>setFilter('all')}>All</button>
            {paymentEnabled&&<button type="button" aria-pressed={filter==='payment'} onClick={()=>setFilter('payment')}>Payment</button>}
            <button type="button" aria-pressed={filter==='storage'} onClick={()=>setFilter('storage')}>Storage</button><button type="button" aria-pressed={filter==='security'} onClick={()=>{setFilter('security');void loadSecurity(1)}}>Security</button>
          </nav>
          <div className="voicedocs-notification-controls notification-global-actions"><button type="button" disabled={notificationBusy} onClick={refreshAll} aria-label="Refresh all notifications" title="Refresh all notifications"><RefreshCw size={17} aria-hidden="true"/></button><button type="button" disabled={notificationBusy||!(paymentUnread+storageUnread)} onClick={markAllRead} aria-label="Mark all notifications as read" title="Mark all notifications as read"><CheckCheck size={17} aria-hidden="true"/></button><button type="button" onClick={clearAllNotifications} aria-label="Clear all notifications" title="Clear all notifications"><Trash2 size={17} aria-hidden="true"/></button>{filter==='security'&&<button type="button" onClick={()=>{navigate('/profile/security');setIsHistoryOpen(false)}}>Security settings</button>}</div>
          <div className="voicedocs-notification-history-list">{showSecurity&&securityBusy&&<p role="status" className="voicedocs-notification-empty">Loading security activity…</p>}{showSecurity&&securityError&&<p role="alert" className="voicedocs-notification-empty">{securityError}</p>}
            {showStorage&&storageBusy&&<p role="status" className="voicedocs-notification-empty">Loading storage warnings…</p>}
            {showStorage&&storageError&&<p role="alert" className="voicedocs-notification-empty">{storageError}</p>}
            {showPayment&&paymentBusy&&<p role="status" className="voicedocs-notification-empty">Loading payment notifications…</p>}
            {showPayment&&paymentError&&<p role="alert" className="voicedocs-notification-empty">{paymentError}</p>}
            {!combined.length&&!(showSecurity&&(securityBusy||securityError))&&!(showPayment&&(paymentBusy||paymentError))&&!(showStorage&&(storageBusy||storageError))&&<p className="voicedocs-notification-empty">{filter==='payment'?'No payment notifications.':filter==='storage'?'No storage warnings.':'No notifications yet.'}</p>}
            {combined.map(({key,item,payment,storage,security}) => security?<article className="voicedocs-history-item" key={key}><span className="voicedocs-history-icon"><Info size={17}/></span><div><strong>{securityEventLabel(security.event_type)}</strong><p>{security.device_label||'Account security'}</p><time>{new Date(security.created_at).toLocaleString()}</time></div></article>:storage?<StorageNotice key={key} notice={storage} busy={storageBusy} onRead={()=>loadStorage(storagePage,false,storage.id)} onDrive={()=>{navigate('/drive');setIsHistoryOpen(false)}}/>:payment?<PaymentNotifications key={key} notification={payment} busy={paymentBusy} load={loadPayments} page={paymentPage} close={()=>setIsHistoryOpen(false)}/>:(
              <div className="voicedocs-history-item" key={key}>
                <span className={`voicedocs-history-icon voicedocs-history-icon-${item.type}`}>{notificationIcon(item.type)}</span>
                <div>
                  <strong>{item.title}</strong>
                  {item.message && <p>{item.message}</p>}
                  {item.documentTitle && <small>{item.documentTitle}</small>}
                  {(item.templateId||item.documentId)&&<button type="button" className="notification-open-action" aria-label={item.templateId?'Open template':'Open document'} title={item.templateId?'Open template':'Open document'} onClick={()=>{if(item.templateId){navigate('/templates/'+item.templateId+'/edit?tab=formatted');setIsHistoryOpen(false)}else openDocument(item.documentId)}}><ArrowUpRight size={15} aria-hidden="true"/> <span>Open</span></button>}
                  <time>{item.createdAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
                </div>
                <button
                  type="button"
                  aria-label="Remove notification"
                  onClick={() => {
                    setHistory((current) => current.filter((entry) => entry.id !== item.id))
                    setVisibleIds((current) => current.filter((id) => id !== item.id))
                  }}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
          {showSecurity&&securityData&&(securityData.pagination.page>1||securityData.pagination.has_next)&&<footer className="voicedocs-notification-controls"><button type="button" disabled={securityBusy||!securityData.pagination.has_previous} onClick={()=>loadSecurity(securityData.pagination.page-1)}>Previous</button><span>Security · Page {securityData.pagination.page}</span><button type="button" disabled={securityBusy||!securityData.pagination.has_next} onClick={()=>loadSecurity(securityData.pagination.page+1)}>Next</button></footer>}
          {showPayment&&paymentData&&(paymentPage>1||paymentData.pagination.has_next)&&<footer className="voicedocs-notification-controls"><button type="button" disabled={paymentBusy||paymentPage<=1} onClick={()=>loadPayments(paymentPage-1)}>Previous</button><span>Payments · Page {paymentPage}</span><button type="button" disabled={paymentBusy||!paymentData.pagination.has_next} onClick={()=>loadPayments(paymentPage+1)}>Next</button></footer>}
          {showStorage&&storageData&&(storagePage>1||storageData.pagination.has_next)&&<footer className="voicedocs-notification-controls"><button type="button" disabled={storageBusy||storagePage<=1} onClick={()=>loadStorage(storagePage-1)}>Previous</button><span>Storage · Page {storagePage}</span><button type="button" disabled={storageBusy||!storageData.pagination.has_next} onClick={()=>loadStorage(storagePage+1)}>Next</button></footer>}
        </section>
      )}

      <button
        type="button"
        className={`voicedocs-notification-bell${isHistoryOpen ? ' is-open' : ''}`}
        onClick={() => {if(!isHistoryOpen){setFilter('all');if(paymentEnabled)void loadPayments(1);void loadStorage(1,true);void loadSecurity(1)}setIsHistoryOpen(current=>!current)}}
        aria-label={isHistoryOpen ? 'Close notifications' : 'Open notifications'}
        aria-expanded={isHistoryOpen}
      >
        <Bell size={20} />
        {count > 0 && <span>{count > 99 ? '99+' : count}</span>}
      </button>
    </div>
  )
}

function StorageNotice({notice,busy,onRead,onDrive}){
  const now=useStorageClock()
  const labels={document:'Document',formatted_version:'Formatted document',custom_template:'Custom template',audio:'Audio recording',transcript:'Audio transcript'}
  const expires=new Date(notice.expires_at)
  const days=Math.max(0,Math.ceil((expires.getTime()-now)/86400000))
  return <article className={'voicedocs-history-item storage-history-notice '+(!notice.read_at?'storage-unread':'')}>
    <span className="voicedocs-history-icon storage-warning-icon"><AlertCircle size={17}/></span>
    <div>
      <strong>{notice.threshold===14?'Final storage warning':'Backup required'} · {labels[notice.resource_type]||'Content'}</strong>
      <p>{days>0?'Back up within '+days+' day'+(days===1?'':'s')+'.':'Backup deadline reached.'} Unbacked content may be removed after 15 days.</p>
      <small>Deadline: {expires.toLocaleString()}</small>
      <div className="storage-notice-actions"><button type="button" onClick={onDrive}>Open Drive</button>{!notice.read_at&&<button type="button" disabled={busy} onClick={onRead}>Mark as read</button>}</div>
    </div>
  </article>
}
