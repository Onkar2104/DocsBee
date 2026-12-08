const allowedFormatCharacters = new Set(['\u200c', '\u200d'])

export function normalizeOrganizationDisplayName(value) {
  if (typeof value !== 'string') return { name: '', error: 'Enter an organization name.' }
  const name = value.normalize('NFKC').trim().split(/\s+/u).filter(Boolean).join(' ')
  const length = [...name].length
  if (length < 3 || length > 150) return { name, error: 'Organization name must contain 3 to 150 characters.' }
  for (const character of name) {
    const category = /[\p{Cc}\p{Cs}\p{Cn}]/u.test(character)
      || (/\p{Cf}/u.test(character) && !allowedFormatCharacters.has(character))
    if (category) return { name, error: 'Organization name contains an unsupported character.' }
  }
  return { name, error: '' }
}

export function reservationSecondsRemaining(expiresAt, now = Date.now()) {
  const deadline = typeof expiresAt === 'number' ? expiresAt : Date.parse(expiresAt)
  if (!Number.isFinite(deadline)) return null
  return Math.max(0, Math.ceil((deadline - now) / 1000))
}

export function formatReservationRemaining(seconds) {
  if (seconds === null) return 'Reservation time unavailable'
  if (seconds <= 0) return 'Reservation expired'
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainingSeconds = seconds % 60
  return `${hours}h ${minutes}m ${remainingSeconds}s remaining`
}
