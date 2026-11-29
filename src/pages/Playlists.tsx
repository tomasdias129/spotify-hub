import { bestImage, getMyPlaylists, playlistTotal } from '../lib/spotify'
import { useAsync } from '../lib/useAsync'
import ErrorBox from '../components/ErrorBox'
import ConnectSpotify from '../components/ConnectSpotify'
import { getTokens } from '../lib/auth'

export default function Playlists() {
  if (!getTokens())
    return (
      <div className="page">
        <h1>Playlists</h1>
        <ConnectSpotify text="Para veres e editares as tuas playlists." />
      </div>
    )
  return <PlaylistsInner />
}

function PlaylistsInner() {
  const { data, error, loading, reload } = useAsync(() => getMyPlaylists(50))

  return (
    <div className="page">
      <h1>As tuas playlists</h1>
      <p className="muted">Em breve (Fase 2): criar, editar, pesquisar e adicionar músicas aqui.</p>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data && <p className="muted">A carregar…</p>}
      <div className="playlist-grid">
        {data?.items.filter(Boolean).map((p) => (
          <a key={p.id} className="playlist" href={p.external_urls.spotify} target="_blank" rel="noreferrer">
            {bestImage(p.images, 200) ? (
              <img src={bestImage(p.images, 200)} alt="" />
            ) : (
              <div className="playlist-placeholder">🎵</div>
            )}
            <strong className="ellipsis">{p.name}</strong>
            <span className="muted small">{playlistTotal(p)} músicas</span>
          </a>
        ))}
      </div>
    </div>
  )
}
