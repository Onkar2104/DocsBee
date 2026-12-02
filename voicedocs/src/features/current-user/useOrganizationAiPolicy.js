import { useEffect, useState } from 'react'
import { fetchOrganizationAiPolicy } from './aiPolicyApi'

export function useOrganizationAiPolicy(accountKey) {
  const [snapshot, setSnapshot] = useState(null)

  useEffect(() => {
    let active = true
    let generation = 0
    function refresh() {
      const request = ++generation
      setSnapshot({ key: accountKey, status: 'loading', allowed: false })
      fetchOrganizationAiPolicy()
        .then(policy => {
          if (active && request === generation) setSnapshot({
            key: accountKey, status: 'ready', allowed: policy?.external_ai_enabled === true,
          })
        })
        .catch(() => {
          if (active && request === generation) setSnapshot({ key: accountKey, status: 'error', allowed: false })
        })
    }
    if (!accountKey) return
    refresh()
    window.addEventListener('voicedocs:ai-policy-updated', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      active = false
      window.removeEventListener('voicedocs:ai-policy-updated', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [accountKey])

  const current = snapshot?.key === accountKey ? snapshot : null
  const allowed = current?.status === 'ready' && current.allowed
  const message = current?.status === 'ready'
    ? (allowed ? '' : 'External AI processing is disabled by your organization administrator.')
    : current?.status === 'error'
      ? 'Organization AI policy is unavailable. Refresh or reopen this page to retry.'
      : 'Checking organization AI policy…'
  return { allowed, message }
}
