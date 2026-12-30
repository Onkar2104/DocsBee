import InitialPaymentFields from './InitialPaymentForm'
import { initialPaymentPayload, focusPaymentIssue, validatePaymentFields } from '../../features/payments/paymentUtils'
import { Fragment, useState, useRef } from 'react'
import { getApiErrorMessage, getApiFieldErrors } from '../../lib/api'
import { notify } from '../../features/clients/clientsApi'
import DateInput from '../inputs/DateInput'
import './client-form-alignment.css'
import { validateRecord, fieldErrorProps, focusField, initialPaymentErrors } from '../../lib/formValidation'
import './validation.css'

export function RecordForm({ fields, initial, submit, close, initialPayments=false, caseLevel=false, title, clientLayout=false }) {
  const [values, setValues] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [paymentErrors,setPaymentErrors]=useState({})
  const formRef = useRef(null)
  const pending = useRef(false)
  function change(key, value, check = false) {
    const next = {...values, [key]: value}
    setValues(next)
    setFieldErrors(old => {
      const local = validateRecord(next, fields)
      const updated = {...old}
      if (check || old[key]) updated[key] = local[key]
      if (key === 'filing_date' && old.next_hearing_date) updated.next_hearing_date = local.next_hearing_date
      return updated
    })
  }
  function blur(key) { setFieldErrors(old=>({...old,[key]:validateRecord(values,fields)[key]})) }
  async function save(e) {
    e.preventDefault()
    if (pending.current) return
    const errors = validateRecord(values, fields)
    const paymentIssues = initialPayments && !initial.id ? validatePaymentFields(e.currentTarget) : {}
    setFieldErrors(errors)
    setPaymentErrors(paymentIssues)
    setError('')
    const first = Object.keys(errors)[0]
    if (first) {
      requestAnimationFrame(() => focusField(formRef.current, first))
      return
    }
    if (Object.keys(paymentIssues).length) {
      focusPaymentIssue(formRef.current)
      return
    }
    pending.current = true; setBusy(true)
    try { await submit({...Object.fromEntries(fields.map(([key]) => [key, values[key] || null])), ...(initialPayments&&!initial.id?initialPaymentPayload(e.currentTarget):{})}); close() }
    catch (err) {
      const apiErrors = getApiFieldErrors(err)
      setPaymentErrors(initialPaymentErrors(apiErrors))
      const inline = Object.fromEntries(fields.filter(([key])=>apiErrors[key]).map(([key])=>[key,apiErrors[key]]))
      setFieldErrors(inline); setError(getApiErrorMessage(err))
      if (Object.keys(inline).length) requestAnimationFrame(()=>focusField(formRef.current,Object.keys(inline)[0]))
      else if(Object.keys(initialPaymentErrors(apiErrors)).length)focusPaymentIssue(formRef.current)
      else notify('error', 'Unable to save', getApiErrorMessage(err))
    }
    finally { pending.current = false; setBusy(false) }
  }
  const FieldGroup = clientLayout ? 'div' : Fragment
  return <div className={'cm-modal'+(clientLayout?' vc-record-modal':'')}>
    <section role="dialog" aria-modal="true" aria-label={title || "Edit record"}>
      <form ref={formRef} noValidate onSubmit={save}>
        <div className={clientLayout?"cm-row vc-form-heading":"cm-row"} style={{justifyContent:"space-between"}}>
          <h2>{title || (initial.id ? "Edit record" : "Add record")}</h2><button type="button" aria-label="Close" disabled={busy} onClick={close}>×</button>
        </div>
        {clientLayout&&<p className="vc-form-intro">{initial.id?'Update the existing client information.':'Enter the client’s contact information.'}</p>}
        <FieldGroup {...(clientLayout?{className:'vc-form-grid'}:{})}>
          {fields.map(([key, label, type, required]) => <label className={clientLayout&&!['first_name','last_name'].includes(key)?'vc-form-wide':undefined} key={key}>{label}{required && ' *'}{type === 'status' ? <select data-validation-field={key} {...fieldErrorProps(key,fieldErrors)} onBlur={()=>blur(key)} value={values[key] || 'pending'} onChange={e => change(key,e.target.value)}>{['pending','active','on_hold','closed'].map(s => <option key={s} value={s}>{s.replace('_',' ')}</option>)}</select> : type === 'textarea' ? <textarea data-validation-field={key} {...fieldErrorProps(key,fieldErrors)} onBlur={()=>blur(key)} value={values[key] || ''} onChange={e => change(key,e.target.value)}/> : type === 'date' ? <DateInput name={key} required={required} ariaInvalid={Boolean(fieldErrors[key])} value={values[key] || ''} onChange={date=>change(key,date,true)}/> : <input data-validation-field={key} {...fieldErrorProps(key,fieldErrors)} onBlur={()=>blur(key)} onInvalid={()=>blur(key)} type={type || 'text'} required={required} value={values[key] || ''} onChange={e => change(key,e.target.value)}/>}{fieldErrors[key]&&<small className="validation-field-error" id={"validation-"+key} role="alert">{fieldErrors[key]}</small>}</label>)}
        </FieldGroup>
        {initialPayments&&!initial.id&&<InitialPaymentFields caseLevel={caseLevel} disabled={busy} errors={paymentErrors} setErrors={setPaymentErrors} clearError={key=>setPaymentErrors(old=>({...old,[key]:undefined}))}/>}
        {error && <p role="alert">{error}</p>}
        <div className={clientLayout?"cm-row vc-form-footer client-form-actions":"cm-row"}><button className="primary-button" disabled={busy}>{busy ? 'Saving…' : clientLayout?'Save client':'Save'}</button><button type="button" disabled={busy} onClick={close}>Cancel</button></div>
      </form>
    </section>
  </div>
}

