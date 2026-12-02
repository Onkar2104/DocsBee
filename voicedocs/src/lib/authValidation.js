import { getApiErrorMessage } from './api'

export function normalizeRegistrationContact(value){
  if(typeof value!=='string'||value.length>40||!/^[+0-9 ()-]+$/.test(value.trim()))return null
  let number=value.trim().replace(/[ ()-]/g,'')
  if(/^[1-9][0-9]{9}$/.test(number))number='+91'+number
  if(!/^\+[1-9][0-9]{7,14}$/.test(number))return null
  if(number.startsWith('+91')&&!/^\+91[1-9][0-9]{9}$/.test(number))return null
  return number
}

export function authErrorMessage(error){
  const detail=error.response?.data?.detail
  // Never render raw validation input, which can contain passwords or OTPs.
  if(Array.isArray(detail)){
    return detail.map(item=>{
      const path=Array.isArray(item.loc)?item.loc.filter(part=>part!=='body').join('.'):''
      if(path==='contact')return 'Enter a valid organization contact number.'
      if(path==='admin.contact')return 'Enter a valid administrator contact number.'
      if(path.includes('password'))return 'Check your password requirements.'
      if(path.includes('otp'))return 'Enter a valid six-digit verification code.'
      return path? 'Check '+path.replaceAll('.',' ').replaceAll('_',' ')+'.':'Check the submitted details.'
    }).join(' ')||'Check the submitted details.'
  }
  return getApiErrorMessage(error)
}
