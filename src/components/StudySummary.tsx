import { Link } from 'react-router-dom'
import {
  countdownLabel,
  daysUntil,
  formatClock,
  formatMinutes,
  minutesByDay,
  remainingOf,
  todayKey,
  urgency,
  useExams,
  useSessions,
  useSubjects,
  useTimer,
} from '../lib/study'
import { useNow } from '../lib/useNow'

export default function StudySummary() {
  const [exams] = useExams()
  const [sessions] = useSessions()
  const [subjects] = useSubjects()
  const [timer] = useTimer()
  const now = useNow(1000, !!timer.endsAt)

  const next = [...exams]
    .filter((e) => !e.done && daysUntil(e.date) >= 0)
    .sort((a, b) => a.date.localeCompare(b.date))[0]
  const today = minutesByDay(sessions).get(todayKey()) ?? 0
  const subject = next && subjects.find((s) => s.id === next.subjectId)

  return (
    <div className="summary-grid">
      <Link to="/estudo?tab=exames" className="card summary">
        <span className="eyebrow orange">📅 Próximo</span>
        {next ? (
          <>
            <strong className="ellipsis">{next.title}</strong>
            <span className={`countdown ${urgency(daysUntil(next.date))}`} style={subject ? { borderColor: subject.color } : undefined}>
              {countdownLabel(daysUntil(next.date))}
            </span>
          </>
        ) : (
          <span className="muted">Nada marcado</span>
        )}
      </Link>
      <Link to="/estudo" className="card summary">
        <span className="eyebrow orange">🍅 Estudo hoje</span>
        {timer.endsAt ? (
          <>
            <strong className="summary-big">{formatClock(remainingOf(timer, now))}</strong>
            <span className="muted small">{timer.mode === 'focus' ? 'em foco' : 'em pausa'}</span>
          </>
        ) : (
          <>
            <strong className="summary-big">{formatMinutes(today)}</strong>
            <span className="muted small">Começar Pomodoro →</span>
          </>
        )}
      </Link>
    </div>
  )
}
