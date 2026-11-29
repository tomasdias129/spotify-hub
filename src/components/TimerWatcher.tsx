// Fica sempre montado (no Layout) e verifica se o Pomodoro acabou,
// mesmo que estejas noutra página. Também mostra o tempo no título da aba.
import { useEffect, useState } from 'react'
import { checkTimerFinished, formatClock, remainingOf, useTimer } from '../lib/study'
import { ding } from '../lib/sound'
import { useNow } from '../lib/useNow'
import { onFocusStop } from '../lib/player'

export default function TimerWatcher() {
  const [timer] = useTimer()
  const running = !!timer.endsAt
  const now = useNow(1000, running)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    const finished = checkTimerFinished(now)
    if (finished) {
      ding()
      if (finished === 'focus') onFocusStop()
      setToast(finished === 'focus' ? '✅ Pomodoro concluído! Faz uma pausa.' : '⏰ Pausa terminada. Bora estudar!')
    }
  }, [now])

  useEffect(() => {
    document.title = running ? `${formatClock(remainingOf(timer, now))} · ${timer.mode === 'focus' ? 'Foco' : 'Pausa'}` : 'Hub'
  }, [running, timer, now])

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), 6000)
    return () => clearTimeout(id)
  }, [toast])

  return toast ? (
    <div className="toast" role="status" onClick={() => setToast(null)}>
      {toast}
    </div>
  ) : null
}
