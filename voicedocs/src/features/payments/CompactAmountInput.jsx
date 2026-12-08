import { forwardRef } from 'react'
const CompactAmountInput=forwardRef(function CompactAmountInput({className='',onWheel,...props},ref){return <input {...props} ref={ref} type="text" inputMode="decimal" autoComplete="off" className={'compact-amount-input '+className} onWheel={event=>{event.currentTarget.blur();onWheel?.(event)}}/>})
export default CompactAmountInput
