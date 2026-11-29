import { Navigate, Route, Routes } from 'react-router-dom'
import { getTokens } from './lib/auth'
import Layout from './components/Layout'
import Login from './pages/Login'
import Callback from './pages/Callback'
import Home from './pages/Home'
import Playlists from './pages/Playlists'
import Stats from './pages/Stats'
import Study from './pages/Study'

export default function App() {
  const loggedIn = !!getTokens()

  return (
    <Routes>
      <Route path="/callback" element={<Callback />} />
      {loggedIn ? (
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/playlists" element={<Playlists />} />
          <Route path="/estatisticas" element={<Stats />} />
          <Route path="/estudo" element={<Study />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      ) : (
        <Route path="*" element={<Login />} />
      )}
    </Routes>
  )
}
