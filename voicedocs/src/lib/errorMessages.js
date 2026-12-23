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
  if (/\/clients\/[^/]+\/cases\/draft-format\/?$/.test(path)) return 'draft'
  if (/\/templates\/[^/]+\/format\/?$/.test(path)) return 'template'
  if (/\/documents\/[^/]+\/format\/?$/.test(path)) return 'document'
  if (/\/(template-prepare|supporting-documents\/prepare)\/?$/.test(path)) return 'fields'
  return ''
}

function quotaRetryMessage(error) {
  const headers = error?.response?.headers
  const value = typeof headers?.get === 'function' ? headers.get('retry-after') : headers?.['retry-after'] ?? headers?.['Retry-After']
  if (typeof value !== 'string' || !/^[1-9][0-9]{0,9}$/.test(value)) return ''
  const seconds = Number(value)
  return seconds < 60
    ? ` Wait at least ${seconds} second${seconds === 1 ? '' : 's'} before retrying.`
    : ` Wait at least ${Math.ceil(seconds / 60)} minute${seconds === 60 ? '' : 's'} before retrying.`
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
  const label = fieldNames[field] || (field && /^[a-z][a-z0-9_]{0,60}$/i.test(field) ? field.replace(/_/g, ' ').replace(/^./, char => char.toUpperCase()) : 'This field')
  if (field === 'otp') return 'Enter a valid six-digit verification code.'
  if (field && /password/i.test(field)) return 'Check your password requirements.'
  if (['contact', 'phone_number', 'phone'].includes(field)) return parts.includes('admin') ? 'Enter a valid administrator contact number.' : 'Please enter a valid phone number.'
  if (issue?.type === 'missing') return label + ' is required.'
  if (field === 'email') return 'Enter a valid email address.'
  if (issue?.type === 'string_too_short' && Number.isInteger(issue.ctx?.min_length)) return label + ' must contain at least ' + issue.ctx.min_length + ' characters.'
  if (issue?.type === 'string_too_long' && Number.isInteger(issue.ctx?.max_length)) return label + ' must contain no more than ' + issue.ctx.max_length + ' characters.'
  if (/^date|^datetime/.test(issue?.type || '')) return 'Enter a valid ' + label.toLowerCase() + '.'
  return 'Check ' + label.toLowerCase() + '.'
}

export function getApiErrorMessage(error, { fallback = generic, auth = false, includeReference = false, draftPreserved = false } = {}) {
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

  if (operation && status === 429 && data?.code === 'AI_QUOTA_EXHAUSTED') {
    const message = operation === 'draft' && draftPreserved
      ? 'AI formatting is temporarily unavailable due to high usage. Your draft is still available. You can continue editing or try formatting again later.'
      : 'AI is temporarily unavailable due to high usage. Please try again later.'
    return withReference(message + quotaRetryMessage(error), error, includeReference)
  }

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
