import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  addToPlaylist,
  bestImage,
  createPlaylist,
  getAllMyPlaylists,
  getMeCached,
  getPlaylistItems,
  getRecentlyPlayed,
  getTopTracks,
  itemTrack,
  replacePlaylistItems,
  type Playlist,
  type TimeRange,
  type Track,
  type User,
} from '../lib/spotify'
import { dedupe, findDuplicates, groupByArtist, sortEntries, SORTS, type Entry, type SortKey } from '../lib/playlistTools'
import { getTokens } from '../lib/auth'
import { useAsync } from '../lib/useAsync'
import ErrorBox from '../components/ErrorBox'
import ConnectSpotify from '../components/ConnectSpotify'

async function loadEntries(id: string): Promise<Entry[]> {
  const items = await getPlaylistItems(id)
  return items
    .map((i) => ({ track: itemTrack(i), addedAt: i.added_at ?? '' }))
    .filter((e): e is Entry => !!e.track && !!e.track.uri && !e.track.uri.startsWith('spotify:local'))
}

const month = () => new Date().toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' })

type ToolId = 'merge' | 'dedupe' | 'sort' | 'split' | 'top' | 'recent'
const TOOLS: { id: ToolId; icon: string; title: string; desc: string }[] = [
  { id: 'top', icon: '🏆', title: 'Top do mês', desc: 'Cria uma playlist com as tuas músicas mais ouvidas.' },
  { id: 'merge', icon: '🔗', title: 'Juntar playlists', desc: 'Junta várias playlists numa nova.' },
  { id: 'dedupe', icon: '🧹', title: 'Remover duplicados', desc: 'Encontra músicas repetidas e limpa-as.' },
  { id: 'sort', icon: '↕️', title: 'Ordenar', desc: 'Por artista, ano, nome, data, duração ou aleatório.' },
  { id: 'split', icon: '✂️', title: 'Dividir por artista', desc: 'Cria uma playlist para cada artista.' },
  { id: 'recent', icon: '🕒', title: 'Guardar recentes', desc: 'Guarda o que ouviste ultimamente numa playlist.' },
]

export default function PlaylistTools() {
  if (!getTokens())
    return (
      <div className="page">
        <h1>Ferramentas</h1>
        <ConnectSpotify text="Para usares as ferramentas de playlists." />
      </div>
    )
  return <ToolsInner />
}

function ToolsInner() {
  const [tool, setTool] = useState<ToolId | null>(null)
  const data = useAsync(async () => {
    const [me, playlists] = await Promise.all([getMeCached(), getAllMyPlaylists()])
    return { me, playlists: playlists.filter(Boolean) }
  })
  const current = TOOLS.find((t) => t.id === tool)

  return (
    <div className="page">
      <Link to="/playlists" className="back">← Playlists</Link>
      <h1>{current ? `${current.icon} ${current.title}` : '🛠️ Ferramentas'}</h1>
      {!current ? (
        <div className="tool-grid">
          <Link to="/playlists/ia" className="card tool-card">
            <span className="tool-icon">🤖</span>
            <strong>Playlist com IA</strong>
            <span className="muted small">Descreve o que queres ouvir e a IA escolhe.</span>
          </Link>
          {TOOLS.map((t) => (
            <button key={t.id} className="card tool-card" onClick={() => setTool(t.id)}>
              <span className="tool-icon">{t.icon}</span>
              <strong>{t.title}</strong>
              <span className="muted small">{t.desc}</span>
            </button>
          ))}
        </div>
      ) : (
        <>
          <button className="link-btn" onClick={() => setTool(null)}>← Todas as ferramentas</button>
          {data.error ? (
            <ErrorBox error={data.error} onRetry={data.reload} />
          ) : !data.data ? (
            <p className="muted">A carregar…</p>
          ) : (
            <div className="card tool-panel">
              {tool === 'top' && <TopTool me={data.data.me} />}
              {tool === 'merge' && <MergeTool me={data.data.me} playlists={data.data.playlists} />}
              {tool === 'dedupe' && <DedupeTool playlists={own(data.data)} />}
              {tool === 'sort' && <SortTool me={data.data.me} playlists={own(data.data)} />}
              {tool === 'split' && <SplitTool me={data.data.me} playlists={data.data.playlists} />}
              {tool === 'recent' && <RecentTool me={data.data.me} />}
            </div>
          )}
        </>
      )}
    </div>
  )
}

const own = (d: { me: User; playlists: Playlist[] }) => d.playlists.filter((p) => p.owner.id === d.me.id)

// ---------- Componentes partilhados ----------

function PlaylistSelect({ playlists, value, onChange, label = 'Playlist' }: { playlists: Playlist[]; value: string; onChange: (id: string) => void; label?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Escolhe…</option>
        {playlists.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
    </label>
  )
}

// Estado comum: a correr, erro, mensagem de sucesso com link.
function useRunner() {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [done, setDone] = useState<{ text: string; links?: { id: string; name: string }[] } | null>(null)
  async function run(label: string, fn: () => Promise<typeof done>) {
    setBusy(label)
    setError(null)
    setDone(null)
    try {
      setDone(await fn())
    } catch (e) {
      setError(e as Error)
    }
    setBusy(null)
  }
  const status = (
    <>
      {busy && <p className="muted">⏳ {busy}</p>}
      {error && <ErrorBox error={error} />}
      {done && (
        <div className="success">
          <strong>✅ {done.text}</strong>
          {done.links?.map((l) => (
            <Link key={l.id} to={`/playlists/${l.id}`}>Abrir “{l.name}” →</Link>
          ))}
        </div>
      )}
    </>
  )
  return { busy, run, status }
}

async function makePlaylistWith(me: User, name: string, description: string, uris: string[]) {
  const p = await createPlaylist(me.id, name, description, false)
  if (uris.length) await addToPlaylist(p.id, uris)
  return { id: p.id, name }
}

// ---------- Ferramentas ----------

function TopTool({ me }: { me: User }) {
  const [range, setRange] = useState<TimeRange>('short_term')
  const [count, setCount] = useState(25)
  const { busy, run, status } = useRunner()
  const labels: Record<TimeRange, string> = { short_term: '4 semanas', medium_term: '6 meses', long_term: 'Sempre' }
  return (
    <>
      <div className="form-grid">
        <label className="field">
          <span>Período</span>
          <select value={range} onChange={(e) => setRange(e.target.value as TimeRange)}>
            <option value="short_term">Últimas 4 semanas</option>
            <option value="medium_term">Últimos 6 meses</option>
            <option value="long_term">Desde sempre</option>
          </select>
        </label>
        <label className="field">
          <span>Número de músicas</span>
          <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
            {[10, 25, 50].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </div>
      <button
        className="btn btn-spotify-sm"
        disabled={!!busy}
        onClick={() =>
          run('A criar a playlist…', async () => {
            const top = await getTopTracks(range, count)
            const name = range === 'short_term' ? `Top de ${month()}` : `O meu top – ${labels[range]}`
            const link = await makePlaylistWith(me, name, 'As minhas músicas mais ouvidas. Criada pela Hub.', top.items.map((t) => t.uri))
            return { text: `Criada com ${top.items.length} músicas.`, links: [link] }
          })
        }
      >
        Criar playlist
      </button>
      {status}
    </>
  )
}

function MergeTool({ me, playlists }: { me: User; playlists: Playlist[] }) {
  const [selected, setSelected] = useState<string[]>([])
  const [name, setName] = useState('')
  const [removeDups, setRemoveDups] = useState(true)
  const { busy, run, status } = useRunner()
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  const names = selected.map((id) => playlists.find((p) => p.id === id)?.name).filter(Boolean)

  return (
    <>
      <p className="muted small">Escolhe 2 ou mais playlists (por ordem: as músicas ficam por essa ordem).</p>
      <div className="pick-list">
        {playlists.map((p) => {
          const n = selected.indexOf(p.id)
          return (
            <button key={p.id} className={`pick ${n >= 0 ? 'on' : ''}`} onClick={() => toggle(p.id)}>
              {bestImage(p.images, 64) ? <img src={bestImage(p.images, 64)} alt="" /> : <span className="pick-ph">🎵</span>}
              <span className="ellipsis">{p.name}</span>
              <span className="pick-n">{n >= 0 ? n + 1 : ''}</span>
            </button>
          )
        })}
      </div>
      <label className="field">
        <span>Nome da nova playlist</span>
        <input placeholder={names.join(' + ') || 'ex.: Mix'} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="toggle">
        <input type="checkbox" checked={removeDups} onChange={(e) => setRemoveDups(e.target.checked)} />
        <span>Não repetir músicas</span>
      </label>
      <button
        className="btn btn-spotify-sm"
        disabled={!!busy || selected.length < 2}
        onClick={() =>
          run('A ler as playlists e a juntar…', async () => {
            let all: Entry[] = []
            for (const id of selected) all = all.concat(await loadEntries(id))
            if (removeDups) all = dedupe(all)
            const finalName = name.trim() || names.join(' + ')
            const link = await makePlaylistWith(me, finalName, `Junção de: ${names.join(', ')}. Criada pela Hub.`, all.map((e) => e.track.uri))
            return { text: `“${finalName}” criada com ${all.length} músicas.`, links: [link] }
          })
        }
      >
        Juntar {selected.length >= 2 ? `${selected.length} playlists` : ''}
      </button>
      {status}
    </>
  )
}

function DedupeTool({ playlists }: { playlists: Playlist[] }) {
  const [id, setId] = useState('')
  const [entries, setEntries] = useState<Entry[] | null>(null)
  const { busy, run, status } = useRunner()
  const dups = entries ? findDuplicates(entries) : []

  return (
    <>
      <PlaylistSelect
        playlists={playlists}
        value={id}
        onChange={(v) => {
          setId(v)
          setEntries(null)
          if (v) run('A procurar duplicados…', async () => { setEntries(await loadEntries(v)); return null })
        }}
      />
      {entries && (
        dups.length === 0 ? (
          <p>🎉 Nenhum duplicado em {entries.length} músicas.</p>
        ) : (
          <>
            <p><strong>{dups.length}</strong> {dups.length === 1 ? 'música repetida' : 'músicas repetidas'}:</p>
            <ul className="mini-list">
              {dups.map((d) => (
                <li key={d.index}>
                  <img src={bestImage(d.entry.track.album.images, 64)} alt="" />
                  <span className="ellipsis">
                    {d.entry.track.name} <span className="muted">· {d.entry.track.artists[0]?.name}</span>
                  </span>
                  <span className="muted small">#{d.index + 1} (igual à #{d.firstIndex + 1})</span>
                </li>
              ))}
            </ul>
            <p className="muted small">Fica a primeira de cada uma. Nota: o Spotify reinicia a “data em que adicionaste” das músicas.</p>
            <button
              className="btn btn-primary"
              disabled={!!busy}
              onClick={() =>
                run('A limpar…', async () => {
                  const clean = dedupe(entries)
                  await replacePlaylistItems(id, clean.map((e) => e.track.uri))
                  setEntries(clean)
                  return { text: `Removidos ${dups.length} duplicados.`, links: [{ id, name: playlists.find((p) => p.id === id)!.name }] }
                })
              }
            >
              Remover {dups.length} duplicados
            </button>
          </>
        )
      )}
      {status}
    </>
  )
}

function SortTool({ me, playlists }: { me: User; playlists: Playlist[] }) {
  const [id, setId] = useState('')
  const [key, setKey] = useState<SortKey>('artist')
  const { busy, run, status } = useRunner()
  const pl = playlists.find((p) => p.id === id)
  const label = SORTS.find((s) => s.id === key)!.label

  return (
    <>
      <PlaylistSelect playlists={playlists} value={id} onChange={setId} />
      <label className="field">
        <span>Ordenar por</span>
        <select value={key} onChange={(e) => setKey(e.target.value as SortKey)}>
          {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </label>
      <p className="muted small">Podes ordenar a própria playlist ou criar uma cópia ordenada (a original fica igual).</p>
      <div className="form-buttons">
        <button
          className="btn btn-primary"
          disabled={!!busy || !pl}
          onClick={() =>
            confirm(`Reordenar “${pl!.name}” por ${label.toLowerCase()}?`) &&
            run('A ordenar…', async () => {
              const sorted = sortEntries(await loadEntries(id), key)
              await replacePlaylistItems(id, sorted.map((e) => e.track.uri))
              return { text: `“${pl!.name}” ordenada.`, links: [{ id, name: pl!.name }] }
            })
          }
        >
          Ordenar esta playlist
        </button>
        <button
          className="btn"
          disabled={!!busy || !pl}
          onClick={() =>
            run('A criar cópia ordenada…', async () => {
              const sorted = sortEntries(await loadEntries(id), key)
              const link = await makePlaylistWith(me, `${pl!.name} (ordenada)`, `${pl!.name} ordenada por ${label.toLowerCase()}. Criada pela Hub.`, sorted.map((e) => e.track.uri))
              return { text: 'Cópia criada.', links: [link] }
            })
          }
        >
          Criar cópia ordenada
        </button>
      </div>
      {status}
    </>
  )
}

function SplitTool({ me, playlists }: { me: User; playlists: Playlist[] }) {
  const [id, setId] = useState('')
  const [entries, setEntries] = useState<Entry[] | null>(null)
  const [min, setMin] = useState(3)
  const [chosen, setChosen] = useState<Set<string>>(new Set())
  const { busy, run, status } = useRunner()
  const pl = playlists.find((p) => p.id === id)
  const groups = entries ? groupByArtist(entries, min) : []

  return (
    <>
      <PlaylistSelect
        playlists={playlists}
        value={id}
        onChange={(v) => {
          setId(v)
          setEntries(null)
          if (v)
            run('A ler a playlist…', async () => {
              const e = await loadEntries(v)
              setEntries(e)
              setChosen(new Set(groupByArtist(e, min).map(([a]) => a)))
              return null
            })
        }}
      />
      {entries && (
        <>
          <label className="field">
            <span>Mínimo de músicas por artista</span>
            <select
              value={min}
              onChange={(e) => {
                const m = Number(e.target.value)
                setMin(m)
                setChosen(new Set(groupByArtist(entries, m).map(([a]) => a)))
              }}
            >
              {[1, 2, 3, 5, 10].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          {groups.length === 0 ? (
            <p className="muted">Nenhum artista com {min} ou mais músicas.</p>
          ) : (
            <div className="pick-list">
              {groups.map(([artist, list]) => (
                <button
                  key={artist}
                  className={`pick ${chosen.has(artist) ? 'on' : ''}`}
                  onClick={() => setChosen((s) => { const n = new Set(s); if (n.has(artist)) n.delete(artist); else n.add(artist); return n })}
                >
                  <img src={bestImage(list[0].track.album.images, 64)} alt="" />
                  <span className="ellipsis">{artist}</span>
                  <span className="muted small">{list.length}</span>
                </button>
              ))}
            </div>
          )}
          <button
            className="btn btn-spotify-sm"
            disabled={!!busy || chosen.size === 0}
            onClick={() =>
              run(`A criar ${chosen.size} playlists…`, async () => {
                const links = []
                for (const [artist, list] of groups.filter(([a]) => chosen.has(a))) {
                  links.push(await makePlaylistWith(me, `${pl!.name} – ${artist}`, `Músicas de ${artist} em “${pl!.name}”. Criada pela Hub.`, list.map((e) => e.track.uri)))
                }
                return { text: `Criadas ${links.length} playlists.`, links }
              })
            }
          >
            Criar {chosen.size} {chosen.size === 1 ? 'playlist' : 'playlists'}
          </button>
        </>
      )}
      {status}
    </>
  )
}

function RecentTool({ me }: { me: User }) {
  const { busy, run, status } = useRunner()
  return (
    <>
      <p className="muted">Cria uma playlist com as últimas músicas que ouviste (sem repetidas). O Spotify só guarda as últimas 50.</p>
      <button
        className="btn btn-spotify-sm"
        disabled={!!busy}
        onClick={() =>
          run('A criar…', async () => {
            const r = await getRecentlyPlayed(50)
            const seen = new Set<string>()
            const tracks: Track[] = []
            for (const { track } of r.items) if (!seen.has(track.id)) { seen.add(track.id); tracks.push(track) }
            const date = new Date().toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' })
            const link = await makePlaylistWith(me, `Ouvidas recentemente (${date})`, 'Criada pela Hub.', tracks.map((t) => t.uri))
            return { text: `Criada com ${tracks.length} músicas.`, links: [link] }
          })
        }
      >
        Guardar recentes numa playlist
      </button>
      {status}
    </>
  )
}
