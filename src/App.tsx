import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import Callback from './pages/Callback'
import Home from './pages/Home'
import Playlists from './pages/Playlists'
import PlaylistDetail from './pages/PlaylistDetail'
import PlaylistTools from './pages/PlaylistTools'
import AiPlaylist from './pages/AiPlaylist'
import Stats from './pages/Stats'
import Study from './pages/Study'
import Account from './pages/Account'

export default function App() {
  return (
    <Routes>
      <Route path="/callback" element={<Callback />} />
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/playlists" element={<Playlists />} />
        <Route path="/playlists/ferramentas" element={<PlaylistTools />} />
        <Route path="/playlists/ia" element={<AiPlaylist />} />
        <Route path="/playlists/:id" element={<PlaylistDetail />} />
        <Route path="/estatisticas" element={<Stats />} />
        <Route path="/estudo" element={<Study />} />
        <Route path="/conta" element={<Account />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
