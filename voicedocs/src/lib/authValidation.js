import { getApiErrorMessage } from './errorMessages'

export function normalizeRegistrationContact(value){
  if(typeof value!=='string'||value.length>40||!/^[+0-9 ()-]+$/.test(value.trim()))return null
  let number=value.trim().replace(/[ ()-]/g,'')
  if(/^[1-9][0-9]{9}$/.test(number))number='+91'+number
  if(!/^\+[1-9][0-9]{7,14}$/.test(number))return null
  if(number.startsWith('+91')&&!/^\+91[1-9][0-9]{9}$/.test(number))return null
  return number
}

export function authErrorMessage(error) {
  return getApiErrorMessage(error, { auth: true })
}
