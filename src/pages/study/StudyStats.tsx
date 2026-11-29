import { useState } from 'react'
import {
  addSession,
  formatMinutes,
  minutesByDay,
  streak,
  todayKey,
  useSessions,
  useSubjects,
} from '../../lib/study'

function startOfWeek(d = new Date()) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7)) // segunda-feira
  return x
}

export default function StudyStats() {
  const [sessions, setSessions] = useSessions()
  const [subjects] = useSubjects()
  const [manual, setManual] = useState({ minutes: '', subjectId: '' })
  const byDay = minutesByDay(sessions)
  const today = byDay.get(todayKey()) ?? 0
  const weekStart = startOfWeek()
  const weekSessions = sessions.filter((s) => new Date(s.start) >= weekStart)
  const week = weekSessions.reduce((a, s) => a + s.minutes, 0)
  const total = sessions.reduce((a, s) => a + s.minutes, 0)

  // Últimos 14 dias para o gráfico
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - (13 - i))
    return { date: d, minutes: byDay.get(todayKey(d)) ?? 0 }
  })
  const max = Math.max(60, ...days.map((d) => d.minutes))

  // Por disciplina, esta semana
  const perSubject = new Map<string | null, number>()
  for (const s of weekSessions) perSubject.set(s.subjectId, (perSubject.get(s.subjectId) ?? 0) + s.minutes)
  const subjectRows = [...perSubject.entries()]
    .map(([id, minutes]) => {
      const sub = subjects.find((s) => s.id === id)
      return { name: sub?.name ?? 'Sem disciplina', color: sub?.color ?? 'var(--muted)', minutes }
    })
    .sort((a, b) => b.minutes - a.minutes)
  const maxSubject = Math.max(1, ...subjectRows.map((r) => r.minutes))

  const recent = [...sessions].sort((a, b) => b.start.localeCompare(a.start)).slice(0, 10)

  return (
    <div>
      <div className="stat-grid">
        <div className="stat">
          <span className="stat-value">{formatMinutes(today)}</span>
          <span className="muted small">hoje</span>
        </div>
        <div className="stat">
          <span className="stat-value">{formatMinutes(week)}</span>
          <span className="muted small">esta semana</span>
        </div>
        <div className="stat">
          <span className="stat-value">{streak(sessions)} 🔥</span>
          <span className="muted small">dias seguidos</span>
        </div>
        <div className="stat">
          <span className="stat-value">{formatMinutes(total)}</span>
          <span className="muted small">no total</span>
        </div>
      </div>

      <h2>Últimos 14 dias</h2>
      <div className="card bar-chart">
        {days.map(({ date, minutes }) => (
          <div key={date.toISOString()} className="bar-col" title={`${date.toLocaleDateString('pt-PT')}: ${formatMinutes(minutes)}`}>
            <span className="bar-value">{minutes ? Math.round(minutes) : ''}</span>
            <div className="bar" style={{ height: `${(minutes / max) * 100}%` }} />
            <span className={`bar-label ${todayKey(date) === todayKey() ? 'today' : ''}`}>
              {date.toLocaleDateString('pt-PT', { weekday: 'narrow' })}
            </span>
          </div>
        ))}
      </div>

      <h2>Esta semana por disciplina</h2>
      {subjectRows.length ? (
        <div className="card hbars">
          {subjectRows.map((r) => (
            <div key={r.name} className="hbar-row">
              <span className="ellipsis">{r.name}</span>
              <div className="hbar-track">
                <div className="hbar" style={{ width: `${(r.minutes / maxSubject) * 100}%`, background: r.color }} />
              </div>
              <span className="muted small">{formatMinutes(r.minutes)}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted">Ainda não estudaste esta semana. Começa um Pomodoro! 🍅</p>
      )}

      <h2>Sessões recentes</h2>
      <form
        className="manual-form"
        onSubmit={(e) => {
          e.preventDefault()
          const m = Number(manual.minutes)
          if (m > 0) {
            addSession(manual.subjectId || null, m, new Date(Date.now() - m * 60_000))
            setManual({ minutes: '', subjectId: manual.subjectId })
          }
        }}
      >
        <input
          type="number"
          min={1}
          placeholder="Minutos"
          value={manual.minutes}
          onChange={(e) => setManual({ ...manual, minutes: e.target.value })}
        />
        <select value={manual.subjectId} onChange={(e) => setManual({ ...manual, subjectId: e.target.value })}>
          <option value="">Sem disciplina</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <button className="btn" type="submit">
          + Adicionar à mão
        </button>
      </form>
      <ul className="session-list">
        {recent.map((s) => {
          const sub = subjects.find((x) => x.id === s.subjectId)
          return (
            <li key={s.id}>
              <span className="exam-dot" style={{ background: sub?.color ?? 'var(--muted)' }} />
              <span className="ellipsis">{sub?.name ?? 'Sem disciplina'}</span>
              <span className="muted small">
                {new Date(s.start).toLocaleString('pt-PT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </span>
              <strong>{formatMinutes(s.minutes)}</strong>
              <button
                className="icon-btn"
                title="Apagar"
                onClick={() => confirm('Apagar esta sessão?') && setSessions((old) => old.filter((x) => x.id !== s.id))}
              >
                🗑️
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
