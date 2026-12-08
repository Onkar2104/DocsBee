import { forwardRef } from 'react'
const CompactAmountInput=forwardRef(function CompactAmountInput({className='',onWheel,...props},ref){return <input {...props} ref={ref} type="number" inputMode="decimal" step={props.step ?? "0.01"} autoComplete="off" className={'compact-amount-input '+className} onWheel={event=>{if(event.currentTarget.matches(':focus'))event.currentTarget.blur();onWheel?.(event)}}/>})
export default CompactAmountInput
