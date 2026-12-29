import test from 'node:test'
import assert from 'node:assert/strict'
import { validateRecord, initialPaymentErrors } from '../src/lib/formValidation.js'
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
