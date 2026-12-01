import { useEffect, useRef, useId } from 'react'
import { AlertTriangle, X } from 'lucide-react'

export default function StorageConfirm({title,message,confirmLabel='Confirm',danger=false,onCancel,onConfirm}){
  const ref=useRef(null),cancelRef=useRef(null),id=useId()
  useEffect(()=>{
    const dialog=ref.current
    dialog.showModal()
    cancelRef.current?.focus()
    return()=>{if(dialog.open)dialog.close()}
  },[])
  return <dialog ref={ref} className="fs-confirm" aria-labelledby={id+'-title'} aria-describedby={id+'-description'} onCancel={e=>{e.preventDefault();onCancel()}}>
    <header><span className={danger?'fs-confirm-icon danger':'fs-confirm-icon'}><AlertTriangle size={22}/></span><h2 id={id+'-title'}>{title}</h2><button className="fs-icon" type="button" aria-label="Close" onClick={onCancel}><X size={18}/></button></header>
    <p id={id+'-description'}>{message}</p>
    <footer><button className="fs-secondary" type="button" ref={cancelRef} onClick={onCancel}>Cancel</button><button className={danger?'fs-danger-solid':'fs-primary'} type="button" onClick={onConfirm}>{confirmLabel}</button></footer>
  </dialog>
}
