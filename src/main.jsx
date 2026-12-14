import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App.jsx'
import { initStore } from './lib/store.js'
import { loadLive } from './lib/backend.js'

registerSW({ immediate: true })

const root = createRoot(document.getElementById('root'))
root.render(<div className="p-8 text-center text-stone-500">Loading directory…</div>)

initStore(loadLive || undefined)
  .catch((e) => { console.error(e); return initStore() })
  .then(() => root.render(
    <StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </StrictMode>,
  ))
