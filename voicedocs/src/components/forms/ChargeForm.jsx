import AmountInput from '../inputs/AmountInput'
import { useEffect, useRef, useState } from 'react'
import SearchPicker from '../SearchPicker'
import LocalDateInput from '../inputs/DateInput'
import { createFee, createExpense, paymentSummary } from '../../features/payments/paymentsApi'
import { Plus } from 'lucide-react'
import { get, post } from '../../features/clients/clientsApi'
import { getApiErrorMessage, getApiFieldErrors } from '../../lib/api'
import { notify } from '../../features/clients/clientsApi'
import '../../features/payments/payments.css'
import { toPaise } from '../../features/payments/paymentUtils'
import { useInvalidFocus } from './useInvalidFocus'
import { fieldErrorProps, installmentErrors } from '../../lib/formValidation'
import './validation.css'
const schedules={once:'One-time',monthly:'Monthly',custom:'Custom installments',flexible:'Flexible',hearing_fixed:'Per hearing (fixed total)',hearing_additional:'Per hearing (additional)',completion:'Case completion'}
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'})
export default function ChargeForm({mode,clientId,caseId,admin,archived,revision,close,changed}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 const [fieldErrors,setFieldErrors]=useState({})
 const formRef=useRef(null)
 useInvalidFocus(formRef,fieldErrors,busy)
 function changeInstallments(rows){
  setCustom(rows)
  setFieldErrors(old=>{
   const remaining=Object.fromEntries(Object.entries(old).filter(([key])=>!key.startsWith('custom_installments')))
   if(!Object.keys(old).some(key=>key.startsWith('custom_installments')))return remaining
   return {...remaining,...installmentErrors(rows,formRef.current?.elements.namedItem('amount')?.value,toPaise)}
  })
 }
 const clearField=key=>setFieldErrors(old=>({...old,[key]:undefined}))
 const feedback=key=>fieldErrors[key]&&<small className="validation-field-error" id={"validation-"+key} role="alert">{fieldErrors[key]}</small>
 const [categories,setCategories]=useState(null),[category,setCategory]=useState(''),[addingCategory,setAddingCategory]=useState(false),[categoryName,setCategoryName]=useState(''),[categoryError,setCategoryError]=useState(''),[categoryBusy,setCategoryBusy]=useState(false),[categoryRetry,setCategoryRetry]=useState(0)
 useEffect(()=>{
  if(mode!=='expense')return
  let active=true
  get('/payments/expense-categories').then(data=>{if(active){setCategories(data);setCategoryError('')}}).catch(e=>{if(active)setCategoryError(getApiErrorMessage(e))})
  return()=>{active=false}
 },[mode,categoryRetry])
 async function addCategory(){
  if(categoryBusy||!categoryName.trim())return
  setCategoryBusy(true);setCategoryError('')
  try{
   const name=await post('/payments/expense-categories',{name:categoryName.trim()})
   setCategories(old=>[...new Set([...(old||[]),name])].sort((a,b)=>a.localeCompare(b)))
   setCategory(name);setCategoryName('');setAddingCategory(false)
   try {
    const fresh=await get('/payments/expense-categories')
    setCategories([...new Set([...fresh,name])].sort((a,b)=>a.localeCompare(b)))
   } catch {
    // The confirmed category remains selectable if refreshing fails.
   }
  }catch(e){
   if(e.response?.status===409){
    try{
     const fresh=await get('/payments/expense-categories')
     const normalize=value=>value.trim().replace(/\s+/g,' ').toLowerCase()
     const existing=fresh.find(value=>normalize(value)===normalize(categoryName))
     setCategories(fresh)
     if(existing){setCategory(existing);setCategoryName('');setAddingCategory(false);return}
    }catch{
     // Preserve the original creation error if recovery fails.
    }
   }
   setCategoryError(getApiErrorMessage(e))
  }finally{setCategoryBusy(false)}
 }
 const [chargesRaised,setChargesRaised]=useState('client')
 const [credit,setCredit]=useState(null),[applyCredit,setApplyCredit]=useState(true)
 useEffect(()=>{if(!admin||archived)return;let active=true;paymentSummary({clientId}).then(data=>{if(active)setCredit({clientId,revision,amount:data.unallocated_credit})}).catch(()=>{if(active)setCredit(null)});return()=>{active=false}},[admin,archived,clientId,revision])
 const available=credit?.clientId===clientId&&credit.revision===revision?Number(credit.amount):0
 const [selectedCase,setSelectedCase]=useState(null)
 const chargeCase=caseId||selectedCase
 const [schedule,setSchedule]=useState('once'),[custom,setCustom]=useState([{amount:'',due_date:''}])
 async function save(e){
  e.preventDefault();const f=new FormData(e.currentTarget);const val=n=>String(f.get(n)||'').trim()
  const scope={client_id:clientId,case_id:chargeCase||null}
  if(busy||categoryBusy||addingCategory)return
  const issues={}
  if(mode!=='payment'&&!chargeCase)issues.case_id='Select a case before saving.'
  if(mode==='fee'&&!val('title'))issues.title='Fee title is required.'
  if(mode==='expense'&&!val('category'))issues.category='Select an expense category.'
  const amountKey=mode==='fee'?'agreed_amount':'amount'
  if(!val('amount'))issues[amountKey]='Amount is required.'
  else if(!/^\d+(?:\.\d{1,2})?$/.test(val('amount'))||Number(val('amount'))>(999999999999.99)||Number(val('amount'))<(mode==='fee'?0:0.01))issues[amountKey]='Enter a valid amount with up to two decimal places.'
  if(mode==='fee'&&['once','monthly'].includes(schedule)&&!val('due'))issues.first_due_date='Enter the first due date.'
  if(mode==='fee'&&['monthly','hearing_fixed','hearing_additional'].includes(schedule)&&!val('installment'))issues.installment_amount='Enter an installment amount.'
  if(mode==='expense'&&!val('date'))issues.expense_date='Enter an expense date.'
  if(mode==='fee'&&schedule==='custom')Object.assign(issues,installmentErrors(custom,val('amount'),toPaise))
  setFieldErrors(issues);setError('')
  if(Object.keys(issues).length)return
  setBusy(true);setError('')
  try{
   if(mode==='fee')await createFee({...scope,apply_available_credit:applyCredit&&available>0,title:val('title'),agreed_amount:val('amount'),payment_schedule:schedule,first_due_date:val('due')||null,installment_amount:val('installment')||null,custom_installments:schedule==='custom'?custom:[],notes:val('notes')||null})
   if(mode==='expense')await createExpense({...scope,apply_available_credit:applyCredit&&available>0&&chargesRaised==='client',category:val('category'),description:val('notes'),amount:val('amount'),expense_date:val('date'),due_date:val('due')||null,is_billable:chargesRaised==='client'})
    close();changed();notify('success','Financial record saved','','payment')
  }catch(err){setFieldErrors(getApiFieldErrors(err));setError(getApiErrorMessage(err))}finally{setBusy(false)}
 }

 return <div className="cm-modal payment-modal v8-record-dialog"><section role="dialog" aria-modal="true" aria-label="Financial record"><header className="payment-heading"><div><h2>{mode==='fee'?'Add fee agreement':mode==='expense'?'Add expense':'Record client payment'}</h2><p>{mode==='fee'?'Define the fee and payment schedule.':mode==='expense'?'Record an expense for this client or case.':'Record money received and allocate it if needed.'}</p></div><button type="button" aria-label="Close dialog" disabled={busy||categoryBusy} onClick={()=>close()}>×</button></header><form ref={formRef} onSubmit={save}><fieldset disabled={busy}>
 {!caseId&&mode!=='payment'&&<SearchPicker required path={'/clients/'+clientId+'/cases'} value={selectedCase} change={id=>{setSelectedCase(id);setSchedule('once');clearField("case_id")}} label="Associated case *" title={row=>row.case_title} disabled={busy}/>} {feedback("case_id")}
 {mode==='fee'&&<><label>Fee title *<input name="title" required maxLength={255} {...fieldErrorProps("title",fieldErrors)} onBlur={e=>setFieldErrors(old=>({...old,title:e.target.value.trim()?"":"Fee title is required."}))} onInvalid={()=>setFieldErrors(old=>({...old,title:"Fee title is required."}))} onChange={e=>{if(fieldErrors.title&&e.target.value.trim())clearField("title")}}/>{feedback("title")}</label><label>Payment arrangement *<select value={schedule} {...fieldErrorProps("payment_schedule",fieldErrors)} onChange={e=>{setSchedule(e.target.value);setFieldErrors({})}}>{Object.entries(schedules).filter(([v])=>chargeCase||!['hearing_fixed','hearing_additional','completion'].includes(v)).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>{feedback("payment_schedule")}</label></>}
 {mode==='expense'&&<div className="expense-category-field"><label htmlFor="expense-category">Category *</label><div className="expense-category-row"><select id="expense-category" name="category" {...fieldErrorProps("category",fieldErrors)} onInvalid={()=>setFieldErrors(old=>({...old,category:"Select an expense category."}))} required value={category} disabled={!categories||categoryBusy||addingCategory} onChange={e=>{setCategory(e.target.value);clearField("category")}}><option value="">{categories?'Select category':'Loading categories…'}</option>{categories?.map(name=><option key={name} value={name}>{name}</option>)}</select>{feedback("category")}<button type="button" aria-label="Add category" title="Add category" disabled={!categories||categoryBusy||addingCategory} onClick={()=>{setAddingCategory(true);setCategoryError('')}}><Plus size={20}/></button></div>{addingCategory&&<div className="expense-category-create"><label>New category *<input value={categoryName} maxLength={100} disabled={categoryBusy} onChange={e=>setCategoryName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addCategory()}}}/></label><div className="payment-actions"><button type="button" disabled={categoryBusy} onClick={()=>{setAddingCategory(false);setCategoryName('');setCategoryError('')}}>Cancel</button><button type="button" className="payment-primary" disabled={categoryBusy||!categoryName.trim()} onClick={addCategory}>{categoryBusy?'Saving…':'Add category'}</button></div></div>}{categoryError&&<p role="alert">{categoryError}{!categories&&<button type="button" onClick={()=>{setCategoryError('');setCategoryRetry(v=>v+1)}}>Retry</button>}</p>}</div>}
 <label>Amount (INR) *<AmountInput name="amount" {...fieldErrorProps(mode==='fee'?'agreed_amount':'amount',fieldErrors)} onInvalid={()=>setFieldErrors(old=>({...old,[mode==='fee'?'agreed_amount':'amount']:"Enter a valid amount."}))} onChange={e=>{
  clearField(mode==='fee'?'agreed_amount':'amount')
  if(mode==='fee'&&schedule==='custom'&&fieldErrors.custom_installments){
   const message=installmentErrors(custom,e.target.value,toPaise).custom_installments
   setFieldErrors(old=>({...old,custom_installments:message}))
  }
 }} min={mode==='fee'?0:0.01} max="999999999999.99" step="0.01" required/>{feedback(mode==='fee'?'agreed_amount':'amount')}</label>
 {mode==='fee'&&['monthly','hearing_fixed','hearing_additional'].includes(schedule)&&<label>Installment / hearing amount *<AmountInput name="installment" {...fieldErrorProps("installment_amount",fieldErrors)} onChange={()=>clearField("installment_amount")} min="0.01" step="0.01" required/>{feedback("installment_amount")}</label>}
 {mode==='fee'&&schedule==='custom'&&<div>{custom.map((row,i)=><div className="cm-row" key={i}><label>Amount *<AmountInput {...fieldErrorProps('custom_installments.'+i+'.amount',fieldErrors)} data-validation-field={'custom_installments.'+i+'.amount'} min="0.01" step="0.01" required value={row.amount} onChange={e=>changeInstallments(custom.map((x,j)=>j===i?{...x,amount:e.target.value}:x))}/>{feedback('custom_installments.'+i+'.amount')}</label><label>Due date *<LocalDateInput name={"installment-date-"+i} errorKey={'custom_installments.'+i+'.due_date'} ariaInvalid={Boolean(fieldErrors['custom_installments.'+i+'.due_date'])} required value={row.due_date} onChange={date=>changeInstallments(custom.map((x,j)=>j===i?{...x,due_date:date}:x))}/>{feedback('custom_installments.'+i+'.due_date')}</label>{custom.length>1&&<button type="button" onClick={()=>changeInstallments(custom.filter((_,j)=>j!==i))}>Remove</button>}</div>)}<button type="button" disabled={custom.length>=600} onClick={()=>changeInstallments([...custom,{amount:'',due_date:''}])}>Add installment</button>{feedback("custom_installments")}</div>}
 {(mode==='expense'||mode==='fee'&&['once','monthly','hearing_additional'].includes(schedule))&&<label>Due date{mode==='fee'&&['once','monthly'].includes(schedule)?' *':''}<LocalDateInput name="due" errorKey={mode==="fee"?"first_due_date":"due_date"} ariaInvalid={Boolean(fieldErrors[mode==='fee'?'first_due_date':'due_date'])} onChange={()=>clearField(mode==='fee'?'first_due_date':'due_date')} required={mode==='fee'&&['once','monthly'].includes(schedule)}/>{feedback(mode==='fee'?'first_due_date':'due_date')}</label>}
 {mode!=='fee'&&<label>Date *<LocalDateInput name="date" errorKey="expense_date" defaultValue={today()} required ariaInvalid={Boolean(fieldErrors.expense_date)} onChange={()=>clearField("expense_date")}/>{feedback("expense_date")}</label>}
 {mode==='expense'&&<div className="expense-charges-field" role="group" aria-labelledby="expense-charges-label"><span id="expense-charges-label">Charges Raised *</span><div className="expense-charges-options">{[['self','Self'],['client','Client']].map(([value,label])=><label key={value}><input type="radio" name="charges_raised" value={value} checked={chargesRaised===value} onChange={()=>setChargesRaised(value)}/>{label}</label>)}</div></div>}
 
 {(mode==='fee'||(mode==='expense'&&chargesRaised==='client'))&&available>0&&<label><input type="checkbox" checked={applyCredit} onChange={e=>setApplyCredit(e.target.checked)}/> Apply available credit ({new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(available)}) to this charge if billable</label>}
 <label>{mode==='expense'?'Description (optional)':'Notes'}<textarea name="notes" {...fieldErrorProps(mode==='fee'?'notes':'description',fieldErrors)} maxLength={5000} onChange={()=>clearField(mode==='fee'?'notes':'description')}/>{feedback(mode==='fee'?'notes':'description')}</label></fieldset>
 {error&&<p role="alert">{error}</p>}<footer className="payment-actions payment-dialog-footer"><button type="button" disabled={busy||categoryBusy} onClick={()=>close()}>Cancel</button><button className="payment-primary" disabled={busy||categoryBusy||addingCategory||(mode==='expense'&&!category)}>{busy?'Saving…':'Save'}</button></footer></form></section></div>
}

