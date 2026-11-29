import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  addToPlaylist,
  bestImage,
  createPlaylist,
  getMeCached,
  getRecentlyPlayed,
  getTopArtists,
  getTopTracks,
  timeAgo,
  type TimeRange,
} from '../lib/spotify'
import { getTokens } from '../lib/auth'
import { useAsync } from '../lib/useAsync'
import ErrorBox from '../components/ErrorBox'
import ConnectSpotify from '../components/ConnectSpotify'

const RANGES: { id: TimeRange; label: string; long: string }[] = [
  { id: 'short_term', label: '4 semanas', long: 'das últimas 4 semanas' },
  { id: 'medium_term', label: '6 meses', long: 'dos últimos 6 meses' },
  { id: 'long_term', label: 'Sempre', long: 'de sempre' },
]
type View = 'musicas' | 'artistas' | 'recentes'

export default function Stats() {
  if (!getTokens())
    return (
      <div className="page">
        <h1>Estatísticas</h1>
        <ConnectSpotify text="Para veres as tuas músicas e artistas mais ouvidos." />
      </div>
    )
  return <StatsInner />
}

function StatsInner() {
  const [range, setRange] = useState<TimeRange>('short_term')
  const [view, setView] = useState<View>('musicas')
  const r = RANGES.find((x) => x.id === range)!

  return (
    <div className="page">
      <h1>Estatísticas</h1>
      <div className="tabs">
        {(
          [
            ['musicas', '🎵 Músicas'],
            ['artistas', '🎤 Artistas'],
            ['recentes', '🕒 Recentes'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} className={view === id ? 'active' : ''} onClick={() => setView(id)}>
            {label}
          </button>
        ))}
      </div>
      {view !== 'recentes' && (
        <div className="segmented range-select">
          {RANGES.map((x) => (
            <button key={x.id} className={range === x.id ? 'active' : ''} onClick={() => setRange(x.id)}>
              {x.label}
            </button>
          ))}
        </div>
      )}
      {view === 'musicas' && <TopTracks range={range} rangeLabel={r.long} shortLabel={r.label} />}
      {view === 'artistas' && <TopArtists range={range} />}
      {view === 'recentes' && <Recent />}
    </div>
  )
}

function TopTracks({ range, rangeLabel, shortLabel }: { range: TimeRange; rangeLabel: string; shortLabel: string }) {
  const navigate = useNavigate()
  const { data, error, loading, reload } = useAsync(() => getTopTracks(range, 50), [range])
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<Error | null>(null)

  async function makePlaylist() {
    if (!data) return
    setCreating(true)
    setCreateError(null)
    try {
      const me = await getMeCached()
      const month = new Date().toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' })
      const p = await createPlaylist(me.id, `O meu top – ${shortLabel} (${month})`, `As minhas músicas mais ouvidas ${rangeLabel}. Criada pela Hub.`, false)
      await addToPlaylist(p.id, data.items.map((t) => t.uri))
      navigate(`/playlists/${p.id}`)
    } catch (e) {
      setCreateError(e as Error)
      setCreating(false)
    }
  }

  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (loading && !data) return <p className="muted">A carregar…</p>
  const tracks = data?.items ?? []

  return (
    <>
      {tracks.length > 0 && (
        <div className="top-hero">
          <img src={bestImage(tracks[0].album.images, 300)} alt="" />
          <div>
            <span className="eyebrow">#1 {rangeLabel}</span>
            <h2>{tracks[0].name}</h2>
            <span className="muted">{tracks[0].artists.map((a) => a.name).join(', ')}</span>
          </div>
        </div>
      )}
      <button className="btn btn-spotify-sm" disabled={creating || !tracks.length} onClick={makePlaylist}>
        {creating ? 'A criar…' : `➕ Criar playlist com este top (${tracks.length})`}
      </button>
      {createError && <ErrorBox error={createError} />}
      <ol className="track-list ranked">
        {tracks.map((t, i) => (
          <li key={t.id}>
            <a className="track-row" href={t.external_urls.spotify} target="_blank" rel="noreferrer">
              <span className="rank">{i + 1}</span>
              <img src={bestImage(t.album.images, 64)} alt="" loading="lazy" />
              <div className="track-info">
                <strong className="ellipsis">{t.name}</strong>
                <span className="muted ellipsis">{t.artists.map((a) => a.name).join(', ')}</span>
              </div>
            </a>
          </li>
        ))}
      </ol>
      {!tracks.length && <p className="muted">Ainda não há dados suficientes para este período.</p>}
    </>
  )
}

function TopArtists({ range }: { range: TimeRange }) {
  const { data, error, loading, reload } = useAsync(() => getTopArtists(range, 50), [range])
  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (loading && !data) return <p className="muted">A carregar…</p>
  const artists = data?.items ?? []

  // Os géneros podem não vir (o Spotify removeu-os para apps novas em 2026).
  const genreCount = new Map<string, number>()
  artists.forEach((a, i) => a.genres?.forEach((g) => genreCount.set(g, (genreCount.get(g) ?? 0) + (50 - i))))
  const genres = [...genreCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)
  const maxG = genres[0]?.[1] ?? 1

  return (
    <>
      <div className="artist-grid">
        {artists.map((a, i) => (
          <a key={a.id} className="artist-card" href={a.external_urls.spotify} target="_blank" rel="noreferrer">
            {bestImage(a.images, 200) ? <img src={bestImage(a.images, 200)} alt="" loading="lazy" /> : <div className="artist-img-ph">🎤</div>}
            <span className="ellipsis">
              <span className="rank-inline">{i + 1}</span> {a.name}
            </span>
          </a>
        ))}
      </div>
      {!artists.length && <p className="muted">Ainda não há dados suficientes para este período.</p>}
      {genres.length > 0 && (
        <>
          <h2>Os teus géneros</h2>
          <div className="card hbars">
            {genres.map(([g, n]) => (
              <div key={g} className="hbar-row">
                <span className="ellipsis genre">{g}</span>
                <div className="hbar-track">
                  <div className="hbar" style={{ width: `${(n / maxG) * 100}%`, background: 'var(--spotify)' }} />
                </div>
                <span />
              </div>
            ))}
          </div>
        </>
      )}
    </>
  )
}

function Recent() {
  const { data, error, loading, reload } = useAsync(() => getRecentlyPlayed(50))
  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (loading && !data) return <p className="muted">A carregar…</p>
  const items = data?.items ?? []

  const minutes = Math.round(items.reduce((a, i) => a + i.track.duration_ms, 0) / 60_000)
  const byArtist = new Map<string, number>()
  items.forEach((i) => i.track.artists.forEach((a) => byArtist.set(a.name, (byArtist.get(a.name) ?? 0) + 1)))
  const topArtist = [...byArtist.entries()].sort((a, b) => b[1] - a[1])[0]
  const byTrack = new Map<string, { name: string; n: number }>()
  items.forEach((i) => byTrack.set(i.track.id, { name: i.track.name, n: (byTrack.get(i.track.id)?.n ?? 0) + 1 }))
  const repeat = [...byTrack.values()].sort((a, b) => b.n - a.n)[0]

  return (
    <>
      <p className="muted small">O Spotify só dá acesso às últimas {items.length || 50} músicas que ouviste.</p>
      <div className="stat-grid">
        <div className="stat">
          <span className="stat-value">{items.length}</span>
          <span className="muted small">músicas</span>
        </div>
        <div className="stat">
          <span className="stat-value">{minutes} min</span>
          <span className="muted small">de música</span>
        </div>
        <div className="stat">
          <span className="stat-value ellipsis">{topArtist?.[0] ?? '—'}</span>
          <span className="muted small">artista mais ouvido</span>
        </div>
        <div className="stat">
          <span className="stat-value ellipsis">{repeat && repeat.n > 1 ? `${repeat.n}×` : '—'}</span>
          <span className="muted small ellipsis">{repeat && repeat.n > 1 ? repeat.name : 'nenhuma repetida'}</span>
        </div>
      </div>
      <ul className="track-list" style={{ marginTop: 16 }}>
        {items.map(({ track, played_at }) => (
          <li key={played_at}>
            <a className="track-row" href={track.external_urls.spotify} target="_blank" rel="noreferrer">
              <img src={bestImage(track.album.images, 64)} alt="" loading="lazy" />
              <div className="track-info">
                <strong className="ellipsis">{track.name}</strong>
                <span className="muted ellipsis">{track.artists.map((a) => a.name).join(', ')}</span>
              </div>
              <span className="muted small">{timeAgo(played_at)}</span>
            </a>
          </li>
        ))}
      </ul>
    </>
  )
}
