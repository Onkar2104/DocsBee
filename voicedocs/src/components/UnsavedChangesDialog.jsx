import { createPortal } from 'react-dom'
import { useEffect, useId, useRef } from 'react'
import { AlertTriangle, Save, X } from 'lucide-react'
import './unsavedChangesDialog.css'

export default function UnsavedChangesDialog({ kind = 'document', busy = false, saveDisabled = false, onSave, onStay, onDiscard }) {
  const dialog = useRef(null)
  const heading = useId()
  const description = useId()
  useEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])
  return createPortal(<dialog ref={dialog} className="uc-dialog" aria-labelledby={heading} aria-describedby={description}
    onCancel={event => { event.preventDefault(); if (!busy) onStay() }}>
    <div className="uc-top">
      <span className="uc-symbol"><AlertTriangle size={23} aria-hidden="true"/></span>
      <button type="button" className="uc-close" aria-label="Continue editing" disabled={busy} onClick={onStay}><X size={20}/></button>
    </div>
    <h2 id={heading}>You have unsaved changes</h2>
    <p id={description}>Your latest changes haven't been saved. Save your {kind} before leaving, or continue editing.</p>
    <div className="uc-actions">
      <button type="button" className="uc-primary" disabled={busy || saveDisabled} onClick={onSave}><Save size={17}/>{busy ? 'Please wait…' : 'Save and leave'}</button>
      <button type="button" className="uc-secondary" disabled={busy} onClick={onStay}>Continue editing</button>
      <button type="button" className="uc-discard" disabled={busy} onClick={onDiscard}>Leave without saving</button>
    </div>
  </dialog>, document.body)
}
