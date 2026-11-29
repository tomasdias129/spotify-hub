import { useSearchParams } from 'react-router-dom'
import Pomodoro from './study/Pomodoro'
import Exams from './study/Exams'
import Subjects from './study/Subjects'
import StudyStats from './study/StudyStats'
import Flashcards from './study/Flashcards'
import SyncChip from '../components/SyncChip'

const TABS = [
  { id: 'pomodoro', label: '🍅 Pomodoro', el: <Pomodoro /> },
  { id: 'exames', label: '📅 Exames', el: <Exams /> },
  { id: 'flashcards', label: '🃏 Flashcards', el: <Flashcards /> },
  { id: 'stats', label: '📈 Progresso', el: <StudyStats /> },
  { id: 'disciplinas', label: '🏷️ Disciplinas', el: <Subjects /> },
]

export default function Study() {
  const [params, setParams] = useSearchParams()
  const tab = TABS.find((t) => t.id === params.get('tab')) ?? TABS[0]

  return (
    <div className="page">
      <div className="page-header">
        <h1>Estudo</h1>
        <SyncChip />
      </div>
      <div className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={t.id === tab.id ? 'active' : ''} onClick={() => setParams({ tab: t.id }, { replace: true })}>
            {t.label}
          </button>
        ))}
      </div>
      {tab.el}
    </div>
  )
}
