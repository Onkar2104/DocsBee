import test from 'node:test'
import assert from 'node:assert/strict'
import { getApiErrorMessage } from '../src/lib/errorMessages.js'

const http = (status, data, method = 'get') => ({
  isAxiosError: true, message: 'Request failed with status code ' + status,
  config: { method }, response: { status, data },
})

test('gateway and server failures never display technical bodies', () => {
  for (const status of [500, 502, 503]) {
    const error = http(status, { detail: 'Traceback: database credentials' }, 'post')
    assert.match(getApiErrorMessage(error), /temporarily unavailable/)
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
