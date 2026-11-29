import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getTokens, login } from '../lib/auth'
import { supabase } from '../lib/supabase'
import { useSync } from '../lib/sync'
import { addToPlaylist, api, bestImage, createPlaylist, getMeCached, type Paging, type Track } from '../lib/spotify'
import { copyText, spotifySearchUrl, stopPreview, togglePreview, usePreviewPlayer } from '../lib/preview'
import { useEffect } from 'react'

interface Suggestion { title: string; artist: string; track: Track | null; keep: boolean }
const IDEAS = [
  'Músicas calmas para estudar, lo-fi e R&B',
  'Hip-hop com energia para treinar',
  'Clássicos portugueses dos anos 80 e 90',
  'Músicas parecidas com Travis Scott e Don Toliver',
  'Viagem de carro ao pôr do sol, indie e pop',
]

// Procura a música no Spotify: primeiro de forma exata, depois mais solta.
async function findTrack(title: string, artist: string): Promise<Track | null> {
  const tries = [`track:"${title}" artist:"${artist}"`, `${title} ${artist}`]
  for (const q of tries) {
    const r = await api<{ tracks: Paging<Track> }>(`/search?type=track&limit=5&q=${encodeURIComponent(q)}`)
    const items = r.tracks.items.filter(Boolean)
    const a = artist.toLowerCase()
    const best = items.find((t) => t.artists.some((x) => x.name.toLowerCase().includes(a) || a.includes(x.name.toLowerCase()))) ?? (q === tries[1] ? items[0] : undefined)
    if (best) return best
  }
  return null
}

export default function AiPlaylist() {
  const sync = useSync()
  const [prompt, setPrompt] = useState('')
  const [count, setCount] = useState(20)
  const [stage, setStage] = useState<'idle' | 'thinking' | 'searching' | 'review' | 'creating' | 'done'>('idle')
  const [progress, setProgress] = useState(0)
  const [meta, setMeta] = useState({ name: '', description: '' })
  const [songs, setSongs] = useState<Suggestion[]>([])
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<{ id: string; name: string } | null>(null)

  const spotify = !!getTokens()
  const [toast, setToast] = useState<string | null>(null)
  const flash = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast((t) => (t === msg ? null : t)), 2200)
  }
  // Para o excerto se saíres da página.
  useEffect(() => stopPreview, [])

  async function generate() {
    stopPreview()
    setError(null)
    setCreated(null)
    setStage('thinking')
    try {
      const { data, error: fnError } = await supabase.functions.invoke('ai-playlist', { body: { prompt, count } })
      if (fnError) {
        // Tenta ler a mensagem de erro que a função devolveu.
        const ctx = (fnError as { context?: Response }).context
        let msg: string | null = null
        if (ctx && typeof ctx.text === 'function') {
          const raw = await ctx.text().catch(() => '')
          try {
            const body = JSON.parse(raw)
            msg = body.error ?? body.message ?? null
          } catch {
            msg = raw || null
          }
          if (ctx.status === 546 || ctx.status === 504) msg = 'A IA demorou demasiado a responder. Tenta outra vez (ou pede menos músicas).'
          else if (msg) msg = `${msg} (${ctx.status})`
        }
        throw new Error(msg ?? fnError.message)
      }
      setMeta({ name: data.name, description: data.description })
      setStage('searching')
      const found: Suggestion[] = []
      for (let i = 0; i < data.songs.length; i++) {
        const s = data.songs[i]
        let track: Track | null = null
        try {
          if (spotify) track = await findTrack(s.title, s.artist)
        } catch {
          /* ignora uma pesquisa falhada */
        }
        if (!track || !found.some((f) => f.track?.id === track!.id)) found.push({ ...s, track, keep: !!track })
        setProgress((i + 1) / data.songs.length)
      }
      setSongs(found)
      setStage('review')
    } catch (e) {
      setError((e as Error).message)
      setStage('idle')
    }
  }

  async function create() {
    setStage('creating')
    setError(null)
    try {
      const me = await getMeCached()
      const p = await createPlaylist(me.id, meta.name, `${meta.description} (Criada com IA na Hub)`, false)
      await addToPlaylist(p.id, songs.filter((s) => s.keep && s.track).map((s) => s.track!.uri))
      setCreated({ id: p.id, name: meta.name })
      setStage('done')
    } catch (e) {
      setError((e as Error).message)
      setStage('review')
    }
  }

  const kept = songs.filter((s) => s.keep && s.track).length

  return (
    <div className="page">
      <Link to="/playlists" className="back">← Playlists</Link>
      <h1>🤖 Playlist com IA</h1>
      <p className="muted">Descreve o que queres ouvir e a IA escolhe as músicas.</p>

      {!sync.session && (
        <div className="error-box">
          Para usar a IA tens de entrar na tua conta da Hub. <Link to="/conta" className="link-inline">☁️ Entrar</Link>
        </div>
      )}

      <div className="card form">
        <textarea
          rows={3}
          maxLength={500}
          placeholder="ex.: músicas calmas para estudar à noite, lo-fi e jazz"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />
        <div className="ideas">
          {IDEAS.map((i) => (
            <button key={i} className="idea" onClick={() => setPrompt(i)}>{i}</button>
          ))}
        </div>
        <div className="form-buttons ai-row">
          <label className="field">
            <span>Músicas</span>
            <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
              {[10, 20, 30, 50].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <button
            className="btn btn-primary"
            disabled={!prompt.trim() || !sync.session || stage === 'thinking' || stage === 'searching' || stage === 'creating'}
            onClick={generate}
          >
            ✨ {songs.length ? 'Gerar outra vez' : 'Gerar'}
          </button>
        </div>
      </div>

      {error && <div className="error-box" style={{ marginTop: 12 }}>⚠️ {error}</div>}
      {stage === 'thinking' && <p className="muted ai-status">🤔 A IA está a escolher as músicas…</p>}
      {stage === 'searching' && <p className="muted ai-status">🔎 A procurar no Spotify… {Math.round(progress * 100)}%</p>}

      {(stage === 'review' || stage === 'creating' || stage === 'done') && (
        <>
          <div className="card form ai-result">
            <label className="field">
              <span>Nome</span>
              <input value={meta.name} onChange={(e) => setMeta({ ...meta, name: e.target.value })} />
            </label>
            <span className="muted small">{meta.description}</span>
          </div>
          <div className="list-tools">
            <span className="muted small">Toca numa música para copiar · ▶ para ouvir 30 s</span>
            <button
              className="btn btn-small"
              onClick={async () => {
                const text = songs.map((x) => `${x.track?.name ?? x.title} – ${x.track?.artists[0]?.name ?? x.artist}`).join('\n')
                if (await copyText(text)) flash(`📋 Lista de ${songs.length} músicas copiada`)
              }}
            >
              📋 Copiar lista
            </button>
          </div>
          <ul className="track-list">
            {songs.map((s, i) => (
              <SongRow
                key={i}
                s={s}
                spotify={spotify}
                onToggle={() => setSongs((old) => old.map((x, j) => (j === i ? { ...x, keep: !x.keep } : x)))}
                onCopied={flash}
              />
            ))}
          </ul>
          {toast && <div className="toast" role="status">{toast}</div>}
          {!spotify ? (
            <div className="card connect" style={{ marginTop: 12 }}>
              <p className="muted">Para criar esta playlist no teu Spotify, entra com o Spotify (precisa de Premium).</p>
              <button className="btn btn-spotify" onClick={login}>Entrar com Spotify</button>
            </div>
          ) : stage !== 'done' ? (
            <button className="btn btn-spotify ai-create" disabled={!kept || stage === 'creating'} onClick={create}>
              {stage === 'creating' ? 'A criar…' : `Criar playlist com ${kept} músicas`}
            </button>
          ) : (
            created && (
              <div className="success">
                <strong>✅ “{created.name}” criada! Já está no teu Spotify.</strong>
                <Link to={`/playlists/${created.id}`}>Abrir playlist →</Link>
              </div>
            )
          )}
        </>
      )}
    </div>
  )
}

function SongRow({ s, spotify, onToggle, onCopied }: { s: Suggestion; spotify: boolean; onToggle: () => void; onCopied: (msg: string) => void }) {
  const player = usePreviewPlayer()
  const [art, setArt] = useState<string | null>(null)
  const title = s.track?.name ?? s.title
  const artist = s.track?.artists[0]?.name ?? s.artist
  const key = `${s.title}::${s.artist}`
  const isMine = player.key === key
  const cover = s.track ? bestImage(s.track.album.images, 64) : art

  return (
    <li>
      <div className={`track-row ${spotify && !s.keep ? 'dimmed' : ''}`}>
        <button
          className={`cover-play ${isMine ? player.status : ''}`}
          title="Ouvir 30 segundos"
          onClick={async () => {
            const p = await togglePreview(s.title, s.artist)
            if (p?.artwork) setArt(p.artwork)
          }}
        >
          {cover ? <img src={cover} alt="" /> : <span className="cover-ph" />}
          <span className="cover-icon">
            {isMine && player.status === 'loading' ? '…' : isMine && player.status === 'playing' ? '⏸' : isMine && player.status === 'error' ? '✕' : '▶'}
          </span>
          {isMine && player.status === 'playing' && <span className="cover-progress" style={{ width: `${player.progress * 100}%` }} />}
        </button>
        <button
          className="track-info copy-btn"
          title="Copiar nome e artista"
          onClick={async () => {
            if (await copyText(`${title} – ${artist}`)) onCopied(`📋 Copiado: ${title} – ${artist}`)
          }}
        >
          <strong className="ellipsis">{title}</strong>
          <span className="muted ellipsis">
            {s.track ? s.track.artists.map((a) => a.name).join(', ') : spotify ? `${s.artist} · não encontrada no Spotify` : s.artist}
            {isMine && player.status === 'error' && ' · sem excerto'}
          </span>
        </button>
        <a className="icon-btn open-spotify" href={s.track?.external_urls.spotify ?? spotifySearchUrl(s.title, s.artist)} target="_blank" rel="noreferrer" title="Abrir no Spotify">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#1ed760" /><path d="M6.5 9.5c3.6-1.1 7.8-.8 11 1M7 12.6c3-.9 6.4-.6 9.2.9M7.6 15.5c2.4-.6 5-.4 7.2.8" stroke="#000" strokeWidth="1.6" strokeLinecap="round" fill="none" /></svg>
        </a>
        {s.track && (
          <button className={`add-btn ${s.keep ? 'added' : ''}`} title={s.keep ? 'Tirar' : 'Pôr de volta'} onClick={onToggle}>
            {s.keep ? '✓' : '+'}
          </button>
        )}
      </div>
    </li>
  )
}
