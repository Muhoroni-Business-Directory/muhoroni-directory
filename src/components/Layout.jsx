import { NavLink, Link, Outlet, useLocation } from 'react-router-dom'
import { Home, Search, Heart, User, Briefcase, ClipboardList, LayoutDashboard, UserPlus, LogIn, WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSession } from '../lib/session.js'
import { isLive } from '../lib/backend.js'

const NAVS = {
  visitor: [['/', 'Home', Home], ['/join', 'Join', UserPlus], ['/login', 'Sign in', LogIn]],
  resident: [['/', 'Home', Home], ['/directory', 'Search', Search], ['/favorites', 'Saved', Heart], ['/me', 'Me', User]],
  business: [['/', 'Home', Home], ['/directory', 'Search', Search], ['/business', 'My Business', Briefcase], ['/me', 'Me', User]],
  agent: [['/agent', 'Field', ClipboardList], ['/directory', 'Search', Search], ['/me', 'Me', User]],
  admin: [['/admin', 'Admin', LayoutDashboard], ['/directory', 'Search', Search], ['/me', 'Me', User]],
}

export function useOnline() {
  const [on, setOn] = useState(navigator.onLine)
  useEffect(() => {
    const a = () => setOn(true), b = () => setOn(false)
    window.addEventListener('online', a); window.addEventListener('offline', b)
    return () => { window.removeEventListener('online', a); window.removeEventListener('offline', b) }
  }, [])
  return on
}

export default function Layout() {
  const session = useSession()
  const online = useOnline()
  const { pathname } = useLocation()
  const nav = NAVS[session?.role || 'visitor']
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])

  return (
    <div className="mx-auto min-h-screen max-w-2xl bg-stone-50">
      <header className="sticky top-0 z-20 flex items-center gap-2 bg-teal-700 px-4 py-3 text-white shadow">
        <Link to="/" className="flex items-center gap-2">
          <img src="/icons/icon-192.png" alt="" className="h-8 w-8 rounded-lg" />
          <span className="font-bold leading-tight">Muhoroni<br /><span className="text-xs font-normal opacity-80">Business & Services Directory</span></span>
        </Link>
        <div className="ml-auto flex items-center gap-2">
          {!online && <span className="badge bg-amber-400 text-stone-900"><WifiOff size={12} /> Offline</span>}
          {!isLive && <Link to="/demo" className="badge bg-white/20 text-white">DEMO</Link>}
        </div>
      </header>
      <main className="pb-safe px-4 pt-4">
        <Outlet />
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="mx-auto flex max-w-2xl">
          {nav.map(([to, label, Icon]) => (
            <NavLink key={to} to={to} end={to === '/'}
              className={({ isActive }) => `flex flex-1 flex-col items-center py-2 text-xs ${isActive ? 'font-semibold text-teal-700' : 'text-stone-500'}`}>
              <Icon size={22} />{label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
