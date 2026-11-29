import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  addToPlaylist,
  bestImage,
  formatDuration,
  getMeCached,
  getPlaylist,
  getPlaylistItems,
  itemTrack,
  removeFromPlaylist,
  reorderPlaylist,
  searchTracks,
  SpotifyError,
  unfollowPlaylist,
  updatePlaylistDetails,
  type Track,
} from '../lib/spotify'
import { useAsync } from '../lib/useAsync'
import ErrorBox from '../components/ErrorBox'

function totalDuration(tracks: Track[]) {
  const min = Math.round(tracks.reduce((a, t) => a + t.duration_ms, 0) / 60_000)
  const h = Math.floor(min / 60)
  return h ? `${h} h ${min % 60} min` : `${min} min`
}

// Pesquisa no Spotify e adiciona à playlist.
function AddTracks({ existing, onAdd }: { existing: Set<string>; onAdd: (t: Track) => Promise<void> }) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Track[]>([])
  const [error, setError] = useState<Error | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    clearTimeout(timer.current)
    if (!q.trim()) {
      setResults([])
      return
    }
    // Espera que pares de escrever antes de pesquisar.
    timer.current = window.setTimeout(() => {
      searchTracks(q.trim())
        .then((r) => {
          setResults(r.tracks.items.filter(Boolean))
          setError(null)
        })
        .catch(setError)
    }, 350)
    return () => clearTimeout(timer.current)
  }, [q])

  return (
    <div className="add-tracks">
      <input placeholder="🔎 Pesquisar músicas para adicionar" value={q} onChange={(e) => setQ(e.target.value)} />
      {error && <ErrorBox error={error} />}
      {results.length > 0 && (
        <ul className="track-list results">
          {results.map((t) => {
            const already = existing.has(t.uri)
            return (
              <li key={t.id}>
                <div className="track-row">
                  <img src={bestImage(t.album.images, 64)} alt="" />
                  <div className="track-info">
                    <strong className="ellipsis">{t.name}</strong>
                    <span className="muted ellipsis">{t.artists.map((a) => a.name).join(', ')}</span>
                  </div>
                  <button
                    className={`add-btn ${already ? 'added' : ''}`}
                    disabled={busy === t.id}
                    title={already ? 'Já está na playlist (carrega para adicionar outra vez)' : 'Adicionar'}
                    onClick={async () => {
                      setBusy(t.id)
                      try {
                        await onAdd(t)
                      } catch (e) {
                        setError(e as Error)
                      }
                      setBusy(null)
                    }}
                  >
                    {busy === t.id ? '…' : already ? '✓' : '+'}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export default function PlaylistDetail() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const info = useAsync(async () => {
    const [me, playlist] = await Promise.all([getMeCached(), getPlaylist(id)])
    return { me, playlist }
  }, [id])
  const items = useAsync(() => getPlaylistItems(id), [id])
  const [tracks, setTracks] = useState<Track[]>([])
  const [editing, setEditing] = useState(false)
  const [details, setDetails] = useState({ name: '', description: '', public: false })
  const [actionError, setActionError] = useState<Error | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (items.data) setTracks(items.data.map(itemTrack).filter((t): t is Track => !!t && !!t.uri))
  }, [items.data])

  useEffect(() => {
    const p = info.data?.playlist
    if (p) setDetails({ name: p.name, description: p.description ?? '', public: !!p.public })
  }, [info.data])

  if (info.error) return <div className="page"><ErrorBox error={info.error} onRetry={info.reload} /></div>
  if (!info.data) return <div className="page"><p className="muted">A carregar…</p></div>

  const { me, playlist } = info.data
  const canEdit = playlist.owner.id === me.id || playlist.collaborative
  const isOwner = playlist.owner.id === me.id
  const existing = new Set(tracks.map((t) => t.uri))
  const forbidden = items.error instanceof SpotifyError && items.error.status === 403

  // Corre uma alteração; se falhar, mostra o erro e recarrega do Spotify.
  async function act(fn: () => Promise<unknown>) {
    setActionError(null)
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      setActionError(e as Error)
      items.reload()
    }
    setBusy(false)
  }

  async function move(index: number, dir: -1 | 1) {
    const to = index + dir
    if (to < 0 || to >= tracks.length) return
    const next = [...tracks]
    ;[next[index], next[to]] = [next[to], next[index]]
    setTracks(next)
    // A API usa "inserir antes de": para descer uma posição é index + 2.
    await act(() => reorderPlaylist(id, index, dir === 1 ? index + 2 : index - 1))
  }

  async function remove(index: number) {
    const t = tracks[index]
    setTracks(tracks.filter((_, i) => i !== index))
    // Atenção: o Spotify remove TODAS as cópias desta música na playlist.
    await act(() => removeFromPlaylist(id, [t.uri]))
    if (tracks.filter((x) => x.uri === t.uri).length > 1) items.reload()
  }

  async function saveDetails(e: React.FormEvent) {
    e.preventDefault()
    await act(async () => {
      await updatePlaylistDetails(id, { name: details.name.trim() || playlist.name, description: details.description, public: details.public })
      setEditing(false)
      info.reload()
    })
  }

  return (
    <div className="page">
      <Link to="/playlists" className="back">← Playlists</Link>

      <header className="pl-header">
        {bestImage(playlist.images, 300) ? (
          <img className="pl-cover" src={bestImage(playlist.images, 300)} alt="" />
        ) : (
          <div className="pl-cover playlist-placeholder">🎵</div>
        )}
        <div className="pl-meta">
          <span className="eyebrow">{playlist.public ? 'Playlist pública' : 'Playlist privada'}</span>
          <h1>{playlist.name}</h1>
          {playlist.description && <p className="muted pl-desc" dangerouslySetInnerHTML={{ __html: playlist.description }} />}
          <span className="muted small">
            {playlist.owner.display_name} · {tracks.length} músicas{tracks.length ? ` · ${totalDuration(tracks)}` : ''}
          </span>
          <div className="pl-actions">
            <a className="btn btn-spotify-sm" href={playlist.external_urls.spotify} target="_blank" rel="noreferrer">
              Abrir no Spotify
            </a>
            {isOwner && !editing && (
              <button className="btn" onClick={() => setEditing(true)}>
                ✏️ Editar
              </button>
            )}
            <button
              className="btn btn-ghost"
              onClick={() =>
                confirm(isOwner ? 'Apagar esta playlist? (no Spotify isto é "deixar de seguir")' : 'Deixar de seguir esta playlist?') &&
                act(async () => {
                  await unfollowPlaylist(id)
                  navigate('/playlists')
                })
              }
            >
              {isOwner ? '🗑️ Apagar' : 'Deixar de seguir'}
            </button>
          </div>
        </div>
      </header>

      {editing && (
        <form className="card form" onSubmit={saveDetails}>
          <label className="field">
            <span>Nome</span>
            <input value={details.name} onChange={(e) => setDetails({ ...details, name: e.target.value })} />
          </label>
          <label className="field">
            <span>Descrição</span>
            <input value={details.description} onChange={(e) => setDetails({ ...details, description: e.target.value })} />
          </label>
          <label className="toggle">
            <input type="checkbox" checked={details.public} onChange={(e) => setDetails({ ...details, public: e.target.checked })} />
            <span>Pública</span>
          </label>
          <div className="form-buttons">
            <button className="btn btn-primary" type="submit" disabled={busy}>Guardar</button>
            <button className="btn btn-ghost" type="button" onClick={() => setEditing(false)}>Cancelar</button>
          </div>
        </form>
      )}

      {actionError && <ErrorBox error={actionError} />}

      {canEdit && !forbidden && (
        <AddTracks
          existing={existing}
          onAdd={async (t) => {
            await addToPlaylist(id, [t.uri])
            setTracks((old) => [...old, t])
          }}
        />
      )}

      {forbidden ? (
        <div className="card connect">
          <span className="big">🔒</span>
          <strong>Não dá para ver as músicas desta playlist</strong>
          <p className="muted">
            Desde 2026, o Spotify só deixa apps como esta ler as músicas de playlists que são tuas ou em que colaboras.
            Podes abri-la no Spotify.
          </p>
        </div>
      ) : items.error ? (
        <ErrorBox error={items.error} onRetry={items.reload} />
      ) : items.loading && !items.data ? (
        <p className="muted">A carregar músicas…</p>
      ) : (
        <ol className="track-list pl-tracks">
          {tracks.map((t, i) => (
            <li key={`${t.uri}-${i}`}>
              <div className="track-row">
                <span className="track-num muted">{i + 1}</span>
                <img src={bestImage(t.album.images, 64)} alt="" loading="lazy" />
                <a className="track-info" href={t.external_urls.spotify} target="_blank" rel="noreferrer">
                  <strong className="ellipsis">{t.name}</strong>
                  <span className="muted ellipsis">{t.artists.map((a) => a.name).join(', ')}</span>
                </a>
                <span className="muted small hide-mobile">{formatDuration(t.duration_ms)}</span>
                {canEdit && (
                  <div className="row-actions">
                    <button className="icon-btn" title="Subir" disabled={busy || i === 0} onClick={() => move(i, -1)}>↑</button>
                    <button className="icon-btn" title="Descer" disabled={busy || i === tracks.length - 1} onClick={() => move(i, 1)}>↓</button>
                    <button className="icon-btn" title="Remover" disabled={busy} onClick={() => remove(i)}>✕</button>
                  </div>
                )}
              </div>
            </li>
          ))}
          {tracks.length === 0 && <p className="muted">Playlist vazia. Pesquisa músicas em cima para adicionar. 🎶</p>}
        </ol>
      )}
    </div>
  )
}
