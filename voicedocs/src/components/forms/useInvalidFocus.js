import { useEffect, useRef } from 'react'
import { focusField } from '../../lib/formValidation'

// Fieldsets are disabled while awaiting the server. Focus after React enables them.
export function useInvalidFocus(formRef, errors, busy) {
  const submitted = useRef(false)
  useEffect(() => {
    const form = formRef.current
    function remember() { submitted.current = true }
    form?.addEventListener('submit', remember)
    return () => form?.removeEventListener('submit', remember)
  }, [formRef])

  useEffect(() => {
    if (busy || !submitted.current) return
    submitted.current = false
    const field = formRef.current?.querySelector('[aria-invalid="true"]')
    if (field) focusField(formRef.current, field.dataset.validationField || field.name)
  }, [formRef, errors, busy])
}
