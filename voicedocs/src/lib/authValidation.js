import { getApiErrorMessage } from './errorMessages.js'

export { normalizeRegistrationContact } from './formValidation.js'

export function authErrorMessage(error) {
  return getApiErrorMessage(error, { auth: true })
}
