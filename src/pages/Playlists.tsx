import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { bestImage, createPlaylist, getAllMyPlaylists, getMeCached, playlistTotal } from '../lib/spotify'
import { useAsync } from '../lib/useAsync'
import ErrorBox from '../components/ErrorBox'
import ConnectSpotify from '../components/ConnectSpotify'
import { getTokens } from '../lib/auth'

export default function Playlists() {
  if (!getTokens())
    return (
      <div className="page">
        <div className="page-header">
          <h1>Playlists</h1>
          <Link to="/playlists/ia" className="btn btn-small">🤖 IA</Link>
        </div>
        <ConnectSpotify text="Para veres e editares as tuas playlists." />
      </div>
    )
  return <PlaylistsInner />
}

function NewPlaylistForm({ onCancel }: { onCancel: () => void }) {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [isPublic, setIsPublic] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<Error | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setSaving(true)
    setError(null)
    try {
      const me = await getMeCached()
      const p = await createPlaylist(me.id, name.trim(), description.trim(), isPublic)
      navigate(`/playlists/${p.id}`)
    } catch (err) {
      setError(err as Error)
      setSaving(false)
    }
  }

  return (
    <form className="card form" onSubmit={submit}>
      <label className="field">
        <span>Nome</span>
        <input autoFocus placeholder="ex.: Foco – Estudo" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="field">
        <span>Descrição (opcional)</span>
        <input value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <label className="toggle">
        <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
        <span>Pública (aparece no teu perfil)</span>
      </label>
      {error && <ErrorBox error={error} />}
      <div className="form-buttons">
        <button className="btn btn-spotify-sm" type="submit" disabled={saving || !name.trim()}>
          {saving ? 'A criar…' : 'Criar playlist'}
        </button>
        <button className="btn btn-ghost" type="button" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </form>
  )
}

function PlaylistsInner() {
  const { data, error, loading, reload } = useAsync(async () => {
    const [me, playlists] = await Promise.all([getMeCached(), getAllMyPlaylists()])
    return { me, playlists: playlists.filter(Boolean) }
  })
  const [creating, setCreating] = useState(false)
  const [onlyMine, setOnlyMine] = useState(false)
  const [filter, setFilter] = useState('')

  const shown = (data?.playlists ?? []).filter(
    (p) => (!onlyMine || p.owner.id === data?.me.id) && p.name.toLowerCase().includes(filter.toLowerCase()),
  )

  return (
    <div className="page">
      <div className="page-header">
        <h1>Playlists</h1>
        <div className="header-actions">
          <Link to="/playlists/ia" className="btn btn-small">🤖 IA</Link>
          <Link to="/playlists/ferramentas" className="btn btn-small">🛠️</Link>
          {!creating && (
            <button className="btn btn-spotify-sm" onClick={() => setCreating(true)}>
              + Nova
            </button>
          )}
        </div>
      </div>

      {creating && <NewPlaylistForm onCancel={() => setCreating(false)} />}

      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data && <p className="muted">A carregar…</p>}

      {data && (
        <>
          <div className="filter-row">
            <input placeholder="🔎 Procurar nas tuas playlists" value={filter} onChange={(e) => setFilter(e.target.value)} />
            <label className="toggle">
              <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} />
              <span>Só as minhas</span>
            </label>
          </div>
          <div className="playlist-grid">
            {shown.map((p) => (
              <Link key={p.id} className="playlist" to={`/playlists/${p.id}`}>
                {bestImage(p.images, 200) ? (
                  <img src={bestImage(p.images, 200)} alt="" loading="lazy" />
                ) : (
                  <div className="playlist-placeholder">🎵</div>
                )}
                <strong className="ellipsis">{p.name}</strong>
                <span className="muted small ellipsis">
                  {playlistTotal(p)} músicas{p.owner.id !== data.me.id ? ` · ${p.owner.display_name}` : ''}
                </span>
              </Link>
            ))}
          </div>
          {shown.length === 0 && <p className="muted">Nenhuma playlist encontrada.</p>}
        </>
      )}
    </div>
  )
}
