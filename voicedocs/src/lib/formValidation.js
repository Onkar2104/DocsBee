export function normalizeRegistrationContact(value){
  if(typeof value!=='string'||value.length>40||!/^[+0-9 ()-]+$/.test(value.trim()))return null
  let number=value.trim().replace(/[ ()-]/g,'')
  if(/^[1-9][0-9]{9}$/.test(number))number='+91'+number
  if(!/^\+[1-9][0-9]{7,14}$/.test(number))return null
  if(number.startsWith('+91')&&!/^\+91[1-9][0-9]{9}$/.test(number))return null
  return number
}

// Existing backend constraints for the shared client and case record forms.
const limits = Object.freeze({case_title:255,case_type:100,case_number:100,court_name:255,description:20000,legal_category:100,first_name:100,last_name:100,phone_number:64,email:255})
export function validateRecord(values, fields) {
  const errors = {}
  for (const [key, label, , required] of fields) {
    const value = String(values[key] ?? '').trim()
    if (required && !value) errors[key] = label + ' is required.'
    else if (limits[key] && value.length > limits[key]) errors[key] = label + ' cannot exceed ' + limits[key] + ' characters.'
    else if (key === 'email' && value && !/^[^.\s@]+(?:\.[^.\s@]+)*@[^.\s@]+(?:\.[^.\s@]+)+$/.test(value)) errors[key] = 'Enter a valid email address.'
    else if (key === 'phone_number' && value && !validPhone(value)) errors[key] = 'Enter a valid phone number.'
  }
  if (values.filing_date && values.next_hearing_date && values.next_hearing_date < values.filing_date) errors.next_hearing_date = 'Next hearing date cannot precede filing date.'
  return errors
}
function validPhone(value) {
  let phone = value.replace(/[\s().-]/g, '')
  if (phone.startsWith('00')) phone = '+' + phone.slice(2)
  if (/^0?[6-9][0-9]{9}$/.test(phone)) phone = '+91' + phone.slice(-10)
  else if (/^91[6-9][0-9]{9}$/.test(phone)) phone = '+' + phone
  return /^\+[1-9][0-9]{7,14}$/.test(phone) && (!phone.startsWith('+91') || /^\+91[6-9][0-9]{9}$/.test(phone))
}
export function fieldErrorProps(key, errors) {
  return { 'aria-invalid': Boolean(errors[key]), 'aria-describedby': errors[key] ? 'validation-' + key : undefined }
}
export function focusField(form, key) {
  if (!form || !key) return
  const field = [...form.querySelectorAll('[data-validation-field], [data-case-field], [name], [aria-invalid="true"]')]
    .find(el => [el.dataset.validationField, el.dataset.caseField, el.name].includes(key))
  if (!field) return
  const details = field.closest('details')
  if (details) details.open = true
  field.focus()
  field.scrollIntoView?.({block:'nearest'})
}

// Translate existing nested payment API fields to InitialPaymentFields keys.
export function initialPaymentErrors(errors) {
  const aliases = {'fee.agreed_amount':'amount','fee.title':'title','fee.payment_schedule':'schedule','fee.first_due_date':'due','fee.installment_amount':'installment','fee.notes':'notes','advance.amount':'advance_amount','advance.payment_date':'date','advance.payment_method':'method','advance.transaction_reference':'reference','advance.notes':'advance_notes'}
  const result = {}
  for (const [key,message] of Object.entries(errors)) {
    if (!key.startsWith('payment_details.')) continue
    const path=key.slice('payment_details.'.length)
    const alias=aliases[path] || (path.startsWith('fee.custom_installments')?'custom':null)
    if (alias) result[alias]=message
  }
  return result
}

// Keep the browser's type, range, pattern and date constraints in one place.
// Passwords are compared exactly, including spaces and when visibility changes.
export function controlError(field) {
  if (!field.willValidate) return ''
  const value = field.dataset.password || field.dataset.confirm ? field.value : field.value.trim()
  if (field.validity.badInput) return field.validationMessage
  if (field.required && (!value || field.validity.valueMissing)) return 'This field is required.'
  if (value && field.minLength > 0 && value.length < field.minLength) {
    return 'Enter at least ' + field.minLength + ' characters.'
  }
  if (field.dataset.confirm && value !== field.form.elements.namedItem(field.dataset.confirm)?.value) {
    return 'Passwords do not match.'
  }
  if (field.validationMessage) return field.validationMessage
  return field.id === 'adminContact' && !normalizeRegistrationContact(value)
    ? 'Enter a 10-digit Indian number or include an international country code.'
    : ''
}

export function allocationErrors(rows, payment, toPaise) {
  const errors = {}
  let total = 0
  rows.forEach((row, index) => {
    const value = toPaise(row.amount)
    total += value
    const key = 'allocations.' + index + '.amount'
    if (!/^\d+(?:\.\d{1,2})?$/.test(row.amount) || value <= 0) errors[key] = 'Enter a positive amount with up to two decimal places.'
    else if (value > toPaise(row.outstanding)) errors[key] = 'Allocation exceeds the outstanding balance.'
  })
  if (total > toPaise(payment)) errors.allocations = 'Allocations exceed the payment amount.'
  return errors
}

// Run native constraints alongside the charge rules so one invalid input cannot
// prevent feedback for dates, custom installments and the case picker.
export function chargeControlErrors(elements, mode) {
  const aliases = {
    amount: mode === 'fee' ? 'agreed_amount' : 'amount',
    installment: 'installment_amount',
    notes: mode === 'fee' ? 'notes' : 'description',
  }
  const issues = {}
  for (const field of elements) {
    if (!field.willValidate || field.validity.valid) continue
    const key = field.dataset.validationField || aliases[field.name] || field.name
    if (key) issues[key] = controlError(field)
  }
  return issues
}

export function installmentErrors(rows, amount, toPaise) {
  const errors = {}
  let total = 0
  rows.forEach((row, index) => {
    const path = 'custom_installments.' + index
    const value = toPaise(row.amount)
    if (value <= 0 || value > 99999999999999) errors[path + '.amount'] = 'Enter a positive installment with up to two decimal places.'
    if (!row.due_date) errors[path + '.due_date'] = 'Enter a valid due date.'
    total += value
  })
  if (total !== toPaise(amount)) errors.custom_installments = 'Installments must add up to the agreed fee.'
  return errors
}
