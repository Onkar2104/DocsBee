export const THEME_KEY='docsbee_theme'
export const PAPER_KEY='docsbee_document_paper'
export const normalizeTheme=value=>['light','dark','system'].includes(value)?value:'light'
export const normalizePaper=value=>value==='dark'?'dark':'light'
export const resolveTheme=(preference,systemDark)=>normalizeTheme(preference)==='system'?(systemDark?'dark':'light'):normalizeTheme(preference)
export const resolvePaper=(paper,theme)=>theme==='dark'&&normalizePaper(paper)==='dark'?'dark':'light'

export function readPreference(key,fallback){
  try{return window.localStorage.getItem(key)??fallback}catch{return fallback}
}
export function writePreference(key,value){
  try{window.localStorage.setItem(key,value)}catch{/* Browser storage may be unavailable. */}
}
export function applyTheme(preference,paper,systemDark){
  const theme=resolveTheme(preference,systemDark)
  document.documentElement.dataset.theme=theme
  document.documentElement.dataset.paper=resolvePaper(paper,theme)
  document.documentElement.style.colorScheme=theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme==='dark'?'#0f172a':'#f5f7fb')
}
