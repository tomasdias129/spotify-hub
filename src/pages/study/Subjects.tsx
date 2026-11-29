import { useState } from 'react'
import { COLORS, formatMinutes, useSessions, useSubjects } from '../../lib/study'
import { uid } from '../../lib/store'

export default function Subjects() {
  const [subjects, setSubjects] = useSubjects()
  const [sessions] = useSessions()
  const [name, setName] = useState('')
  const [color, setColor] = useState(COLORS[subjects.length % COLORS.length])

  function add(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setSubjects((old) => [...old, { id: uid(), name: name.trim(), color }])
    setName('')
    setColor(COLORS[(subjects.length + 1) % COLORS.length])
  }

  const totalFor = (id: string) => sessions.filter((s) => s.subjectId === id).reduce((a, s) => a + s.minutes, 0)

  return (
    <div>
      <form className="card form" onSubmit={add}>
        <label className="field">
          <span>Nova disciplina</span>
          <input placeholder="ex.: Matemática" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="color-row">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={`color-dot ${c === color ? 'selected' : ''}`}
              style={{ background: c }}
              onClick={() => setColor(c)}
              aria-label={`Cor ${c}`}
            />
          ))}
        </div>
        <div className="form-buttons">
          <button className="btn btn-primary" type="submit">
            Adicionar
          </button>
        </div>
      </form>

      <ul className="subject-list">
        {subjects.map((s) => (
          <li key={s.id}>
            <span className="exam-dot" style={{ background: s.color }} />
            <input
              className="inline-input"
              value={s.name}
              onChange={(e) => setSubjects((old) => old.map((x) => (x.id === s.id ? { ...x, name: e.target.value } : x)))}
            />
            <span className="muted small">{formatMinutes(totalFor(s.id))} no total</span>
            <button
              className="icon-btn"
              title="Apagar"
              onClick={() => {
                if (confirm(`Apagar "${s.name}"? As horas estudadas ficam guardadas como "Sem disciplina".`))
                  setSubjects((old) => old.filter((x) => x.id !== s.id))
              }}
            >
              🗑️
            </button>
          </li>
        ))}
        {subjects.length === 0 && <p className="muted">Ainda não tens disciplinas.</p>}
      </ul>
    </div>
  )
}
