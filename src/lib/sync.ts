// Sincroniza os dados de Estudo com o Supabase (iPhone <-> computador).
import { useSyncExternalStore } from 'react'
import type { Session as AuthSession } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { addInterceptor, getStored, setStored } from './store'
import { mergeLists, mergeValues, stampChanges, type Item, type ListDoc, type ValueDoc } from './syncMerge'

const LIST_KEYS = {
  subjects: 'hub.study.subjects',
  exams: 'hub.study.exams',
  sessions: 'hub.study.sessions',
  decks: 'hub.study.decks',
  cards: 'hub.study.cards',
} as const
const VALUE_KEYS = { settings: 'hub.study.settings', music: 'hub.music' } as const
type RemoteKey = keyof typeof LIST_KEYS | keyof typeof VALUE_KEYS
const META = 'hub.sync.meta' // { deleted: {key: {id: t}}, valueU: {key: t} }

interface Meta { deleted: Record<string, Record<string, number>>; valueU: Record<string, number> }
const emptyMeta: Meta = { deleted: {}, valueU: {} }
const getMeta = () => getStored<Meta>(META, emptyMeta)
const setMeta = (m: Meta) => setStored(META, m, emptyMeta)

let applyingRemote = false

// Regista cada alteração local (datas e apagados) e agenda o envio.
addInterceptor((key, oldValue, next) => {
  if (applyingRemote) return next
  const listName = (Object.keys(LIST_KEYS) as (keyof typeof LIST_KEYS)[]).find((k) => LIST_KEYS[k] === key)
  const valueName = (Object.keys(VALUE_KEYS) as (keyof typeof VALUE_KEYS)[]).find((k) => VALUE_KEYS[k] === key)
  if (!listName && !valueName) return next
  const now = Date.now()
  const meta = getMeta()
  if (listName) {
    const { stamped, removed } = stampChanges((oldValue as Item[]) ?? [], next as Item[], now)
    if (removed.length) {
      const d = { ...(meta.deleted[listName] ?? {}) }
      removed.forEach((id) => (d[id] = now))
      queueMicrotask(() => setMeta({ ...getMeta(), deleted: { ...getMeta().deleted, [listName]: d } }))
    }
    scheduleSync()
    return stamped
  }
  queueMicrotask(() => setMeta({ ...getMeta(), valueU: { ...getMeta().valueU, [valueName!]: now } }))
  scheduleSync()
  return next
})

// ---------- Estado visível na interface ----------

export interface SyncState {
  session: AuthSession | null
  status: 'off' | 'syncing' | 'ok' | 'error'
  lastSync: number | null
  error: string | null
}
let state: SyncState = { session: null, status: 'off', lastSync: null, error: null }
const subs = new Set<() => void>()
function update(patch: Partial<SyncState>) {
  state = { ...state, ...patch }
  subs.forEach((s) => s())
}
export function useSync() {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb)
      return () => subs.delete(cb)
    },
    () => state,
  )
}

// ---------- Sincronizar ----------

function localDoc(name: RemoteKey): ListDoc | ValueDoc {
  if (name in LIST_KEYS) {
    const key = LIST_KEYS[name as keyof typeof LIST_KEYS]
    return { items: getStored<Item[]>(key, []), deleted: getMeta().deleted[name] ?? {} }
  }
  const key = VALUE_KEYS[name as keyof typeof VALUE_KEYS]
  return { value: getStored(key, null), _u: getMeta().valueU[name] ?? 0 }
}

function applyLocal(name: RemoteKey, doc: ListDoc | ValueDoc) {
  applyingRemote = true
  try {
    const meta = getMeta()
    if (name in LIST_KEYS) {
      const d = doc as ListDoc
      setStored(LIST_KEYS[name as keyof typeof LIST_KEYS], d.items, [])
      setMeta({ ...meta, deleted: { ...meta.deleted, [name]: d.deleted } })
    } else {
      const d = doc as ValueDoc
      if (d.value !== null && d.value !== undefined) setStored(VALUE_KEYS[name as keyof typeof VALUE_KEYS], d.value)
      setMeta({ ...meta, valueU: { ...meta.valueU, [name]: d._u } })
    }
  } finally {
    applyingRemote = false
  }
}

let running: Promise<void> | null = null
let again = false

export function syncNow(): Promise<void> {
  if (!state.session) return Promise.resolve()
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    update({ status: 'syncing', error: null })
    try {
      const userId = state.session!.user.id
      const { data, error } = await supabase.from('study_sync').select('key, doc')
      if (error) throw error
      const remote = new Map((data ?? []).map((r) => [r.key as RemoteKey, r.doc]))
      const rows = []
      for (const name of [...Object.keys(LIST_KEYS), ...Object.keys(VALUE_KEYS)] as RemoteKey[]) {
        const local = localDoc(name)
        const r = remote.get(name)
        const merged = !r ? local : name in LIST_KEYS ? mergeLists(local as ListDoc, r as ListDoc) : mergeValues(local as ValueDoc, r as ValueDoc)
        applyLocal(name, merged)
        if (JSON.stringify(merged) !== JSON.stringify(r)) rows.push({ user_id: userId, key: name, doc: merged, updated_at: new Date().toISOString() })
      }
      if (rows.length) {
        const { error: upErr } = await supabase.from('study_sync').upsert(rows)
        if (upErr) throw upErr
      }
      update({ status: 'ok', lastSync: Date.now() })
    } catch (e) {
      update({ status: 'error', error: (e as Error).message ?? String(e) })
    }
  })().finally(() => {
    running = null
    if (again) {
      again = false
      void syncNow()
    }
  })
  return running
}

let timer: number | undefined
function scheduleSync() {
  if (!state.session) return
  clearTimeout(timer)
  timer = window.setTimeout(() => void syncNow(), 1500)
}

// ---------- Arranque ----------

export function initSync() {
  supabase.auth.getSession().then(({ data }) => {
    update({ session: data.session, status: data.session ? 'ok' : 'off' })
    if (data.session) void syncNow()
  })
  supabase.auth.onAuthStateChange((event, session) => {
    update({ session, status: session ? state.status : 'off' })
    if (event === 'SIGNED_IN') void syncNow()
  })
  // Quando voltas à app, vai buscar o que mudou no outro dispositivo.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncNow()
  })
  window.setInterval(() => {
    if (document.visibilityState === 'visible') void syncNow()
  }, 60_000)
}

// ---------- Conta ----------

export async function signUp(email: string, password: string) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${window.location.origin}${import.meta.env.BASE_URL}conta` },
  })
  if (error) throw error
  return { needsConfirmation: !data.session }
}

export async function signIn(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
}

export async function signOut() {
  await supabase.auth.signOut()
}
