import { useState } from 'react'
import { getTokens, login } from '../../lib/auth'
import { playContext, useMusicSettings, usePlayer } from '../../lib/player'
import { getAllMyPlaylists, type Playlist } from '../../lib/spotify'

export default function FocusMusic() {
  const [music, setMusic] = useMusicSettings()
  const { error } = usePlayer()
  const [playlists, setPlaylists] = useState<Playlist[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  if (!getTokens()) {
    return (
      <details className="settings">
        <summary>🎧 Música de foco</summary>
        <p className="muted small center">
          Liga o Spotify para tocar uma playlist automaticamente quando começas a estudar.{' '}
          <button className="link-btn inline" onClick={login}>Entrar com Spotify</button>
        </p>
      </details>
    )
  }

  async function load() {
    if (playlists) return
    try {
      setPlaylists((await getAllMyPlaylists()).filter(Boolean))
    } catch (e) {
      setLoadError((e as Error).message)
    }
  }

  return (
    <details className="settings" onToggle={(e) => (e.currentTarget as HTMLDetailsElement).open && load()}>
      <summary>🎧 Música de foco{music.focusPlaylistName ? `: ${music.focusPlaylistName}` : ''}</summary>
      <div className="focus-music">
        <label className="field">
          <span>Playlist para estudar</span>
          <select
            value={music.focusPlaylistUri ?? ''}
            onChange={(e) => {
              const p = playlists?.find((x) => `spotify:playlist:${x.id}` === e.target.value)
              setMusic({ ...music, focusPlaylistUri: p ? `spotify:playlist:${p.id}` : null, focusPlaylistName: p?.name ?? null })
            }}
          >
            <option value="">{playlists ? 'Nenhuma' : music.focusPlaylistName ?? 'A carregar…'}</option>
            {playlists?.map((p) => (
              <option key={p.id} value={`spotify:playlist:${p.id}`}>{p.name}</option>
            ))}
          </select>
        </label>
        {loadError && <p className="muted small">{loadError}</p>}
        <label className="toggle">
          <input type="checkbox" checked={music.autoPlay} onChange={(e) => setMusic({ ...music, autoPlay: e.target.checked })} />
          <span>Tocar quando começo o foco</span>
        </label>
        <label className="toggle">
          <input type="checkbox" checked={music.pauseOnBreak} onChange={(e) => setMusic({ ...music, pauseOnBreak: e.target.checked })} />
          <span>Pausar a música nas pausas</span>
        </label>
        {music.focusPlaylistUri && (
          <button className="btn btn-small" onClick={() => playContext(music.focusPlaylistUri!)}>▶ Tocar agora</button>
        )}
        {error && <p className="muted small">⚠️ {error}</p>}
        <p className="muted small">Precisa de Spotify Premium e da app do Spotify aberta num dispositivo.</p>
      </div>
    </details>
  )
}
