// Pequeno cliente da Spotify Web API.
import { getAccessToken, logout } from './auth'

const API = 'https://api.spotify.com/v1'

export class SpotifyError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken()
  const res = await fetch(path.startsWith('http') ? path : API + path, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...init.headers,
    },
  })
  if (res.status === 204) return null as T
  if (res.status === 401) {
    logout()
    window.location.reload()
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new SpotifyError(res.status, body?.error?.message || `Erro ${res.status}`)
  }
  const text = await res.text()
  return (text ? JSON.parse(text) : null) as T
}

// ---------- Tipos (só os campos que usamos) ----------

export interface Image { url: string; width?: number | null; height?: number | null }
export interface User { id: string; display_name: string | null; images: Image[]; product?: string; country?: string }
export interface Artist { id: string; name: string; images?: Image[]; genres?: string[]; external_urls: { spotify: string } }
export interface Album { id: string; name: string; images: Image[]; release_date?: string }
export interface Track {
  id: string
  name: string
  uri: string
  duration_ms: number
  artists: { id: string; name: string }[]
  album: Album
  external_urls: { spotify: string }
}
export interface Playlist {
  id: string
  name: string
  description: string | null
  images: Image[] | null
  owner: { id: string; display_name: string | null }
  public: boolean | null
  // O Spotify mudou "tracks" para "items" em 2026; aceitamos os dois.
  tracks?: { total: number }
  items?: { total: number }
  external_urls: { spotify: string }
}
export interface Paging<T> { items: T[]; next: string | null; total: number }

export type TimeRange = 'short_term' | 'medium_term' | 'long_term'

// ---------- Endpoints ----------

export const getMe = () => api<User>('/me')

export const getCurrentlyPlaying = () =>
  api<{ is_playing: boolean; progress_ms: number; item: Track | null } | null>('/me/player/currently-playing')

export const getRecentlyPlayed = (limit = 20) =>
  withSmallerLimit<{ items: { track: Track; played_at: string }[] }>((l) => `/me/player/recently-played?limit=${l}`, limit)

// Se o Spotify recusar um limite grande (regras de 2026), tentamos um menor.
async function withSmallerLimit<T>(make: (limit: number) => string, limit: number) {
  try {
    return await api<T>(make(limit))
  } catch (e) {
    if (e instanceof SpotifyError && e.status === 400 && limit > 10) return api<T>(make(10))
    throw e
  }
}

export const getTopArtists = (range: TimeRange = 'short_term', limit = 10) =>
  withSmallerLimit<Paging<Artist>>((l) => `/me/top/artists?time_range=${range}&limit=${l}`, limit)

export const getTopTracks = (range: TimeRange = 'short_term', limit = 10) =>
  withSmallerLimit<Paging<Track>>((l) => `/me/top/tracks?time_range=${range}&limit=${l}`, limit)

export const getMyPlaylists = (limit = 50) => api<Paging<Playlist>>(`/me/playlists?limit=${limit}`)

// ---------- Utilitários ----------

export const playlistTotal = (p: Playlist) => p.items?.total ?? p.tracks?.total ?? 0

export function bestImage(images: Image[] | null | undefined, min = 0): string | undefined {
  if (!images?.length) return undefined
  const sorted = [...images].sort((a, b) => (a.width ?? 0) - (b.width ?? 0))
  return (sorted.find((i) => (i.width ?? 640) >= min) ?? sorted[sorted.length - 1]).url
}

export function formatDuration(ms: number) {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function timeAgo(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000
  if (diff < 60) return 'agora'
  if (diff < 3600) return `há ${Math.floor(diff / 60)} min`
  if (diff < 86400) return `há ${Math.floor(diff / 3600)} h`
  return `há ${Math.floor(diff / 86400)} d`
}

// ---------- Playlists (Fase 2) ----------
// Em 2026 o Spotify renomeou /tracks -> /items (e "track" -> "item") e depois
// reverteu parte disso. Para funcionar nos dois casos, tentamos o endereço
// novo e, se o Spotify disser que não existe, usamos o antigo.

const FALLBACK_STATUSES = new Set([400, 404, 405, 410])

async function withFallback<T>(attempts: [string, RequestInit?][]): Promise<T> {
  let lastError: unknown
  for (const [path, init] of attempts) {
    try {
      return await api<T>(path, init)
    } catch (e) {
      lastError = e
      if (!(e instanceof SpotifyError) || !FALLBACK_STATUSES.has(e.status)) throw e
    }
  }
  throw lastError
}

export interface PlaylistItem {
  added_at: string
  item?: Track | null
  track?: Track | null
}
export const itemTrack = (i: PlaylistItem) => i.item ?? i.track ?? null

async function getAll<T>(first: Paging<T>): Promise<T[]> {
  const all = [...first.items]
  let next = first.next
  while (next) {
    const page = await api<Paging<T>>(next)
    all.push(...page.items)
    next = page.next
  }
  return all
}

export async function getAllMyPlaylists() {
  return getAll(await getMyPlaylists(50))
}

export const getPlaylist = (id: string) =>
  api<Playlist & { snapshot_id: string; collaborative: boolean }>(
    `/playlists/${id}?fields=id,name,description,images,owner(id,display_name),public,collaborative,snapshot_id,external_urls,tracks(total),items(total)`,
  )

export async function getPlaylistItems(id: string): Promise<PlaylistItem[]> {
  const first = await withFallback<Paging<PlaylistItem>>([
    [`/playlists/${id}/items?limit=50`],
    [`/playlists/${id}/tracks?limit=50`],
  ])
  return getAll(first)
}

export async function createPlaylist(userId: string, name: string, description: string, isPublic: boolean) {
  const body = JSON.stringify({ name, description, public: isPublic })
  return withFallback<Playlist>([
    ['/me/playlists', { method: 'POST', body }],
    [`/users/${encodeURIComponent(userId)}/playlists`, { method: 'POST', body }],
  ])
}

export const updatePlaylistDetails = (id: string, details: { name?: string; description?: string; public?: boolean }) =>
  api<null>(`/playlists/${id}`, { method: 'PUT', body: JSON.stringify(details) })

// Adiciona até 100 músicas de cada vez.
export async function addToPlaylist(id: string, uris: string[], position?: number) {
  for (let i = 0; i < uris.length; i += 100) {
    const chunk = uris.slice(i, i + 100)
    const body = JSON.stringify(position === undefined ? { uris: chunk } : { uris: chunk, position: position + i })
    await withFallback([
      [`/playlists/${id}/items`, { method: 'POST', body }],
      [`/playlists/${id}/tracks`, { method: 'POST', body }],
    ])
  }
}

export async function removeFromPlaylist(id: string, uris: string[]) {
  for (let i = 0; i < uris.length; i += 100) {
    const list = uris.slice(i, i + 100).map((uri) => ({ uri }))
    await withFallback([
      [`/playlists/${id}/items`, { method: 'DELETE', body: JSON.stringify({ items: list }) }],
      [`/playlists/${id}/tracks`, { method: 'DELETE', body: JSON.stringify({ tracks: list }) }],
    ])
  }
}

// Move a música na posição "from" para ficar antes de "insertBefore".
export async function reorderPlaylist(id: string, from: number, insertBefore: number) {
  const body = JSON.stringify({ range_start: from, insert_before: insertBefore, range_length: 1 })
  return withFallback<{ snapshot_id: string }>([
    [`/playlists/${id}/items`, { method: 'PUT', body }],
    [`/playlists/${id}/tracks`, { method: 'PUT', body }],
  ])
}

// No Spotify não se "apaga" uma playlist: deixa-se de a seguir.
export async function unfollowPlaylist(id: string) {
  return withFallback([
    [`/me/library?uris=${encodeURIComponent(`spotify:playlist:${id}`)}`, { method: 'DELETE' }],
    [`/playlists/${id}/followers`, { method: 'DELETE' }],
  ])
}

export const searchTracks = (q: string) =>
  api<{ tracks: Paging<Track> }>(`/search?type=track&limit=10&q=${encodeURIComponent(q)}`)

// O perfil quase não muda: guardamos o pedido para não o repetir.
let mePromise: Promise<User> | null = null
export function getMeCached() {
  mePromise ??= getMe().catch((e) => {
    mePromise = null
    throw e
  })
  return mePromise
}

// Substitui TODAS as músicas de uma playlist (usado para ordenar e limpar).
// O Spotify só aceita 100 de cada vez: a 1ª chamada substitui, as outras acrescentam.
export async function replacePlaylistItems(id: string, uris: string[]) {
  const first = JSON.stringify({ uris: uris.slice(0, 100) })
  await withFallback([
    [`/playlists/${id}/items`, { method: 'PUT', body: first }],
    [`/playlists/${id}/tracks`, { method: 'PUT', body: first }],
  ])
  if (uris.length > 100) await addToPlaylist(id, uris.slice(100))
}

// ---------- Leitor (precisa de Spotify Premium) ----------

export interface Device { id: string | null; name: string; type: string; is_active: boolean; volume_percent: number | null }
export interface PlayerState {
  device: Device
  is_playing: boolean
  progress_ms: number | null
  shuffle_state: boolean
  item: Track | null
  context: { uri: string } | null
}

export const getPlayer = () => api<PlayerState | null>('/me/player')
export const getDevices = () => api<{ devices: Device[] }>('/me/player/devices')
const q = (deviceId?: string | null) => (deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : '')
export const play = (opts: { contextUri?: string; deviceId?: string | null } = {}) =>
  api<null>(`/me/player/play${q(opts.deviceId)}`, {
    method: 'PUT',
    body: JSON.stringify(opts.contextUri ? { context_uri: opts.contextUri } : {}),
  })
export const pause = () => api<null>('/me/player/pause', { method: 'PUT' })
export const nextTrack = () => api<null>('/me/player/next', { method: 'POST' })
export const previousTrack = () => api<null>('/me/player/previous', { method: 'POST' })
export const transferPlayback = (deviceId: string, startPlaying = true) =>
  api<null>('/me/player', { method: 'PUT', body: JSON.stringify({ device_ids: [deviceId], play: startPlaying }) })
export const setShuffle = (state: boolean) => api<null>(`/me/player/shuffle?state=${state}`, { method: 'PUT' })
export const setVolume = (v: number) => api<null>(`/me/player/volume?volume_percent=${Math.round(v)}`, { method: 'PUT' })
