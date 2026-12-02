import { CheckCircle, Monitor, Moon, Sun, Palette } from 'lucide-react'
import { useTheme } from '../theme/themeContext'
const options=[{value:'light',label:'Light',description:'Light workspace',Icon:Sun},{value:'dark',label:'Dark',description:'Dark workspace',Icon:Moon},{value:'system',label:'System',description:'Follow your device',Icon:Monitor}]
export default function AppearanceSettings(){
  const {preference,setTheme,paper,setPaperTheme,theme}=useTheme()
  return <section className="db-appearance" aria-label="Appearance">
    <div className="db-appearance-heading"><Palette size={20}/><div><h3>Appearance</h3><p>Choose how DocsBee looks on this device.</p></div></div>
    <fieldset><legend>Website theme</legend><div className="db-theme-options">{options.map(({value,label,description,Icon})=><label key={value} className={'db-theme-option '+(preference===value?'selected':'')}><input type="radio" name="docsbee-theme" value={value} checked={preference===value} onChange={()=>setTheme(value)}/><div className={'db-theme-sample '+value}><Icon size={18}/><i/><i/></div><span><strong>{label}</strong><small>{description}</small></span>{preference===value&&<CheckCircle className="db-theme-check" size={16}/>}</label>)}</div></fieldset>
    <fieldset><legend>Document paper in dark mode</legend><div className="db-paper-options"><label><input type="radio" name="docsbee-paper" checked={paper==='light'} onChange={()=>setPaperTheme('light')}/> White paper</label><label><input type="radio" name="docsbee-paper" checked={paper==='dark'} onChange={()=>setPaperTheme('dark')}/> Dark paper</label></div><p>Only changes the editor viewing surface. PDF and Word exports stay unchanged.</p></fieldset>
    <small role="status">Currently using {theme} mode · Saved on this device</small>
  </section>
}
