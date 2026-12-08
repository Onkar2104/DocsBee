import test from 'node:test'
import assert from 'node:assert/strict'
import { formatReservationRemaining, normalizeOrganizationDisplayName, reservationSecondsRemaining } from '../src/lib/organizationName.js'

test('normalizes compatibility forms and Unicode whitespace while preserving capitalization', () => {
  assert.deepEqual(normalizeOrganizationDisplayName('  Ｓharma\u00a0  Associates  '), {
    name: 'Sharma Associates', error: '',
  })
})

test('accepts multilingual names and rejects control or invisible format characters', () => {
  assert.equal(normalizeOrganizationDisplayName('शर्मा विधि सेवा').error, '')
  assert.match(normalizeOrganizationDisplayName('Legal\u200bOffice').error, /unsupported/)
  assert.equal(normalizeOrganizationDisplayName('Legal\nOffice').name, 'Legal Office')
})

test('enforces normalized display length', () => {
  assert.match(normalizeOrganizationDisplayName('AB').error, /3 to 150/)
  assert.match(normalizeOrganizationDisplayName('x'.repeat(151)).error, /3 to 150/)
})

test('formats a backend-provided expiration countdown and clamps at zero', () => {
  assert.equal(reservationSecondsRemaining('2026-12-08T10:00:05Z', Date.parse('2026-12-08T10:00:00Z')), 5)
  assert.equal(reservationSecondsRemaining('2026-12-08T10:00:00Z', Date.parse('2026-12-08T10:00:01Z')), 0)
  assert.equal(formatReservationRemaining(3661), '1h 1m 1s remaining')
  assert.equal(formatReservationRemaining(0), 'Reservation expired')
})
