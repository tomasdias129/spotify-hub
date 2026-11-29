import { useState } from 'react'
import { getTokens } from '../lib/auth'
import { playerAction, skipNext, skipPrev, togglePlay, usePlayer, usePlayerPolling } from '../lib/player'
import { bestImage, getDevices, setShuffle, setVolume, transferPlayback, type Device } from '../lib/spotify'

const deviceIcon = (t: string) => (/smartphone/i.test(t) ? '📱' : /computer/i.test(t) ? '💻' : /speaker/i.test(t) ? '🔊' : /tv/i.test(t) ? '📺' : '🎧')

export default function MiniPlayer() {
  usePlayerPolling()
  const { player, error } = usePlayer()
  const [open, setOpen] = useState(false)
  const [devices, setDevices] = useState<Device[] | null>(null)
  const [dismissedError, setDismissedError] = useState<string | null>(null)

  if (!getTokens()) return null
  const track = player?.item

  if (!track) {
    // Só mostramos algo se houve um erro de uma ação (ex.: sem dispositivo).
    return error && error !== dismissedError ? (
      <div className="mini-player mini-error" onClick={() => setDismissedError(error)}>
        <span>⚠️ {error}</span>
      </div>
    ) : null
  }

  async function openDevices() {
    setOpen(!open)
    if (!open) {
      try {
        setDevices((await getDevices()).devices)
      } catch {
        setDevices([])
      }
    }
  }

  return (
    <div className={`mini-player ${open ? 'open' : ''}`}>
      {open && (
        <div className="mini-sheet">
          <div className="sheet-row">
            <button className={`btn btn-small ${player.shuffle_state ? 'btn-spotify-sm' : ''}`} onClick={() => playerAction(() => setShuffle(!player.shuffle_state))}>
              🔀 Aleatório
            </button>
            {player.device.volume_percent !== null && (
              <label className="volume">
                🔈
                <input
                  type="range"
                  min={0}
                  max={100}
                  defaultValue={player.device.volume_percent}
                  onChange={(e) => {
                    const v = Number(e.target.value)
                    clearTimeout((window as unknown as { _vol?: number })._vol)
                    ;(window as unknown as { _vol?: number })._vol = window.setTimeout(() => playerAction(() => setVolume(v)), 250)
                  }}
                />
              </label>
            )}
          </div>
          <span className="muted small">Tocar em:</span>
          <div className="device-list">
            {devices === null && <span className="muted small">A procurar…</span>}
            {devices?.length === 0 && <span className="muted small">Nenhum dispositivo. Abre o Spotify no iPhone ou PC.</span>}
            {devices?.map((d) => (
              <button
                key={d.id ?? d.name}
                className={`device ${d.is_active ? 'active' : ''}`}
                disabled={!d.id}
                onClick={() => d.id && playerAction(() => transferPlayback(d.id!, player.is_playing)).then(() => setOpen(false))}
              >
                {deviceIcon(d.type)} {d.name} {d.is_active && '•'}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="mini-main">
        <img src={bestImage(track.album.images, 64)} alt="" />
        <button className="mini-info" onClick={openDevices}>
          <strong className="ellipsis">{track.name}</strong>
          <span className="muted small ellipsis">
            {deviceIcon(player.device.type)} {player.device.name} · {track.artists.map((a) => a.name).join(', ')}
          </span>
        </button>
        <div className="mini-controls">
          <button onClick={skipPrev} aria-label="Anterior">⏮</button>
          <button className="mini-play" onClick={togglePlay} aria-label={player.is_playing ? 'Pausa' : 'Tocar'}>
            {player.is_playing ? '⏸' : '▶'}
          </button>
          <button onClick={skipNext} aria-label="Seguinte">⏭</button>
        </div>
      </div>
      {error && error !== dismissedError && (
        <div className="mini-err small" onClick={() => setDismissedError(error)}>⚠️ {error}</div>
      )}
    </div>
  )
}
