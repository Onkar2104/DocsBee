import { test } from 'node:test'
import assert from 'node:assert/strict'
import { availableTrashPage, templateTrashState, trashActionNotice } from '../src/features/templates/templateTrashState.js'

test('accepted Drive deletion shows a queued notice', () => {
  assert.deepEqual(trashActionNotice('Template', true, 202), {
    text: 'Permanent deletion queued for “Template”.', queued: true,
  })
  assert.deepEqual(trashActionNotice('Template', true, 204), {
    text: '“Template” was permanently deleted.', queued: false,
  })
})

test('pending cleanup allows cancellation through Restore and prevents another deletion', () => {
  const state = templateTrashState({ cleanup: { status: 'pending' }, can_restore: true })
  assert.equal(state.canRestore, true)
  assert.equal(state.action, null)
  assert.match(state.cleanupMessage, /queued/)
})

test('started and failed cleanup respect restore eligibility and expose retry', () => {
  const started = templateTrashState({ cleanup: { status: 'processing' }, can_restore: false })
  assert.equal(started.canRestore, false)
  assert.equal(started.action, null)

  const failed = templateTrashState({
    cleanup: { status: 'failed', error_code: 'drive_disconnected', can_retry: true },
    can_restore: false,
  })
  assert.match(failed.cleanupMessage, /Reconnect the storage owner/)
  assert.equal(failed.action, 'retry')
  assert.equal(failed.canRestore, false)
})

test('protected items show a specific blocker and allow eligible restores', () => {
  const state = templateTrashState({ deletion_blockers: ['document_reference'], can_restore: true })
  assert.deepEqual(state.blockers, ['An existing document uses this template version.'])
  assert.equal(state.canRestore, true)
  assert.equal(state.action, null)
  assert.equal(templateTrashState({ can_restore: false }).canRestore, false)
})

test('deleting the last item on a page moves back to the last available page', () => {
  assert.equal(availableTrashPage(2, 1), 1)
  assert.equal(availableTrashPage(3, 3), 3)
  assert.equal(availableTrashPage(1, 0), 1)
})
