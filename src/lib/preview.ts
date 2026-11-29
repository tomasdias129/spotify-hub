// Excertos de 30 s das músicas, grátis, através da pesquisa do iTunes (Apple).
// Não precisa de conta nem de Spotify Premium.
// Usamos JSONP (um <script>) porque funciona em qualquer browser sem problemas de CORS.
import { useSyncExternalStore } from 'react'

export interface Preview { previewUrl: string; artwork: string | null; trackName: string; artistName: string }

const cache = new Map<string, Preview | null>()
let counter = 0

function jsonp<T>(url: string, timeoutMs = 8000): Promise<T> {
  return new Promise((resolve, reject) => {
    const cb = `__itunes_cb_${Date.now()}_${counter++}`
    const script = document.createElement('script')
    const w = window as unknown as Record<string, unknown>
    const cleanup = () => {
      delete w[cb]
      script.remove()
      clearTimeout(timer)
    }
    const timer = setTimeout(() => {
      cleanup()
      reject(new Error('timeout'))
    }, timeoutMs)
    w[cb] = (data: T) => {
      cleanup()
      resolve(data)
    }
    script.onerror = () => {
      cleanup()
      reject(new Error('erro de rede'))
    }
    script.src = `${url}&callback=${cb}`
    document.head.appendChild(script)
  })
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').trim()

export async function findPreview(title: string, artist: string): Promise<Preview | null> {
  const key = `${title}::${artist}`
  if (cache.has(key)) return cache.get(key)!
  const term = encodeURIComponent(`${title} ${artist}`)
  const data = await jsonp<{ results: { trackName: string; artistName: string; previewUrl?: string; artworkUrl100?: string }[] }>(
    `https://itunes.apple.com/search?term=${term}&entity=song&limit=8&country=PT`,
  )
  const a = norm(artist)
  const t = norm(title)
  const withPreview = data.results.filter((r) => r.previewUrl)
  const best =
    withPreview.find((r) => norm(r.artistName).includes(a.split(' ')[0]) && norm(r.trackName).includes(t.split(' ')[0])) ??
    withPreview.find((r) => norm(r.artistName).includes(a.split(' ')[0])) ??
    withPreview[0]
  const result = best
    ? {
        previewUrl: best.previewUrl!,
        artwork: best.artworkUrl100?.replace('100x100', '300x300') ?? null,
        trackName: best.trackName,
        artistName: best.artistName,
      }
    : null
  cache.set(key, result)
  return result
}

// ---------- Leitor de excertos (só toca um de cada vez) ----------

interface State { key: string | null; status: 'idle' | 'loading' | 'playing' | 'error'; progress: number }
let state: State = { key: null, status: 'idle', progress: 0 }
const subs = new Set<() => void>()
const set = (p: Partial<State>) => {
  state = { ...state, ...p }
  subs.forEach((s) => s())
}
export const usePreviewPlayer = () =>
  useSyncExternalStore(
    (cb) => {
      subs.add(cb)
      return () => subs.delete(cb)
    },
    () => state,
  )

let audio: HTMLAudioElement | null = null
function getAudio() {
  if (!audio) {
    audio = new Audio()
    audio.addEventListener('timeupdate', () => audio && set({ progress: audio.duration ? audio.currentTime / audio.duration : 0 }))
    audio.addEventListener('ended', () => set({ status: 'idle', key: null, progress: 0 }))
  }
  return audio
}

export function stopPreview() {
  audio?.pause()
  set({ status: 'idle', key: null, progress: 0 })
}

export async function togglePreview(title: string, artist: string): Promise<Preview | null> {
  const key = `${title}::${artist}`
  const a = getAudio()
  if (state.key === key && state.status === 'playing') {
    stopPreview()
    return cache.get(key) ?? null
  }
  a.pause()
  set({ key, status: 'loading', progress: 0 })
  try {
    const p = await findPreview(title, artist)
    if (state.key !== key) return p // entretanto carregaste noutra
    if (!p) {
      set({ status: 'error' })
      return null
    }
    a.src = p.previewUrl
    await a.play()
    set({ status: 'playing' })
    return p
  } catch {
    if (state.key === key) set({ status: 'error' })
    return null
  }
}

// ---------- Copiar ----------

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Alternativa para browsers antigos.
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  }
}

export const spotifySearchUrl = (title: string, artist: string) =>
  `https://open.spotify.com/search/${encodeURIComponent(`${title} ${artist}`)}`
