import InitialPaymentFields from './InitialPaymentForm'
import { initialPaymentPayload } from '../../features/payments/paymentUtils'
import { Fragment, useState } from 'react'
import { getApiErrorMessage } from '../../lib/api'
import { notify } from '../../features/clients/clientsApi'
import DateInput from '../inputs/DateInput'
import './client-form-alignment.css'

export function RecordForm({ fields, initial, submit, close, initialPayments=false, caseLevel=false, title, clientLayout=false }) {
  const [values, setValues] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(e) {
    e.preventDefault(); setBusy(true); setError('')
    try { await submit({...Object.fromEntries(fields.map(([key]) => [key, values[key] || null])), ...(initialPayments&&!initial.id?initialPaymentPayload(e.currentTarget):{})}); close() }
    catch (err) { setError(getApiErrorMessage(err)); notify('error', 'Unable to save', getApiErrorMessage(err)) }
    finally { setBusy(false) }
  }
  const FieldGroup = clientLayout ? 'div' : Fragment
  return <div className={'cm-modal'+(clientLayout?' vc-record-modal':'')}>
    <section role="dialog" aria-modal="true" aria-label={title || "Edit record"}>
      <form onSubmit={save}>
        <div className={clientLayout?"cm-row vc-form-heading":"cm-row"} style={{justifyContent:"space-between"}}>
          <h2>{title || (initial.id ? "Edit record" : "Add record")}</h2><button type="button" aria-label="Close" disabled={busy} onClick={close}>×</button>
        </div>
        {clientLayout&&<p className="vc-form-intro">{initial.id?'Update the existing client information.':'Enter the client’s contact information.'}</p>}
        <FieldGroup {...(clientLayout?{className:'vc-form-grid'}:{})}>
          {fields.map(([key, label, type, required]) => <label className={clientLayout&&!['first_name','last_name'].includes(key)?'vc-form-wide':undefined} key={key}>{label}{required && ' *'}{type === 'status' ? <select value={values[key] || 'pending'} onChange={e => setValues({...values, [key]: e.target.value})}>{['pending','active','on_hold','closed'].map(s => <option key={s} value={s}>{s.replace('_',' ')}</option>)}</select> : type === 'textarea' ? <textarea value={values[key] || ''} onChange={e => setValues({...values, [key]: e.target.value})}/> : type === 'date' ? <DateInput name={key} required={required} value={values[key] || ''} onChange={date=>setValues(old=>({...old,[key]:date}))}/> : <input type={type || 'text'} required={required} value={values[key] || ''} onChange={e => setValues({...values, [key]: e.target.value})}/>}</label>)}
        </FieldGroup>
        {initialPayments&&!initial.id&&<InitialPaymentFields caseLevel={caseLevel} disabled={busy}/>}
        {error && <p role="alert">{error}</p>}
        <div className={clientLayout?"cm-row vc-form-footer client-form-actions":"cm-row"}><button className="primary-button" disabled={busy}>{busy ? 'Saving…' : clientLayout?'Save client':'Save'}</button><button type="button" disabled={busy} onClick={close}>Cancel</button></div>
      </form>
    </section>
  </div>
}
