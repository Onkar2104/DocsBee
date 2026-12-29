import { createContext, useContext, useId } from 'react'

export const Issues = createContext({})

export function useControl(serverMessage) {
  const key = useId()
  const errors = useContext(Issues)
  const message = errors[key] || serverMessage
  return {
    attributes: {
      'data-control': key,
      'aria-invalid': Boolean(message),
      'aria-describedby': message ? key : undefined,
    },
    feedback: message && <small id={key} className="validation-field-error" role="alert">{message}</small>,
  }
}
