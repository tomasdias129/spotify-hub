import {
  durationOf,
  finishEarly,
  formatClock,
  pauseTimer,
  remainingOf,
  resetTimer,
  setTimerMode,
  setTimerSubject,
  startTimer,
  useSettings,
  useSubjects,
  useTimer,
  type TimerMode,
} from '../../lib/study'
import { unlockAudio } from '../../lib/sound'
import { useNow } from '../../lib/useNow'
import { onFocusStart, onFocusStop } from '../../lib/player'
import FocusMusic from './FocusMusic'

const MODES: { id: TimerMode; label: string }[] = [
  { id: 'focus', label: 'Foco' },
  { id: 'short', label: 'Pausa curta' },
  { id: 'long', label: 'Pausa longa' },
]

export default function Pomodoro() {
  const [timer] = useTimer()
  const [settings, setSettings] = useSettings()
  const [subjects] = useSubjects()
  const running = !!timer.endsAt
  const now = useNow(250, running)
  const remaining = remainingOf(timer, now)
  const total = durationOf(timer.mode, settings)
  const progress = 1 - remaining / total
  const isFresh = !running && remaining === total
  const subject = subjects.find((s) => s.id === timer.subjectId)
  const color = timer.mode === 'focus' ? subject?.color ?? 'var(--accent)' : 'var(--spotify)'

  const R = 120
  const C = 2 * Math.PI * R

  return (
    <div className="pomodoro">
      <div className="segmented">
        {MODES.map((m) => (
          <button
            key={m.id}
            className={timer.mode === m.id ? 'active' : ''}
            onClick={() => setTimerMode(m.id)}
            disabled={running}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="timer-ring">
        <svg viewBox="0 0 280 280">
          <circle cx="140" cy="140" r={R} className="ring-bg" />
          <circle
            cx="140"
            cy="140"
            r={R}
            className="ring-fg"
            style={{ stroke: color, strokeDasharray: C, strokeDashoffset: C * (1 - progress) }}
          />
        </svg>
        <div className="timer-center">
          <span className="timer-clock">{formatClock(remaining)}</span>
          <span className="muted small">
            {timer.mode === 'focus' ? `Pomodoro ${(timer.cycle % settings.cyclesBeforeLong) + 1} de ${settings.cyclesBeforeLong}` : 'Descansa 😌'}
          </span>
        </div>
      </div>

      {timer.mode === 'focus' && (
        <label className="field subject-select">
          <span>A estudar</span>
          <select value={timer.subjectId ?? ''} onChange={(e) => setTimerSubject(e.target.value || null)}>
            <option value="">Sem disciplina</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="timer-buttons">
        {running ? (
          <button
            className="btn btn-primary btn-big"
            onClick={() => {
              pauseTimer()
              if (timer.mode === 'focus') onFocusStop()
            }}
          >
            Pausa
          </button>
        ) : (
          <button
            className="btn btn-primary btn-big"
            onClick={() => {
              unlockAudio()
              startTimer()
              if (timer.mode === 'focus') onFocusStart()
            }}
          >
            {isFresh ? 'Começar' : 'Continuar'}
          </button>
        )}
        {!isFresh && (
          <>
            {timer.mode === 'focus' && (
              <button className="btn" onClick={() => { finishEarly(); onFocusStop() }} title="Guarda os minutos já feitos">
                Terminar
              </button>
            )}
            <button className="btn btn-ghost" onClick={resetTimer}>
              Repor
            </button>
          </>
        )}
      </div>

      <FocusMusic />

      <details className="settings">
        <summary>⚙️ Definições</summary>
        <div className="settings-grid">
          {(
            [
              ['focus', 'Foco (min)'],
              ['short', 'Pausa curta (min)'],
              ['long', 'Pausa longa (min)'],
              ['cyclesBeforeLong', 'Pomodoros até à pausa longa'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="field">
              <span>{label}</span>
              <input
                type="number"
                min={1}
                max={key === 'cyclesBeforeLong' ? 10 : 180}
                value={settings[key]}
                onChange={(e) => {
                  const v = Math.max(1, Math.min(180, Number(e.target.value) || 1))
                  setSettings({ ...settings, [key]: v })
                  if (!running && isFresh) setTimeout(resetTimer)
                }}
              />
            </label>
          ))}
        </div>
      </details>
    </div>
  )
}
