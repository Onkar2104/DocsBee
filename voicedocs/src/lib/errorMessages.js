// Convert transport failures and API errors to messages for people using DocsBee.
// Never display raw response bodies, validation inputs, stack traces or gateway HTML.
const generic = 'Something went wrong. Please try again.'
const invalid = 'Please check the entered details and try again.'

// Stable codes from the identity and document services. Keep legacy detail
// handling below so either service can be deployed first.
const codedMessages = Object.freeze({
  INVALID_CREDENTIALS: 'Incorrect email address or password.',
  EMAIL_NOT_VERIFIED: 'Please verify your email address first.',
  INVALID_OTP: 'Enter a valid verification code or request a new one.',
  OTP_EXPIRED: 'The verification code has expired. Request a new code.',
  OTP_COOLDOWN_ACTIVE: 'Please wait before requesting another verification code.',
  SESSION_EXPIRED: 'Your session may have expired. Please sign in again.',
  INCORRECT_CURRENT_PASSWORD: 'Current password is incorrect.',
  GOOGLE_DRIVE_REAUTH_REQUIRED: 'Your Google Drive authorization has expired. Please reconnect Google Drive.',
  DRIVE_NOT_CONNECTED: 'Connect or reconnect Google Drive and try again.',
  DOCUMENT_CONTENT_EXPIRED: 'The document content has expired.',
  CASE_ALREADY_ARCHIVED: 'Restore the case before making changes.',
  PAYMENT_ALREADY_RECORDED: 'This payment has already been recorded. Check payment history.',
  INVALID_PAYMENT_AMOUNT: 'Check the entered payment amount and allocations.',
  TEMPLATE_CONTENT_UNAVAILABLE: 'The selected template content is unavailable.',
  DOCUMENT_EDIT_CONFLICT: 'The document has changed. Reload it before retrying.',
})

export function getApiErrorReference(error) {
  const data = error?.response?.data
  const headers = error?.response?.headers
  const candidates = [data?.request_id, typeof headers?.get === 'function' ? headers.get('x-request-id') : undefined, headers?.['x-request-id'], headers?.['X-Request-ID']]
  return candidates.find(value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) || ''
}

// Match known non-persisting AI operations, not every POST request.
function aiOperation(error) {
  const path = String(error?.config?.url || '').split(/[?#]/)[0]
  if (/\/templates\/[^/]+\/format\/?$/.test(path)) return 'template'
  if (/\/documents\/[^/]+\/format\/?$/.test(path)) return 'document'
  if (/\/(template-prepare|supporting-documents\/prepare)\/?$/.test(path)) return 'fields'
  return ''
}

function withReference(message, error, includeReference) {
  const reference = getApiErrorReference(error)
  return reference && includeReference ? message + ' Reference ID: ' + reference + '.' : message
}

function cleanDetail(value) {
  if (typeof value !== 'string') return ''
  const message = value.trim()
  if (!message || message.length > 500 || /[\r\n<>]/.test(message)) return ''
  if (/request failed with status code|network error|internal server error|bad gateway|gateway timeout|service unavailable|traceback|stack trace|sqlalchemy|psycopg|syntaxerror|typeerror|referenceerror|connection refused|ECONN|https?:\/\/|bearer\s|access[_ ]token|refresh[_ ]token|api[_ ]key|client[_ ]secret|password\s*[:=]|\b(?:select|insert into|update)\b.+\b(?:from|where|set|values)\b/i.test(message)) return ''
  return message
}

const fieldNames = {
  email: 'Email address', password: 'Password', new_password: 'New password',
  current_password: 'Current password', confirm_password: 'Confirm password',
  otp: 'Verification code', phone_number: 'Phone number', contact: 'Contact number',
  organization_name: 'Organization name', payment_date: 'Payment date', date: 'Date',
  amount: 'Amount', first_name: 'First name', last_name: 'Last name',
}

function validationMessage(issue) {
  const parts = Array.isArray(issue?.loc) ? issue.loc.filter(part => typeof part === 'string' && !['body', 'query', 'path', 'header', 'cookie'].includes(part)) : []
  const field = parts.at(-1)
  const label = (Object.hasOwn(fieldNames, field) && fieldNames[field]) || (field && /^[a-z][a-z0-9_]{0,60}$/i.test(field) ? field.replace(/_/g, ' ').replace(/^./, char => char.toUpperCase()) : 'This field')
  if (issue?.type === 'blank_required' || (issue?.type === 'missing' && !['otp','password','new_password','current_password','confirm_password','contact','phone_number','phone'].includes(field))) return label + ' is required.'
  const rules = {
    phone_conflict: 'A client with this phone number already exists in your organization.',
    employee_assignment_exists: 'This user is already assigned to this client.',
    file_header: 'The file contents do not match the file type.',
    audio_header: 'The audio content does not match the recording format.',
    audio_provider: 'Check the transcription provider configuration.',
    audio_processing: 'The recording could not be transcribed. Check the format and recording quality.',
    language_blank: 'Select a language or leave it unset.',
    template_case_type: 'Choose a supported case type for this legal category.',
    primary_document_type: 'The primary document type must match the case type.',
    supporting_document_type: 'Choose a supported document type.',
    case_record_value: 'Update this value in the case or client record.',
    file_size: 'Select a nonempty file up to 25 MB.',
    file_format: 'Choose a PDF, JPEG or PNG file.',
    audio_size: 'Choose an audio file up to 25 MB.',
    audio_format: 'Select a supported audio format.',
    audio_empty: 'Choose a nonempty recording.',
    recording_empty: 'Choose a nonempty recording.',
    recording_size: 'Recordings must be 25 MB or smaller.',
    recording_format: 'Select a supported recording format.',
    language_invalid: 'Select a valid language.',
    template_content: 'Check the template content and field definitions.',
    template_values: 'Check the template field values.',
    legal_detail_text: 'Enter no more than 2,000 characters per detail.',
    schedule_case: 'Choose a case for this payment schedule.',
    adjustment_invalid: 'Enter a nonzero adjustment.',
    adjustment_balance: 'Check the resulting fee balance.',
    adjustment_rounding: 'The percentage adjustment rounds to zero.',
    adjustment_installments: 'The reduction exceeds adjustable future installments.',
    template_invalid: 'Check this template value.',
    employee_same: 'Select another employee.',
    employee_ineligible: 'Select an active employee who can view clients and cases.',
    future_payment: 'Payment date cannot be in the future.',
    future_expense: 'Expense date cannot be in the future.',
    installment_required: 'Enter a positive installment amount.',
    due_required: 'Enter the first due date.',
    installment_total: 'Custom installments must equal the agreed fee.',
    installment_limit: 'Use at most 600 monthly installments.',
    allocation_total: 'Allocations exceed the payment amount.',
    allocation_duplicate: 'Select each charge only once.',
    expense_balance: 'Allocation exceeds the outstanding expense.',
    fee_balance: 'Allocation exceeds the outstanding fee.',
    reminder_offsets: 'Enter unique offsets between -365 and 365 days.',
    adjustment_zero: 'Enter a nonzero adjustment.',
    discount_limit: 'A discount cannot exceed 100%.',
    association_client_required: 'Select a client first.',
    case_client_mismatch: 'Select a case belonging to this client.',
    date_order: 'Next hearing date cannot precede filing date.',
    template_category_required: 'Legal category is required for template-based creation.',
    template_or_draft: 'Select either a template or a draft, not both.',
    template_id_required: 'Select a template before selecting a version.',
    duplicate_lawyers: 'Duplicate lawyer assignments are not allowed.',
    draft_verification_required: 'Verify the formatted draft before creating the case.',
    draft_verification_without_content: 'No formatted draft content was provided.',
    outcome_date_required: 'Decision date is required for non-pending outcomes only.',
    outcome_future_date: 'Decision date cannot be in the future.',
    payment_target: 'Select exactly one fee or expense.',
    payment_details_required: 'Enter legal fees or an initial payment.',
    draft_content_invalid: 'Draft content is empty or invalid.',
    review_notes_required: 'Rejection requires review notes.',
    field_schema_required: 'No-fields confirmation requires a field schema.',
    confirm_no_fields_required: 'Explicit no-fields confirmation is required.',
    confirm_no_fields_conflict: 'No-fields confirmation cannot include configured fields.',
    case_selection_invalid: 'Select an active case belonging to this client.',
    decimal_max_places: 'Enter an amount with no more than two decimal places.',
    decimal_max_digits: 'Amount is too large.',
    uuid_parsing: 'Select a valid record.',
    uuid_type: 'Select a valid record.',
    literal_error: 'Select a supported value.',
  }
  if (Object.hasOwn(rules, issue?.type)) return rules[issue.type]
  if (field === 'otp') return 'Enter a valid six-digit verification code.'
  if (field && /password/i.test(field)) return 'Check your password requirements.'
  if (['contact', 'phone_number', 'phone'].includes(field)) return parts.includes('admin') ? 'Enter a valid administrator contact number.' : 'Please enter a valid phone number.'
  if (issue?.type === 'missing') return label + ' is required.'
  if (field === 'email') return 'Enter a valid email address.'
  if (issue?.type === 'string_too_short' && Number.isInteger(issue.ctx?.min_length)) return label + ' must contain at least ' + issue.ctx.min_length + ' characters.'
  if (issue?.type === 'string_too_long' && Number.isInteger(issue.ctx?.max_length)) return label + ' must contain no more than ' + issue.ctx.max_length + ' characters.'
  if (issue?.type === 'string_too_short') return label + ' is too short.'
  if (issue?.type === 'string_too_long') return label + ' is too long.'
  if (['greater_than','greater_than_equal','less_than','less_than_equal'].includes(issue?.type)) return label + ' is outside the allowed range.'
  if (/^date|^datetime/.test(issue?.type || '')) return 'Enter a valid ' + label.toLowerCase() + '.'
  return 'Check ' + label.toLowerCase() + '.'
}

// Keep nested locations intact; do not read raw validation messages or inputs.
function validFieldPart(part) {
  if (Number.isSafeInteger(part)) return part >= 0
  if (typeof part !== 'string') return false
  const validName = /^[a-zA-Z_][a-zA-Z0-9_.-]{0,79}$/.test(part) || /^details\.[a-z][a-z0-9_]{0,79}$/.test(part)
  return validName && !part.split('.').some(key => ['__proto__','constructor','prototype'].includes(key))
}

export function getApiFieldErrors(error) {
  if (![400, 409, 413, 415, 422].includes(Number(error?.response?.status))) return {}
  const data = error.response.data
  const issues = Array.isArray(data?.errors) && data.errors.length ? data.errors : data?.detail
  if (!Array.isArray(issues)) return {}
  const entries = new Map()
  for (const issue of issues) {
    const loc = issue?.loc
    if (!Array.isArray(loc) || !['body','path','query','header','cookie'].includes(loc[0])) continue
    const parts = loc.slice(1)
    if (!parts.length || !parts.every(validFieldPart)) continue
    const path = parts.join('.')
    if (!entries.has(path)) entries.set(path, validationMessage(issue))
  }
  return Object.fromEntries(entries)
}

export function getApiErrorMessage(error, { fallback = generic, auth = false, includeReference = false } = {}) {
  const status = Number(error?.response?.status)
  const data = error?.response?.data
  const detail = data?.detail
  const method = error?.config?.method?.toLowerCase()
  const operation = auth ? '' : aiOperation(error)
  const write = !auth && !operation && Boolean(method && !['get', 'head', 'options'].includes(method))
  const retry = write ? ' Check whether your changes were saved before trying again.' : ' Please try again in a few moments.'
  const unavailable = auth ? 'The account service is temporarily unavailable.' : operation ? 'AI is temporarily unavailable.' : 'Something went wrong.'
  const aiFailure = operation === 'fields' ? 'Could not identify template fields.' : operation ? 'Could not format your ' + operation + '.' : ''
  const friendly = message => withReference((aiFailure ? aiFailure + ' ' : '') + message, error, includeReference)

  if (error?.code === 'ECONNABORTED' || error?.code === 'ETIMEDOUT' || status === 408 || status === 504) {
    return friendly((auth ? 'The account service took too long to respond.' : 'The request took too long to complete.') + retry)
  }
  if (status >= 500) return friendly(unavailable + retry)
  if (operation && status === 429) return friendly('The AI service is busy or has reached its usage limit. Please try again later.')
  if (error?.code === 'ERR_CANCELED') return 'The request was cancelled.'
  if (!error?.response && (error?.isAxiosError || error?.code === 'ERR_NETWORK')) {
    return friendly('Could not connect to DocsBee. Check your connection.' + retry)
  }
  const issues = Array.isArray(data?.errors) && data.errors.length ? data.errors : detail
  if (Array.isArray(issues)) return [...new Set(issues.map(validationMessage))].join(' ') || invalid

  // Only trust known structured codes on an actual HTTP error, not arbitrary local errors.
  // A non-auth 401 still needs session handling even if the server supplied a login code.
  if (status >= 400 && status < 500 && (status !== 401 || auth || data?.code === 'SESSION_EXPIRED')) {
    const code = data?.code
    if (typeof code === 'string' && Object.hasOwn(codedMessages, code)) {
      if (code === 'OTP_COOLDOWN_ACTIVE' || code === 'INVALID_PAYMENT_AMOUNT') {
        return cleanDetail(typeof detail === 'string' ? detail : data?.message) || codedMessages[code]
      }
      return codedMessages[code]
    }
  }

  const message = cleanDetail(data?.success === false ? data?.message : '') || cleanDetail(typeof detail === 'string' ? detail : detail?.message || data?.message || data?.error?.message)
  if (status === 401) {
    if (auth) return message && !/^(unauthorized|not authenticated|invalid credentials)$/i.test(message) ? message : 'The email address, password or verification code is incorrect. Please check and try again.'
    return 'Your session may have expired. Please sign in again.'
  }
  if (status === 403) return message && !/^forbidden$/i.test(message) ? message : 'You do not have permission to perform this action.'
  if (status === 404) return message && !/^not found$/i.test(message) ? message : 'The requested item was not found. It may have been removed.'
  if (status === 409) return message || 'This information conflicts with an existing record. Refresh and try again.'
  if (status === 413) return 'The selected file is too large. Choose a smaller file and try again.'
  if (status === 415) return 'This file type is not supported. Choose a supported file and try again.'
  if (status === 429) return message || 'Too many attempts. Please wait a moment before trying again.'
  if (status === 400 || status === 422) return message || invalid
  if (status >= 400) return message || fallback
  // Preserve deliberate, user-facing local errors without exposing arbitrary runtime messages.
  const localMessages = new Set([
    'Recordings must be 25 MB or smaller.',
    'Select a nonempty recording.',
    'Trash category is unavailable.',
    'No transcript content is available.',
    'Uploaded-audio transcription is not supported in this browser. Use a recent desktop Chrome or Edge version.',
    'This browser cannot capture an audio track from uploaded files. Use a current desktop Chrome or Edge browser.',
    'Email verification was not confirmed.',
    'The server did not return a PDF.',
    'Sign in before backing up files.',
    'The PDF document could not be generated correctly.',
    'Email status could not be confirmed. Please retry.',
    'No formatted content returned.',
    'No published version is available.',
    'Case and client do not match.',
    'Save the document before downloading it as Word.',
    'Browser session changed in another tab. Sign in again.',
  ])
  if (localMessages.has(error?.message)) return error.message
  return fallback
}

