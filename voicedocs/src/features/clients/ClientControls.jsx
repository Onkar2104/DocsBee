import InitialPaymentFields from '../payments/InitialPaymentFields'
import { initialPaymentPayload } from '../payments/paymentUtils'
import { Fragment, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { getApiErrorMessage } from '../../lib/api'
import { notify } from './clientsApi'

export function Loading() { return <p role="status" className="cm-loading"><LoaderCircle size={18} /> Loading…</p> }
export function Pager({ page, pagination, change, profileLayout=false, recordCount, disabled=false }) {
  if(profileLayout){
    const size=pagination.page_size||10, total=pagination.total_records
    const first=recordCount>0?(page-1)*size+1:0
    const last=recordCount>0?first+recordCount-1:0
    return <footer className="vp-pagination"><span>{recordCount>0?'Showing '+first+'–'+last+(total!=null?' of '+total:'')+' records':'0 records'}</span><div className="cm-pager" aria-label="Pagination"><button type="button" disabled={disabled||page<=1} onClick={()=>change(page-1)}>Previous</button><span>Page {page} of {Math.max(1,pagination.total_pages||1)}</span><button type="button" disabled={disabled||!pagination.has_next} onClick={()=>change(page+1)}>Next</button></div></footer>
  }
  return <div className="cm-pager"><button type="button" disabled={page <= 1} onClick={() => change(page - 1)}>Previous</button><span>Page {page} of {Math.max(1, pagination.total_pages || 1)}</span><button type="button" disabled={!pagination.has_next} onClick={() => change(page + 1)}>Next</button></div>
}
export function Filters({ search, setSearch, archived, setArchived }) {
  return <div className="cm-row"><input aria-label="Search" placeholder="Search…" value={search} onChange={e => setSearch(e.target.value)} /><select aria-label="Archive filter" value={archived} onChange={e => setArchived(e.target.value)}><option value="active">Not archived</option><option value="archived">Archived</option><option value="all">All</option></select></div>
}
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
          {fields.map(([key, label, type, required]) => <label className={clientLayout&&!['first_name','last_name'].includes(key)?'vc-form-wide':undefined} key={key}>{label}{required && ' *'}{type === 'status' ? <select value={values[key] || 'pending'} onChange={e => setValues({...values, [key]: e.target.value})}>{['pending','active','on_hold','closed'].map(s => <option key={s} value={s}>{s.replace('_',' ')}</option>)}</select> : type === 'textarea' ? <textarea value={values[key] || ''} onChange={e => setValues({...values, [key]: e.target.value})}/> : <input type={type || 'text'} required={required} value={values[key] || ''} onChange={e => setValues({...values, [key]: e.target.value})}/>}</label>)}
        </FieldGroup>
        {initialPayments&&!initial.id&&<InitialPaymentFields caseLevel={caseLevel} disabled={busy}/>}
        {error && <p role="alert">{error}</p>}
        <div className={clientLayout?"cm-row vc-form-footer":"cm-row"}><button className="primary-button" disabled={busy}>{busy ? 'Saving…' : clientLayout?'Save client':'Save'}</button><button type="button" disabled={busy} onClick={close}>Cancel</button></div>
      </form>
    </section>
  </div>
}
