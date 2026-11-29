import { NavLink, Outlet } from 'react-router-dom'
import { logout } from '../lib/auth'

const links = [
  { to: '/', label: 'Início', icon: '🏠' },
  { to: '/playlists', label: 'Playlists', icon: '🎵' },
  { to: '/estatisticas', label: 'Estatísticas', icon: '📊' },
  { to: '/estudo', label: 'Estudo', icon: '📚' },
]

export default function Layout() {
  return (
    <div className="layout">
      <nav className="nav">
        <div className="brand">
          <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width={28} height={28} />
          <span>Hub</span>
        </div>
        {links.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.to === '/'} className="nav-link">
            <span className="nav-icon">{l.icon}</span>
            <span className="nav-label">{l.label}</span>
          </NavLink>
        ))}
        <button
          className="nav-logout"
          onClick={() => {
            logout()
            window.location.href = import.meta.env.BASE_URL
          }}
        >
          Sair
        </button>
      </nav>
      <main className="content">
        <Outlet />
      </main>
    </div>
  )
}
