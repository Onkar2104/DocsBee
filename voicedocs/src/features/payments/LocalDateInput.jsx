import { useRef, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { formatIsoDate, parseDisplayDate } from './dateUtils'

export default function LocalDateInput({name,value,defaultValue='',onChange,required=false,max,disabled=false,ariaInvalid=false}){
 const initial=value??defaultValue
 const [text,setText]=useState(()=>formatIsoDate(initial))
 const [iso,setIso]=useState(initial||'')
 const calendar=useRef(null)
 function edit(next){setText(next);const parsed=parseDisplayDate(next);setIso(parsed);onChange?.(parsed)}
 function openCalendar(){try{calendar.current?.showPicker()}catch{/* browser picker unavailable */calendar.current?.click()}}
 function choose(next){setIso(next);setText(formatIsoDate(next));onChange?.(next)}
 return <span className="local-date-input"><input type="text" inputMode="numeric" placeholder="DD-MM-YYYY" autoComplete="off" value={text} required={required} disabled={disabled} aria-invalid={ariaInvalid} aria-describedby={ariaInvalid?name+'-date-error':undefined} onChange={event=>edit(event.target.value)}/><button type="button" className="local-date-calendar" aria-label={'Choose '+name+' from calendar'} disabled={disabled} onClick={openCalendar}><CalendarDays size={16}/></button><input ref={calendar} className="local-date-native" type="date" tabIndex={-1} aria-hidden="true" value={iso} max={max} onChange={event=>choose(event.target.value)}/><input type="hidden" name={name} value={iso}/></span>
}
