import test from 'node:test'
import assert from 'node:assert/strict'
import { toPaise, initialPaymentErrors as paymentErrors } from '../src/features/payments/paymentUtils.js'
import { chargeControlErrors, allocationErrors, installmentErrors, controlError, validateRecord, initialPaymentErrors } from '../src/lib/formValidation.js'
import { getApiFieldErrors } from '../src/lib/errorMessages.js'

const fields=[['case_title','Case title','text',true],['case_type','Case type','text',true],['court_name','Court name']]
test('missing and whitespace required fields, optional fields stay optional',()=>{
 assert.deepEqual(validateRecord({case_title:'  '},fields),{case_title:'Case title is required.',case_type:'Case type is required.'})
 assert.deepEqual(validateRecord({case_title:'A',case_type:'Civil'},fields),{})
})
test('length and date order are validated together',()=>{
 const result=validateRecord({case_title:'x'.repeat(256),case_type:'Civil',filing_date:'2026-12-02',next_hearing_date:'2026-12-01'},fields)
 assert.deepEqual(Object.keys(result),['case_title','next_hearing_date'])
})
test('client contact validation preserves supported formats',()=>{
 const f=[['phone_number','Phone number','tel',true],['email','Email','email']]
 for (const phone of ['9876543210','+91 9876543210','+1 876 555 1234','00919876543210']) assert.deepEqual(validateRecord({phone_number:phone},f),{})
 assert.deepEqual(Object.keys(validateRecord({phone_number:'123',email:'a@'},f)),['phone_number','email'])
})
test('server errors use safe predictable nested locations, never raw text',()=>{
 const error={response:{status:422,data:{errors:[
 {loc:['body','case_title'],type:'missing',msg:'secret'},
 {loc:['body','next_hearing_date'],type:'date_order'},
 {loc:['body','payment_details','fee','custom_installments',0,'amount'],type:'greater_than'},
 {loc:['body','__proto__'],type:'missing'},
 ]}}}
 const result=getApiFieldErrors(error)
 assert.equal(result.case_title,'Case title is required.')
 assert.match(result.next_hearing_date,/cannot precede/)
 assert.deepEqual(Object.keys(result),['case_title','next_hearing_date','payment_details.fee.custom_installments.0.amount'])
 assert.deepEqual(initialPaymentErrors(result),{custom:'Amount is outside the allowed range.'})
 assert.doesNotMatch(JSON.stringify(result),/secret/)
 assert.deepEqual(getApiFieldErrors({response:{status:500,data:error.response.data}}),{})
})

test('control validation respects optional values, whitespace, password semantics and native constraints', () => {
  const input = {willValidate:true, dataset:{}, validity:{}, value:'   ', minLength:3}
  assert.equal(controlError(input),'')
  assert.match(controlError({...input,required:true}),/required/)
  assert.match(controlError({...input,value:' a '}),/at least 3/)
  assert.equal(controlError({...input,dataset:{password:'true'},required:true}),'')
  assert.equal(controlError({...input,value:'bad',validationMessage:'Invalid date'}),'Invalid date')
  assert.equal(controlError({...input,willValidate:false,required:true}),'')
})

test('confirmation checks exact values and can be corrected',()=>{
  const field={willValidate:true,dataset:{confirm:'new'},value:'password',validity:{},
    form:{elements:{namedItem:()=>({value:'password '})}}}
  assert.match(controlError(field),/match/)
  assert.equal(controlError({...field,value:'password '}),'')
})

test('installment boundaries include all invalid amounts and dates',()=>{
  const row = {amount:'0.01',due_date:'2026-01-01'}
  assert.deepEqual(installmentErrors([row,{...row,amount:'0.29'}],'0.30',toPaise),{})
  assert.deepEqual(Object.keys(installmentErrors([{amount:'1.123'}, {...row,amount:'0'}],'10',toPaise)),
    ['custom_installments.0.amount','custom_installments.0.due_date','custom_installments.1.amount','custom_installments'])
})

test('allocations check each outstanding balance and the payment total',()=>{
  const row={amount:'12.50',outstanding:'12.50'}
  assert.deepEqual(allocationErrors([row],'12.50',toPaise),{})
  assert.deepEqual(Object.keys(allocationErrors([row,{...row,amount:'13'}],'20',toPaise)), ['allocations.1.amount','allocations'])
})

test('map template, upload and array errors while ignoring hostile paths and server text',()=>{
  const errors=[
    {loc:['body','template','values','details.date'],type:'template_invalid',msg:'secret'},
    {loc:['body','values','details.constructor.name'],type:'missing'},
    {loc:['body','allocations',2,'amount'],type:'fee_balance'},
  ]
  const fields=getApiFieldErrors({response:{status:422,data:{errors}}})
  assert.deepEqual(Object.keys(fields),['template.values.details.date','allocations.2.amount'])
  assert.doesNotMatch(JSON.stringify(fields),/secret/)
  assert.match(getApiFieldErrors({response:{status:415,data:{errors:[{loc:['body','file'],type:'file_format'}]}}}).file,/PDF/)
  assert.deepEqual(getApiFieldErrors({response:{status:403,data:{errors}}}),{})
})

test('optional initial payments and simultaneous fee and advance errors', () => {
  const data = new FormData()
  assert.deepEqual(paymentErrors(data), {})
  data.set('initial_amount', '12.345')
  data.set('initial_advance_amount', '-1')
  data.set('initial_date', '2999-01-01')
  assert.deepEqual(Object.keys(paymentErrors(data)).sort(), ['advance_amount','amount','date','due','method'])
  data.set('initial_amount', '0')
  data.set('initial_due', '2025-01-01')
  data.delete('initial_advance_amount')
  assert.deepEqual(paymentErrors(data), {})
})

test('custom initial rows need dates and exact totals after correction', () => {
  const data = new FormData()
  data.set('initial_amount','4.10')
  data.set('initial_schedule','custom')
  data.append('initial_custom_amount','4.09')
  assert.ok(paymentErrors(data).custom)
  data.append('initial_custom_date','2025-01-01')
  assert.ok(paymentErrors(data).custom)
  data.set('initial_custom_amount','4.10')
  assert.deepEqual(paymentErrors(data), {})
})

test('client email and duplicate phone errors stay on the affected field', () => {
  const fields = [['email','Email'],['phone_number','Phone']]
  for (const email of ['a@b..invalid','a..b@example.invalid','a@.invalid']) {
    assert.ok(validateRecord({email},fields).email)
  }
  assert.deepEqual(validateRecord({email:'  '},fields),{})
  const errors = [{loc:['body','phone_number'], type:'phone_conflict', msg:'private'}]
  assert.match(getApiFieldErrors({response:{status:409,data:{errors}}}).phone_number,/already/)
})

test('template errors retain the longest supported schema key, row and item', () => {
  const key = 'details.' + 'a'.repeat(80)
  const errors = [{loc:['body','template','values',key,0,'day'],type:'template_invalid'}]
  const result = getApiFieldErrors({response:{status:422,data:{errors}}})
  assert.deepEqual(Object.keys(result), ['template.values.' + key + '.0.day'])
})

test('charge submit collects native errors for the full schedule and accepts corrections', () => {
  const invalid = name => ({
    name, dataset:{}, value:'', required:true, willValidate:true, validity:{valid:false, valueMissing:true},
  })
  const date = {...invalid(''), dataset:{validationField:'custom_installments.0.due_date'}}
  const fields = [invalid('title'), invalid('amount'), invalid('installment'), date]
  assert.deepEqual(Object.keys(chargeControlErrors(fields,'fee')), [
    'title', 'agreed_amount', 'installment_amount', 'custom_installments.0.due_date',
  ])
  const zero = {...invalid('installment'), value:'0', validity:{valid:false}, validationMessage:'Minimum 0.01'}
  assert.equal(chargeControlErrors([zero],'fee').installment_amount, 'Minimum 0.01')
  assert.deepEqual(chargeControlErrors([{...zero,validity:{valid:true},value:'0.01'}],'fee'), {})
})
