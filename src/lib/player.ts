// Estado do leitor partilhado por toda a app (mini-leitor + Pomodoro).
import { useEffect, useSyncExternalStore } from 'react'
import { getTokens } from './auth'
import {
  getDevices,
  getPlayer,
  nextTrack,
  pause,
  play,
  previousTrack,
  SpotifyError,
  transferPlayback,
  type PlayerState,
} from './spotify'
import { useStored, getStored } from './store'

export interface MusicSettings {
  focusPlaylistUri: string | null
  focusPlaylistName: string | null
  autoPlay: boolean // tocar ao começar o foco
  pauseOnBreak: boolean // pausar nas pausas
}
const DEFAULT_MUSIC: MusicSettings = { focusPlaylistUri: null, focusPlaylistName: null, autoPlay: true, pauseOnBreak: true }
export const useMusicSettings = () => useStored('hub.music', DEFAULT_MUSIC)
const getMusicSettings = () => getStored('hub.music', DEFAULT_MUSIC)

interface State { player: PlayerState | null; error: string | null; loaded: boolean }
let state: State = { player: null, error: null, loaded: false }
const subs = new Set<() => void>()
function set(patch: Partial<State>) {
  state = { ...state, ...patch }
  subs.forEach((s) => s())
}

export function usePlayer() {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb)
      return () => subs.delete(cb)
    },
    () => state,
  )
}

export function explainPlayerError(e: unknown): string {
  if (e instanceof SpotifyError) {
    if (e.status === 404) return 'Não há nenhum Spotify aberto. Abre a app do Spotify no iPhone ou no computador e tenta outra vez.'
    if (e.status === 403) return 'Controlar a música precisa de Spotify Premium.'
    return e.message
  }
  return (e as Error).message
}

export async function refreshPlayer() {
  if (!getTokens()) return
  try {
    set({ player: await getPlayer(), error: null, loaded: true })
  } catch (e) {
    set({ error: explainPlayerError(e), loaded: true })
  }
}

// Executa uma ação e atualiza o estado logo a seguir.
export async function playerAction(fn: () => Promise<unknown>) {
  try {
    await fn()
    set({ error: null })
  } catch (e) {
    set({ error: explainPlayerError(e) })
  }
  setTimeout(refreshPlayer, 400)
}

export const togglePlay = () => playerAction(() => (state.player?.is_playing ? pause() : play()))
export const skipNext = () => playerAction(nextTrack)
export const skipPrev = () => playerAction(previousTrack)

// Toca uma playlist; se não houver dispositivo ativo, usa o primeiro disponível.
export async function playContext(contextUri: string) {
  await playerAction(async () => {
    try {
      await play({ contextUri })
    } catch (e) {
      if (!(e instanceof SpotifyError) || e.status !== 404) throw e
      const { devices } = await getDevices()
      const d = devices.find((x) => x.id)
      if (!d?.id) throw e
      await transferPlayback(d.id, false)
      await play({ contextUri, deviceId: d.id })
    }
  })
}

// ---------- Ligação ao Pomodoro ----------

export function onFocusStart() {
  const m = getMusicSettings()
  if (!getTokens() || !m.autoPlay || !m.focusPlaylistUri) return
  // Se já está a tocar a playlist de foco, só continua.
  if (state.player?.context?.uri === m.focusPlaylistUri) {
    if (!state.player.is_playing) void playerAction(() => play())
  } else void playContext(m.focusPlaylistUri)
}

export function onFocusStop() {
  const m = getMusicSettings()
  if (!getTokens() || !m.pauseOnBreak || !m.focusPlaylistUri) return
  // Pergunta ao Spotify o estado atual (a app pode ter acabado de abrir).
  void getPlayer()
    .then((p) => {
      if (p?.is_playing) return playerAction(pause)
    })
    .catch(() => {})
}

// Atualiza o estado a cada 5 s enquanto a app está visível.
export function usePlayerPolling() {
  useEffect(() => {
    if (!getTokens()) return
    void refreshPlayer()
    const id = setInterval(() => document.visibilityState === 'visible' && refreshPlayer(), 5000)
    const onVis = () => document.visibilityState === 'visible' && refreshPlayer()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])
}
