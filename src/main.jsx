import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App.jsx'
import { initStore } from './lib/store.js'
import { loadLive, isLive } from './lib/backend.js'

registerSW({ immediate: true })

const root = createRoot(document.getElementById('root'))
root.render(<div className="p-8 text-center text-stone-500">Loading directory…</div>)

const renderApp = () => root.render(
    <StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </StrictMode>,
  )

initStore(loadLive || undefined)
  .then(renderApp)
  .catch((e) => {
    console.error(e)
    if (!isLive) return initStore().then(renderApp)
    root.render(
      <div className="p-8 text-center text-stone-600">
        <p className="text-lg font-semibold">Could not load the directory.</p>
        <p className="mt-2 text-sm">{e.message}</p>
        <button className="mt-4 rounded-xl bg-teal-700 px-4 py-3 font-semibold text-white" onClick={() => location.reload()}>Try again</button>
      </div>,
    )
  })
