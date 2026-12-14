import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import Home from './pages/Home.jsx'
import Directory from './pages/Directory.jsx'
import ListingDetail from './pages/ListingDetail.jsx'
import Join from './pages/Join.jsx'
import Login from './pages/Login.jsx'
import Favorites from './pages/Favorites.jsx'
import Me from './pages/Me.jsx'
import BusinessDashboard from './pages/BusinessDashboard.jsx'
import AgentMode from './pages/AgentMode.jsx'
import Admin from './pages/admin/Admin.jsx'
import Privacy from './pages/Privacy.jsx'
import Paywall from './pages/Paywall.jsx'
import Demo from './pages/Demo.jsx'
import { useSession } from './lib/session.js'

function RequireRole({ role, children }) {
  const s = useSession()
  if (!s || s.role !== role) return <Navigate to={`/login?as=${role}`} replace />
  return children
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="directory" element={<Directory />} />
        <Route path="listing/:id" element={<ListingDetail />} />
        <Route path="join" element={<Join />} />
        <Route path="login" element={<Login />} />
        <Route path="favorites" element={<RequireRole role="resident"><Favorites /></RequireRole>} />
        <Route path="me" element={<Me />} />
        <Route path="business" element={<RequireRole role="business"><BusinessDashboard /></RequireRole>} />
        <Route path="agent" element={<RequireRole role="agent"><AgentMode /></RequireRole>} />
        <Route path="admin/*" element={<RequireRole role="admin"><Admin /></RequireRole>} />
        <Route path="privacy" element={<Privacy />} />
        <Route path="subscribe" element={<Paywall />} />
        <Route path="demo" element={<Demo />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
