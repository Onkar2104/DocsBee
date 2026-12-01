import { useEffect, useRef, useState } from 'react'
import { Ellipsis } from 'lucide-react'

export default function ProfileActions({label='Record actions',children}) {
  const [open,setOpen]=useState(false)
  const root=useRef(null), trigger=useRef(null)
  useEffect(()=>{
    if(!open)return
    const outside=e=>{if(!root.current?.contains(e.target))setOpen(false)}
    const escape=e=>{if(e.key==='Escape'){setOpen(false);trigger.current?.focus()}}
    document.addEventListener('pointerdown',outside)
    document.addEventListener('keydown',escape)
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)}
  },[open])
  return <div className="vp-actions-menu" ref={root}>
    <button type="button" className="vp-more" aria-label={label} title={label} aria-expanded={open} ref={trigger} onClick={()=>setOpen(v=>!v)}><Ellipsis size={18}/></button>
    {open&&<div className="vp-menu-popup" onClick={e=>{if(e.target.closest('a,button:not(:disabled)')){setOpen(false);trigger.current?.focus()}}}>{children}</div>}
  </div>
}
