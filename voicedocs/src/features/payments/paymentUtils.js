export function toPaise(value){
 const s=String(value)
 if(!/^\d+(\.\d{1,2})?$/.test(s))return 0
 const [whole,fraction='']=s.split('.')
 return Number(whole)*100+Number(fraction.padEnd(2,'0'))
}

export function hasPaymentInput(form){
 const data=new FormData(form)
 return ['initial_amount','initial_advance_amount','initial_installment','initial_notes','initial_advance_notes'].some(name=>String(data.get(name)||'').trim()!=='')||data.getAll('initial_custom_amount').some(value=>String(value).trim()!=='')
}

export function validatePaymentFields(form) {
  return initialPaymentErrors(new FormData(form))
}

export function initialPaymentErrors(data) {
  const value = key => String(data.get('initial_' + key) || '').trim()
  const amount = value('amount')
  const received = value('advance_amount')
  const schedule = value('schedule') || 'once'
  const installment = value('installment')
  const errors = {}
  const validMoney = v => /^\d+(?:\.\d{1,2})?$/.test(v) && Number.isFinite(Number(v)) && toPaise(v) <= 99999999999999

  if (amount && !validMoney(amount)) errors.amount = 'Enter legal fees as a valid amount with up to two decimal places.'
  if (received) {
    if (!validMoney(received) || Number(received) <= 0) errors.advance_amount = 'Enter a positive payment with up to two decimal places.'
    if (!value('date')) errors.date = 'Enter a valid payment date in DD-MM-YYYY format.'
    else if (value('date') > new Date().toLocaleDateString('en-CA', {timeZone:'Asia/Kolkata'})) errors.date = 'Payment date cannot be in the future.'
    if (!value('method')) errors.method = 'Select a payment method for the amount received.'
  }
  if (!amount) return errors

  if (['once','monthly'].includes(schedule) && !value('due')) errors.due = 'Enter the first due date for the fee schedule.'
  if (['monthly','hearing_fixed','hearing_additional'].includes(schedule) && (!validMoney(installment) || Number(installment) <= 0)) {
    errors.installment = 'Enter a valid installment amount.'
  }
  if (schedule === 'custom') {
    const amounts = data.getAll('initial_custom_amount').map(String)
    const dates = data.getAll('initial_custom_date').map(String)
    if (!amounts.length || amounts.some((v,i) => !validMoney(v) || Number(v) <= 0 || !dates[i])) {
      errors.custom = 'Complete each custom installment amount and due date.'
    } else if (!errors.amount && amounts.reduce((sum,v) => sum + toPaise(v),0) !== toPaise(amount)) {
      errors.custom = 'Custom installments must add up to the agreed legal fees.'
    }
  }
  return errors
}

export function focusPaymentIssue(form) {
  requestAnimationFrame(() => {
    const first = form?.querySelector('.payment-initial [aria-invalid="true"]')
    first?.focus()
    first?.scrollIntoView({block:'nearest'})
  })
}

export function initialPaymentPayload(form,{alwaysOpen=false}={}){
 const f=new FormData(form),v=k=>String(f.get('initial_'+k)||'').trim()
 const amount=v('amount'),received=v('advance_amount')
 if(!alwaysOpen&&!f.has('initial_enabled'))return {}
 if(alwaysOpen&&!amount&&!received)return {}
 const schedule=v('schedule')||'once'
 const fee=amount?{title:v('title')||'Legal fees',agreed_amount:amount,payment_schedule:schedule,first_due_date:v('due')||null,installment_amount:v('installment')||null,custom_installments:schedule==='custom'?f.getAll('initial_custom_amount').map((value,index)=>({amount:value,due_date:f.getAll('initial_custom_date')[index]})).filter(row=>row.amount&&row.due_date):[],notes:v('notes')||null}:null
 const advance=received?{amount:received,payment_method:v('method'),payment_date:v('date'),transaction_reference:v('reference')||null,idempotency_key:v('key')||crypto.randomUUID(),notes:v('advance_notes')||null}:null
 return fee||advance?{payment_details:{fee,advance}}:{}
}
