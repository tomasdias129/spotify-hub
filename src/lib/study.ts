// Modelo de dados e lógica do módulo de Estudo.
import { getStored, setStored, uid, useStored } from './store'

export interface Subject { id: string; name: string; color: string }
export type ExamType = 'exame' | 'teste' | 'trabalho' | 'apresentação'
export interface Exam {
  id: string
  title: string
  subjectId: string | null
  type: ExamType
  date: string // AAAA-MM-DD
  time?: string // HH:MM
  done: boolean
}
export interface Session { id: string; subjectId: string | null; start: string; minutes: number }
export interface PomodoroSettings { focus: number; short: number; long: number; cyclesBeforeLong: number }
export type TimerMode = 'focus' | 'short' | 'long'
export interface TimerState {
  mode: TimerMode
  endsAt: number | null // a correr: quando acaba (ms)
  remainingMs: number // em pausa: quanto falta
  subjectId: string | null
  cycle: number // pomodoros de foco feitos nesta série
}

export const COLORS = ['#ff7a1a', '#1ed760', '#3d8bfd', '#c264fe', '#ff5c8a', '#ffd23f', '#2dd4bf', '#a3a3a3']

const K = {
  subjects: 'hub.study.subjects',
  exams: 'hub.study.exams',
  sessions: 'hub.study.sessions',
  settings: 'hub.study.settings',
  timer: 'hub.study.timer',
}

const NO_SUBJECTS: Subject[] = []
const NO_EXAMS: Exam[] = []
const NO_SESSIONS: Session[] = []
export const DEFAULT_SETTINGS: PomodoroSettings = { focus: 25, short: 5, long: 15, cyclesBeforeLong: 4 }

export const useSubjects = () => useStored(K.subjects, NO_SUBJECTS)
export const useExams = () => useStored(K.exams, NO_EXAMS)
export const useSessions = () => useStored(K.sessions, NO_SESSIONS)
export const useSettings = () => useStored(K.settings, DEFAULT_SETTINGS)

export function durationOf(mode: TimerMode, s: PomodoroSettings) {
  return (mode === 'focus' ? s.focus : mode === 'short' ? s.short : s.long) * 60_000
}

const DEFAULT_TIMER: TimerState = {
  mode: 'focus',
  endsAt: null,
  remainingMs: DEFAULT_SETTINGS.focus * 60_000,
  subjectId: null,
  cycle: 0,
}
export const useTimer = () => useStored(K.timer, DEFAULT_TIMER)
const getTimer = () => getStored(K.timer, DEFAULT_TIMER)
const setTimer = (t: TimerState) => setStored(K.timer, t, DEFAULT_TIMER)

export function addSession(subjectId: string | null, minutes: number, start: Date) {
  if (minutes < 1) return
  setStored<Session[]>(
    K.sessions,
    (old) => [...old, { id: uid(), subjectId, minutes: Math.round(minutes), start: start.toISOString() }],
    NO_SESSIONS,
  )
}

// ---------- Ações do temporizador ----------

export function remainingOf(t: TimerState, now = Date.now()) {
  return t.endsAt ? Math.max(0, t.endsAt - now) : t.remainingMs
}

export function startTimer() {
  const t = getTimer()
  if (t.endsAt) return
  setTimer({ ...t, endsAt: Date.now() + t.remainingMs })
}

export function pauseTimer() {
  const t = getTimer()
  if (!t.endsAt) return
  setTimer({ ...t, endsAt: null, remainingMs: remainingOf(t) })
}

export function setTimerMode(mode: TimerMode) {
  const t = getTimer()
  const s = getStored(K.settings, DEFAULT_SETTINGS)
  setTimer({ ...t, mode, endsAt: null, remainingMs: durationOf(mode, s) })
}

export function setTimerSubject(subjectId: string | null) {
  setTimer({ ...getTimer(), subjectId })
}

export function resetTimer() {
  setTimerMode(getTimer().mode)
}

// Termina o foco antes do tempo, guardando os minutos já feitos.
export function finishEarly() {
  const t = getTimer()
  const s = getStored(K.settings, DEFAULT_SETTINGS)
  if (t.mode === 'focus') {
    const elapsed = durationOf('focus', s) - remainingOf(t)
    addSession(t.subjectId, elapsed / 60_000, new Date(Date.now() - elapsed))
  }
  setTimer({ ...t, mode: 'focus', endsAt: null, remainingMs: durationOf('focus', s) })
}

// Chamado quando o tempo chega a zero (mesmo que a app tenha estado fechada).
// Devolve o modo que acabou, ou null se nada acabou.
export function checkTimerFinished(now = Date.now()): TimerMode | null {
  const t = getTimer()
  if (!t.endsAt || now < t.endsAt) return null
  const s = getStored(K.settings, DEFAULT_SETTINGS)
  let next: TimerState
  if (t.mode === 'focus') {
    const ms = durationOf('focus', s)
    addSession(t.subjectId, ms / 60_000, new Date(t.endsAt - ms))
    const cycle = t.cycle + 1
    const mode: TimerMode = cycle % s.cyclesBeforeLong === 0 ? 'long' : 'short'
    next = { ...t, mode, cycle, endsAt: null, remainingMs: durationOf(mode, s) }
  } else {
    next = { ...t, mode: 'focus', endsAt: null, remainingMs: durationOf('focus', s) }
  }
  setTimer(next)
  return t.mode
}

// ---------- Datas ----------

export function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function daysUntil(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  const target = new Date(y, m - 1, d).getTime()
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  return Math.round((target - today) / 86_400_000)
}

export function countdownLabel(days: number) {
  if (days < 0) return days === -1 ? 'foi ontem' : `foi há ${-days} dias`
  if (days === 0) return 'é hoje!'
  if (days === 1) return 'amanhã'
  return `faltam ${days} dias`
}

export function urgency(days: number): 'high' | 'mid' | 'low' {
  return days <= 3 ? 'high' : days <= 7 ? 'mid' : 'low'
}

export function formatMinutes(min: number) {
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  if (!h) return `${m} min`
  return m ? `${h}h ${m}min` : `${h}h`
}

export function formatClock(ms: number) {
  const total = Math.ceil(ms / 1000)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

export function formatDate(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('pt-PT', { weekday: 'short', day: 'numeric', month: 'short' })
}

// Minutos estudados por dia (chave AAAA-MM-DD).
export function minutesByDay(sessions: Session[]) {
  const map = new Map<string, number>()
  for (const s of sessions) {
    const k = todayKey(new Date(s.start))
    map.set(k, (map.get(k) ?? 0) + s.minutes)
  }
  return map
}

// Dias seguidos com estudo (conta hoje se já estudaste, senão a partir de ontem).
export function streak(sessions: Session[]) {
  const days = minutesByDay(sessions)
  const d = new Date()
  if (!days.has(todayKey(d))) d.setDate(d.getDate() - 1)
  let n = 0
  while (days.has(todayKey(d))) {
    n++
    d.setDate(d.getDate() - 1)
  }
  return n
}
