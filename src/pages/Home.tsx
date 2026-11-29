import { useEffect, useState } from 'react'
import { getTokens, logout } from '../lib/auth'
import ConnectSpotify from '../components/ConnectSpotify'
import StudySummary from '../components/StudySummary'
import {
  bestImage,
  getCurrentlyPlaying,
  getMe,
  getRecentlyPlayed,
  getTopArtists,
  timeAgo,
} from '../lib/spotify'
import { useAsync } from '../lib/useAsync'
import ErrorBox from '../components/ErrorBox'

function greeting() {
  const h = new Date().getHours()
  if (h < 6) return 'Boa noite'
  if (h < 13) return 'Bom dia'
  if (h < 20) return 'Boa tarde'
  return 'Boa noite'
}

function NowPlaying() {
  const { data, reload } = useAsync(getCurrentlyPlaying)

  // Atualiza a cada 20 segundos.
  useEffect(() => {
    const id = setInterval(reload, 20_000)
    return () => clearInterval(id)
  }, [reload])

  const track = data?.item
  if (!track) {
    return (
      <div className="card now-playing empty">
        <span className="muted">Nada a tocar neste momento 🎧</span>
      </div>
    )
  }
  const progress = data.progress_ms / track.duration_ms
  return (
    <a className="card now-playing" href={track.external_urls.spotify} target="_blank" rel="noreferrer">
      <img src={bestImage(track.album.images, 200)} alt="" />
      <div className="np-info">
        <span className="eyebrow">{data.is_playing ? '▶ A tocar agora' : '⏸ Em pausa'}</span>
        <strong className="ellipsis">{track.name}</strong>
        <span className="muted ellipsis">{track.artists.map((a) => a.name).join(', ')}</span>
        <div className="progress">
          <div style={{ width: `${Math.min(100, progress * 100)}%` }} />
        </div>
      </div>
    </a>
  )
}

export default function Home() {
  const loggedIn = !!getTokens()
  return loggedIn ? (
    <SpotifyHome />
  ) : (
    <div className="page">
      <header className="home-header">
        <div>
          <h1>{greeting()} 👋</h1>
        </div>
      </header>
      <StudySummary />
      <h2>Música</h2>
      <ConnectSpotify />
    </div>
  )
}

function LogoutButton({ label = 'Sair', className = 'btn btn-small mobile-only' }: { label?: string; className?: string }) {
  return (
    <button
      className={className}
      onClick={() => {
        logout()
        window.location.href = import.meta.env.BASE_URL
      }}
    >
      {label}
    </button>
  )
}

function SpotifyHome() {
  const me = useAsync(getMe)
  const top = useAsync(() => getTopArtists('short_term', 8))
  const recent = useAsync(() => getRecentlyPlayed(15))
  const [, tick] = useState(0)

  // Para o "há X min" ir mudando.
  useEffect(() => {
    const id = setInterval(() => tick((t) => t + 1), 60_000)
    return () => clearInterval(id)
  }, [])

  if (me.error)
    return (
      <div className="page">
        <header className="home-header">
          <div>
            <h1>{greeting()} 👋</h1>
          </div>
        </header>
        <StudySummary />
        <h2>Música</h2>
        <ErrorBox error={me.error} onRetry={me.reload} />
        <LogoutButton label="Sair do Spotify e entrar outra vez" className="btn" />
      </div>
    )

  const name = me.data?.display_name?.split(' ')[0]

  return (
    <div className="page">
      <header className="home-header">
        {me.data?.images?.[0] && <img className="avatar" src={bestImage(me.data.images, 64)} alt="" />}
        <div>
          <h1>
            {greeting()}
            {name ? `, ${name}` : ''} 👋
          </h1>
          {me.data && me.data.product !== 'premium' && (
            <span className="badge">Spotify Free</span>
          )}
        </div>
        <LogoutButton />
      </header>

      <StudySummary />

      <h2>A tocar</h2>
      <NowPlaying />

      <section>
        <h2>Os teus artistas do mês</h2>
        {top.error ? (
          <ErrorBox error={top.error} onRetry={top.reload} />
        ) : (
          <div className="artist-row">
            {(top.data?.items ?? Array.from({ length: 6 }, () => null)).map((a, i) =>
              a ? (
                <a key={a.id} className="artist" href={a.external_urls.spotify} target="_blank" rel="noreferrer">
                  <img src={bestImage(a.images, 160)} alt="" />
                  <span className="ellipsis">
                    {i + 1}. {a.name}
                  </span>
                </a>
              ) : (
                <div key={i} className="artist skeleton" />
              ),
            )}
          </div>
        )}
      </section>

      <section>
        <h2>Ouviste recentemente</h2>
        {recent.error ? (
          <ErrorBox error={recent.error} onRetry={recent.reload} />
        ) : (
          <ul className="track-list">
            {recent.data?.items.map(({ track, played_at }) => (
              <li key={played_at}>
                <a href={track.external_urls.spotify} target="_blank" rel="noreferrer">
                  <img src={bestImage(track.album.images, 64)} alt="" />
                  <div className="track-info">
                    <strong className="ellipsis">{track.name}</strong>
                    <span className="muted ellipsis">{track.artists.map((a) => a.name).join(', ')}</span>
                  </div>
                  <span className="muted small">{timeAgo(played_at)}</span>
                </a>
              </li>
            ))}
            {recent.loading && !recent.data && <li className="muted">A carregar…</li>}
          </ul>
        )}
      </section>
    </div>
  )
}
