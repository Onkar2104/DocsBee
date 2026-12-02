import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../theme/themeContext'

export default function ThemeToggle({className='' }){
  const {theme,setTheme}=useTheme()
  const label=theme==='dark'?'Switch to light mode':'Switch to dark mode'
  return <button type="button" className={'db-theme-toggle '+className} aria-label={label} title={label} onClick={()=>setTheme(theme==='dark'?'light':'dark')}>{theme==='dark'?<Sun size={18}/>:<Moon size={18}/>}</button>
}
