// Guarda dados no próprio dispositivo (localStorage) e mantém todos os
// componentes sincronizados. Mais tarde podemos sincronizar com a nuvem.
import { useCallback, useSyncExternalStore } from 'react'

const listeners = new Map<string, Set<() => void>>()

// Permite à sincronização "ver" cada alteração (e marcar datas/apagados).
type Interceptor = (key: string, oldValue: unknown, next: unknown) => unknown
const interceptors: Interceptor[] = []
export function addInterceptor(fn: Interceptor) {
  interceptors.push(fn)
}
const cache = new Map<string, unknown>()

function read<T>(key: string, fallback: T): T {
  if (cache.has(key)) return cache.get(key) as T
  let value = fallback
  try {
    const raw = localStorage.getItem(key)
    if (raw) value = JSON.parse(raw) as T
  } catch {
    /* sem storage: usamos o valor por defeito */
  }
  cache.set(key, value)
  return value
}

export function getStored<T>(key: string, fallback: T): T {
  return read(key, fallback)
}

export function setStored<T>(key: string, value: T | ((old: T) => T), fallback?: T) {
  const old = read(key, fallback as T)
  let next = typeof value === 'function' ? (value as (o: T) => T)(old) : value
  for (const fn of interceptors) next = fn(key, old, next) as T
  cache.set(key, next)
  try {
    localStorage.setItem(key, JSON.stringify(next))
  } catch {
    /* ignorar */
  }
  listeners.get(key)?.forEach((l) => l())
}

export function useStored<T>(key: string, fallback: T) {
  const subscribe = useCallback(
    (cb: () => void) => {
      if (!listeners.has(key)) listeners.set(key, new Set())
      listeners.get(key)!.add(cb)
      return () => listeners.get(key)!.delete(cb)
    },
    [key],
  )
  const value = useSyncExternalStore(subscribe, () => read(key, fallback))
  const set = useCallback((v: T | ((old: T) => T)) => setStored(key, v, fallback), [key, fallback])
  return [value, set] as const
}

export const uid = () =>
  typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Math.random().toString(36).slice(2)
