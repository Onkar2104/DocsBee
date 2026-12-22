import test from 'node:test'
import assert from 'node:assert/strict'
import { getApiErrorMessage, getApiErrorReference } from '../src/lib/errorMessages.js'

const http = (status, data, method = 'get') => ({
  isAxiosError: true, message: 'Request failed with status code ' + status,
  config: { method }, response: { status, data },
})

test('gateway and server failures never display technical bodies', () => {
  for (const status of [500, 502, 503]) {
    const error = http(status, { detail: 'Traceback: database credentials' }, 'post')
    assert.match(getApiErrorMessage(error), /Something went wrong/)
    assert.match(getApiErrorMessage(error), /whether your changes were saved/)
    assert.doesNotMatch(getApiErrorMessage(error), /Traceback|502|credentials/)
  }
  assert.match(getApiErrorMessage(http(502, '<html>Bad Gateway</html>', 'post'), { auth: true }), /account service is temporarily unavailable/)
})
test('timeouts and connectivity failures remain actionable', () => {
  assert.match(getApiErrorMessage({ code: 'ECONNABORTED' }), /too long/)
  assert.match(getApiErrorMessage(http(504)), /too long/)
  assert.match(getApiErrorMessage({ isAxiosError: true, code: 'ERR_NETWORK' }), /Check your connection/)
  assert.match(getApiErrorMessage({ code: 'ERR_CANCELED' }), /cancelled/)
})
test('auth, access and conflict errors preserve useful feedback', () => {
  assert.match(getApiErrorMessage(http(401)), /sign in again/)
  assert.match(getApiErrorMessage(http(401), { auth: true }), /incorrect/)
  assert.equal(getApiErrorMessage(http(403, { detail: 'Verify your email before signing in.' }), { auth: true }), 'Verify your email before signing in.')
  assert.match(getApiErrorMessage(http(403, { detail: 'Forbidden' })), /permission/)
  assert.match(getApiErrorMessage(http(404)), /not found/)
  assert.equal(getApiErrorMessage(http(409, { detail: 'Organization name already exists.' })), 'Organization name already exists.')
  assert.equal(getApiErrorMessage(http(429, { detail: 'Please wait 60 seconds before requesting another code.' })), 'Please wait 60 seconds before requesting another code.')
})
test('validation uses readable field names and never includes raw input', () => {
  const error = http(422, { detail: [
    { loc: ['body', 'admin', 'contact'], type: 'value_error', msg: 'secret input', input: 'secret input' },
    { loc: ['body', 'password'], type: 'value_error', msg: 'secret password', input: 'secret password' },
    { loc: ['body', 'case_title'], type: 'missing' },
    { loc: ['body', 'otp'], type: 'string_too_short' },
    { loc: ['body', 'case_title'], type: 'missing' },
  ] })
  const message = getApiErrorMessage(error)
  assert.match(message, /administrator contact number/)
  assert.match(message, /password requirements/)
  assert.match(message, /Case title is required/)
  assert.match(message, /six-digit verification code/)
  assert.doesNotMatch(message, /secret/)
  assert.equal(message.match(/Case title is required/g).length, 1)
})
test('malformed payloads and unknown runtime errors do not leak technical details', () => {
  assert.match(getApiErrorMessage(http(400, { detail: '<html>broken</html>' })), /check the entered details/)
  assert.match(getApiErrorMessage(http(400, { detail: 'SQLAlchemy exception' })), /check the entered details/)
  assert.equal(getApiErrorMessage(new TypeError('Cannot read properties of undefined'), { fallback: 'Could not load the document.' }), 'Could not load the document.')
  assert.match(getApiErrorMessage(null), /Something went wrong/)
  assert.equal(getApiErrorMessage(new Error('No published version is available.')), 'No published version is available.')
})
test('file and unknown client errors use readable defaults', () => {
  assert.match(getApiErrorMessage(http(413)), /too large/)
  assert.match(getApiErrorMessage(http(415)), /not supported/)
  assert.match(getApiErrorMessage(http(418)), /Something went wrong/)
})


test('standardized business codes are actionable and legacy clients still work', () => {
  assert.equal(getApiErrorMessage(http(401, {success: false, code: 'INVALID_CREDENTIALS', detail: 'Invalid email or password'}), {auth: true}), 'Incorrect email address or password.')
  assert.match(getApiErrorMessage(http(401, {success: false, code: 'INVALID_CREDENTIALS'})), /sign in again/)
  assert.match(getApiErrorMessage(http(409, {success: false, code: 'PAYMENT_ALREADY_RECORDED'})), /already been recorded/)
  assert.match(getApiErrorMessage(http(409, {success: false, code: 'DRIVE_NOT_CONNECTED'})), /Google Drive/)
  assert.match(getApiErrorMessage(http(409, {success: false, code: 'GOOGLE_DRIVE_REAUTH_REQUIRED'})), /reconnect Google Drive/)
  assert.equal(getApiErrorMessage(http(422, {success: false, code: 'INVALID_PAYMENT_AMOUNT', detail: 'Allocation exceeds remaining fee.'})), 'Allocation exceeds remaining fee.')
  assert.match(getApiErrorMessage(http(400, {success: false, code: 'constructor'})), /check the entered details/)
})

test('new error arrays and legacy detail arrays both render field messages', () => {
  const issue = {loc: ['body', 'amount'], type: 'missing', msg: 'secret input'}
  assert.equal(getApiErrorMessage(http(422, {success: false, errors: [issue], detail: 'Invalid input'})), 'Amount is required.')
  assert.equal(getApiErrorMessage(http(422, {detail: [issue]})), 'Amount is required.')
})

test('request references are accepted only as UUIDs and displayed on request', () => {
  const id = '12345678-1234-4234-8234-123456789abc'
  const e = http(502, {request_id: id, message: 'Traceback: secret'}, 'post')
  assert.equal(getApiErrorReference(e), id)
  assert.doesNotMatch(getApiErrorMessage(e), new RegExp(id))
  assert.match(getApiErrorMessage(e, {includeReference:true}), new RegExp(id))
  assert.match(getApiErrorMessage(e), /whether your changes were saved/)
  assert.doesNotMatch(getApiErrorMessage(e), /Traceback|secret/)
  assert.equal(getApiErrorReference(http(500, {request_id: '<script>secret</script>'})), '')
  const fromHeader = http(503, '<html>Bad Gateway</html>')
  fromHeader.response.headers = {'x-request-id': id}
  assert.equal(getApiErrorReference(fromHeader), id)
  assert.match(getApiErrorMessage(fromHeader, {includeReference:true}), new RegExp(id))
  assert.equal(getApiErrorReference(null), '')
})

test('AI errors describe the operation without misleading save warnings', () => {
  for (const [url, expected] of [
    ['/templates/abc/format', /format your template/],
    ['/documents/abc/format', /format your document/],
    ['/clients/abc/cases/template-prepare?method=ai', /identify template fields/],
    ['/cases/abc/supporting-documents/prepare', /identify template fields/],
  ]) {
    for (const status of [503, 504, 429]) {
      const error = http(status, {detail:'Traceback: secret'}, 'post')
      error.config.url = url
      const message = getApiErrorMessage(error)
      assert.match(message, expected)
      assert.doesNotMatch(message, /whether your changes were saved|Traceback|secret/)
    }
  }
})
test('actual save requests retain uncertain write guidance', () => {
  const error = http(503, {}, 'put')
  error.config.url = '/templates/abc/workspace'
  assert.match(getApiErrorMessage(error), /whether your changes were saved/)
})
