import process from 'node:process'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({mode})=>{
  const env=loadEnv(mode,process.cwd(),'VITE_')
  const identity=new URL(env.VITE_LOGSBEE_API_BASE_URL||'http://127.0.0.1:8000/api')
  return {plugins:[react(),tailwindcss()],server:{proxy:{
    '/identity-api':{target:identity.origin,changeOrigin:true,rewrite:path=>path.replace(/^\/identity-api/,identity.pathname.replace(/\/$/,''))}
  }}}
})
