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
  api<{ items: { track: Track; played_at: string }[] }>(`/me/player/recently-played?limit=${limit}`)

export const getTopArtists = (range: TimeRange = 'short_term', limit = 10) =>
  api<Paging<Artist>>(`/me/top/artists?time_range=${range}&limit=${limit}`)

export const getTopTracks = (range: TimeRange = 'short_term', limit = 10) =>
  api<Paging<Track>>(`/me/top/tracks?time_range=${range}&limit=${limit}`)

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
