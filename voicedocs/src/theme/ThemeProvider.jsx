import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { ThemeContext } from './themeContext'
import { THEME_KEY, PAPER_KEY, normalizeTheme, normalizePaper, resolveTheme, resolvePaper, readPreference, writePreference, applyTheme } from './themePreferences'

export default function ThemeProvider({children}){
  const [preference,setPreference]=useState(()=>normalizeTheme(readPreference(THEME_KEY,'light')))
  const [paper,setPaper]=useState(()=>normalizePaper(readPreference(PAPER_KEY,'light')))
  const [systemDark,setSystemDark]=useState(()=>window.matchMedia('(prefers-color-scheme: dark)').matches)
  const theme=resolveTheme(preference,systemDark)
  const paperTheme=resolvePaper(paper,theme)
  useLayoutEffect(()=>{applyTheme(preference,paper,systemDark)},[preference,paper,systemDark])
  useEffect(()=>{
    const media=window.matchMedia('(prefers-color-scheme: dark)')
    const onChange=event=>setSystemDark(event.matches)
    media.addEventListener('change',onChange)
    const onStorage=event=>{
      if(event.key===THEME_KEY||event.key===null)setPreference(normalizeTheme(readPreference(THEME_KEY,'light')))
      if(event.key===PAPER_KEY||event.key===null)setPaper(normalizePaper(readPreference(PAPER_KEY,'light')))
    }
    window.addEventListener('storage',onStorage)
    return()=>{media.removeEventListener('change',onChange);window.removeEventListener('storage',onStorage)}
  },[])
  const setTheme=useCallback(value=>{const next=normalizeTheme(value);setPreference(next);writePreference(THEME_KEY,next)},[])
  const setPaperTheme=useCallback(value=>{const next=normalizePaper(value);setPaper(next);writePreference(PAPER_KEY,next)},[])
  const value=useMemo(()=>({theme,preference,paper,paperTheme,setTheme,setPaperTheme}),[theme,preference,paper,paperTheme,setTheme,setPaperTheme])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
