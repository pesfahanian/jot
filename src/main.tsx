import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { registerOffline } from '@/lib/offline'

const root = createRoot(document.getElementById('root')!)

if (import.meta.env.DEV) void import('@/lib/dev')
registerOffline()

// Dev-only specimens (/?specimen=keycap for T4.2, /?specimen=keys). The dynamic
// import sits behind import.meta.env.DEV, so production builds drop it.
const specimen = import.meta.env.DEV ? new URLSearchParams(location.search).get('specimen') : null
if (specimen === 'keycap') {
  void import('./dev/KeycapSpecimen').then(({ KeycapSpecimen }) => root.render(<KeycapSpecimen />))
} else if (specimen === 'keys') {
  // Which shortcuts a browser delivers to the page (round 8).
  void import('./dev/KeysSpecimen').then(({ KeysSpecimen }) => root.render(<KeysSpecimen />))
} else {
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
