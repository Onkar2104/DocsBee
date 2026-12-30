import { useEffect, useRef, useState } from 'react'
import { controlError } from '../../lib/formValidation'
import './validation.css'
import { Issues } from './useControl'

// Only use explicit payload aliases. Unmatched errors stay in the form alert.
const payloadKeys = {
  firstName: 'admin.first_name', lastName: 'admin.last_name',
  adminEmail: 'admin.email', adminContact: 'admin.contact',
  organizationName: 'name', 'organization-name': 'name',
  'invite-email': 'email', 'recovery-email': 'email',
  'invite-password': 'password', 'recovery-password': 'new_password',
  'as-new': 'new_password', 'recovery-code': 'otp', 'invite-otp': 'otp',
  date: 'payment_date', reference: 'transaction_reference',
}

export function ValidatedForm({ onSubmit, children, serverErrors, ...props }) {
  const [errors, setErrors] = useState({})
  const pending = useRef(false)
  const formRef = useRef(null)
  const applied = useRef(null)

  useEffect(() => {
    if (applied.current === serverErrors) return
    const form = formRef.current
    if (!form || !serverErrors) return
    const issues = {}
    let first
    for (const field of form.elements) {
      const key = field.dataset.control
      const name = field.dataset.field || field.id || field.name
      if (!key || !name) continue
      const path = Object.hasOwn(payloadKeys, name) ? payloadKeys[name] : name
      const message = serverErrors[path] || serverErrors[name]
      if (typeof message === 'string') {
        issues[key] = message
        first ??= field
      }
    }
    applied.current = serverErrors
    if (first) {
      // Defer until the submitting fieldset is enabled.
      queueMicrotask(() => {
        setErrors(issues)
        first.focus()
      })
    }
  }, [serverErrors])

  function validate(field) {
    if (!field?.dataset?.control) return
    const key = field.dataset.control
    const message = controlError(field)
    setErrors(previous => ({ ...previous, [key]: message }))
  }

  function correct(event) {
    const field = event.target
    if (errors[field.dataset.control]) validate(field)
    const confirm = field.form?.querySelector('[data-confirm]')
    if (confirm && confirm.dataset.confirm === field.id && errors[confirm.dataset.control]) validate(confirm)
  }

  async function submit(event) {
    event.preventDefault()
    if (pending.current) return
    const form = event.currentTarget
    const issues = {}
    let first
    for (const field of form.elements) {
      if (!field.dataset.control) continue
      const message = controlError(field)
      if (message) {
        issues[field.dataset.control] = message
        first ??= field
      }
    }
    setErrors(issues)
    if (first) {
      form.querySelectorAll('[data-control]').forEach(field => {
        if (issues[field.dataset.control]) field.closest('details')?.setAttribute('open', '')
      })
      first.focus()
      first.scrollIntoView?.({block: 'nearest'})
      return
    }
    if (!form.reportValidity()) return
    pending.current = true
    try {
      await onSubmit(event)
    } finally {
      pending.current = false
    }
  }

  return <Issues.Provider value={errors}>
    <form ref={formRef} {...props} noValidate onBlur={event => validate(event.target)} onChange={correct} onSubmit={submit}>
      {children}
    </form>
  </Issues.Provider>
}
