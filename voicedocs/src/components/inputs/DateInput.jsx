import { useRef, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { formatIsoDate, parseDisplayDate } from '../../features/payments/dateUtils'

export default function LocalDateInput({name,value,defaultValue='',onChange,required=false,max,disabled=false,ariaInvalid=false,errorKey,describedBy}){
 const initial=value??defaultValue
 const [text,setText]=useState(()=>formatIsoDate(initial))
 const [iso,setIso]=useState(initial||'')
 const [lastValue,setLastValue]=useState(value)
 if(value!==lastValue){setLastValue(value);if(value!==iso){setIso(value||'');setText(formatIsoDate(value||''))}}
 const calendar=useRef(null)
 function edit(next){const digits=next.replace(/\D/g,'').slice(0,8);const display=[digits.slice(0,2),digits.slice(2,4),digits.slice(4)].filter(Boolean).join('-');setText(display);const parsed=parseDisplayDate(display);setIso(parsed);onChange?.(parsed)}
 function openCalendar(){try{calendar.current?.showPicker()}catch{/* browser picker unavailable */calendar.current?.click()}}
 function choose(next){setIso(next);setText(formatIsoDate(next));onChange?.(next)}
 return <span className="local-date-input"><input data-validation-field={errorKey||name} type="text" inputMode="numeric" placeholder="DD-MM-YYYY" autoComplete="off" value={text} pattern="[0-9]{2}-[0-9]{2}-[0-9]{4}" ref={node=>{if(node)node.setCustomValidity(text&&(!parseDisplayDate(text)||(max&&parseDisplayDate(text)>max))?'Enter a valid date in DD-MM-YYYY format.':'')}} required={required} disabled={disabled} aria-invalid={ariaInvalid} aria-describedby={ariaInvalid?describedBy||(errorKey?'validation-'+errorKey:name+'-date-error'):undefined} onChange={event=>edit(event.target.value)}/><button type="button" className="local-date-calendar" aria-label={'Choose '+name+' from calendar'} disabled={disabled} onClick={openCalendar}><CalendarDays size={16}/></button><input ref={calendar} className="local-date-native" type="date" tabIndex={-1} aria-hidden="true" disabled={disabled} value={iso} max={max} onChange={event=>choose(event.target.value)}/><input type="hidden" name={name} disabled={disabled} value={iso}/></span>
}
