import { useEffect, useId } from 'react'

export default function WorkspaceActivity({ title, detail, progress }) {
  const activityId = useId()
  const hasProgress = Number.isFinite(progress)

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('voicedocs:activity-updated', {
      detail: { id: activityId, title, message: detail || '', progress: hasProgress ? progress : null },
    }))
  }, [activityId, title, detail, progress, hasProgress])

  useEffect(() => () => {
    window.dispatchEvent(new CustomEvent('voicedocs:activity-finished', {
      detail: { id: activityId },
    }))
  }, [activityId])

  return null
}
