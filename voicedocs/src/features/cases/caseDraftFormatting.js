import { getApiErrorMessage } from '../../lib/errorMessages.js'

export async function runCaseDraftFormatting({
  pending, source, getCurrentSource, request, hasText, setFormatting, applyFormatted, setError,
}) {
  if (pending.current) return
  pending.current = true
  try {
    setFormatting(true)
    setError('')
    const result = await request()
    if (!result?.content_html || !hasText(result.content_html)) throw new Error('Empty formatting result')
    applyFormatted(result.content_html)
  } catch (error) {
    setError(getApiErrorMessage(error, {
      fallback: 'Could not format your draft. Please try again.',
      includeReference: true,
      draftPreserved: getCurrentSource() === source && hasText(source),
    }))
  } finally {
    pending.current = false
    setFormatting(false)
  }
}
