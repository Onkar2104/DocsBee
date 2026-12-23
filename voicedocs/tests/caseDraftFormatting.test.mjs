import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runCaseDraftFormatting } from '../src/features/cases/caseDraftFormatting.js'

const original = '<p>Original case notes.</p>'
const existingFormatted = '<p>Earlier formatted notes.</p>'
const quotaMessage = 'AI formatting is temporarily unavailable due to high usage. Your draft is still available. You can continue editing or try formatting again later.'
const reference = '12345678-1234-4234-8234-123456789abc'

function setup(request) {
  const state = { original, formatted: existingFormatted, error: '', loading: false, calls: 0 }
  const pending = { current: false }
  const run = () => runCaseDraftFormatting({
    pending,
    source: original,
    getCurrentSource: () => state.original,
    request: () => { state.calls++; return request() },
    hasText: html => Boolean(html.replace(/<[^>]+>/g, '').trim()),
    setFormatting: value => { state.loading = value },
    applyFormatted: value => { state.formatted = value },
    setError: value => { state.error = value },
  })
  return { state, pending, run }
}

const quota = {
  config: { url: '/clients/123/cases/draft-format', method: 'post' },
  response: {
    status: 429,
    headers: { 'retry-after': '42' },
    data: { code: 'AI_QUOTA_EXHAUSTED', message: 'Raw Gemini provider error', request_id: reference },
  },
}

test('quota exhaustion preserves both drafts, reports the reference and allows another formatting attempt', async () => {
  let fail
  const { state, pending, run } = setup(() => new Promise((_resolve, reject) => { fail = reject }))
  const first = run()
  assert.equal(state.loading, true)
  assert.equal(pending.current, true)
  await run()
  assert.equal(state.calls, 1)
  fail(quota)
  await first
  assert.equal(state.original, original)
  assert.equal(state.formatted, existingFormatted)
  assert.equal(state.loading, false)
  assert.equal(pending.current, false)
  assert.equal(state.error, quotaMessage + ` Wait at least 42 seconds before retrying. Reference ID: ${reference}.`)

  const retry = run()
  assert.equal(state.calls, 2)
  fail(quota)
  await retry
})

test('an unverified draft and untrusted retry timing do not appear in the quota error', async () => {
  let fail
  const { state, run } = setup(() => new Promise((_resolve, reject) => { fail = reject }))
  const job = run()
  state.original = ''
  fail({ ...quota, response: { ...quota.response, headers: { 'retry-after': 'raw provider detail' } } })
  await job
  assert.doesNotMatch(state.error, /draft is still available|Wait at least|provider detail/)
  assert.match(state.error, /Reference ID/)
  assert.equal(state.loading, false)
})

test('success updates only the formatted draft, and empty output keeps the last formatted draft', async () => {
  const fresh = '<p>Formatted case notes.</p>'
  let content = fresh
  const { state, pending, run } = setup(async () => ({ content_html: content }))
  await run()
  assert.equal(state.original, original)
  assert.equal(state.formatted, fresh)
  assert.equal(state.loading, false)
  content = '<p></p>'
  await run()
  assert.equal(state.formatted, fresh)
  assert.match(state.error, /Could not format your draft/)
  assert.equal(state.loading, false)
  assert.equal(pending.current, false)
})
