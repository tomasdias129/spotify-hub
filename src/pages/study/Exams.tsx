import { useState } from 'react'
import {
  countdownLabel,
  daysUntil,
  formatDate,
  todayKey,
  urgency,
  useExams,
  useSubjects,
  type Exam,
  type ExamType,
} from '../../lib/study'
import { uid } from '../../lib/store'

const TYPES: ExamType[] = ['exame', 'teste', 'trabalho', 'apresentação']
const EMPTY = { title: '', subjectId: '', type: 'teste' as ExamType, date: '', time: '' }

export default function Exams() {
  const [exams, setExams] = useExams()
  const [subjects] = useSubjects()
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [showPast, setShowPast] = useState(false)

  const subjectOf = (id: string | null) => subjects.find((s) => s.id === id)
  const sorted = [...exams].sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')))
  const upcoming = sorted.filter((e) => !e.done && daysUntil(e.date) >= 0)
  const past = sorted.filter((e) => e.done || daysUntil(e.date) < 0).reverse()

  function save(ev: React.FormEvent) {
    ev.preventDefault()
    if (!form.date) return
    const subject = subjectOf(form.subjectId)
    const exam: Exam = {
      id: editing ?? uid(),
      title: form.title.trim() || `${form.type[0].toUpperCase()}${form.type.slice(1)}${subject ? ` de ${subject.name}` : ''}`,
      subjectId: form.subjectId || null,
      type: form.type,
      date: form.date,
      time: form.time || undefined,
      done: false,
    }
    setExams((old) => (editing ? old.map((e) => (e.id === editing ? exam : e)) : [...old, exam]))
    setForm(EMPTY)
    setEditing(null)
    setOpen(false)
  }

  function edit(e: Exam) {
    setForm({ title: e.title, subjectId: e.subjectId ?? '', type: e.type, date: e.date, time: e.time ?? '' })
    setEditing(e.id)
    setOpen(true)
  }

  function remove(id: string) {
    if (confirm('Apagar este evento?')) setExams((old) => old.filter((e) => e.id !== id))
  }

  function toggleDone(id: string) {
    setExams((old) => old.map((e) => (e.id === id ? { ...e, done: !e.done } : e)))
  }

  const row = (e: Exam) => {
    const days = daysUntil(e.date)
    const subject = subjectOf(e.subjectId)
    return (
      <li key={e.id} className={`exam ${e.done ? 'done' : ''}`}>
        <span className="exam-dot" style={{ background: subject?.color ?? 'var(--muted)' }} />
        <div className="exam-info">
          <strong className="ellipsis">{e.title}</strong>
          <span className="muted small exam-meta">
            {!e.done && <span className={`countdown ${urgency(days)}`}>{countdownLabel(days)}</span>}
            <span>
              {e.type} · {formatDate(e.date)}
              {e.time ? ` · ${e.time}` : ''}
            </span>
          </span>
        </div>
        <div className="exam-actions">
          <button className="icon-btn" title={e.done ? 'Marcar por fazer' : 'Marcar feito'} onClick={() => toggleDone(e.id)}>
            {e.done ? '↩️' : '✅'}
          </button>
          <button className="icon-btn" title="Editar" onClick={() => edit(e)}>
            ✏️
          </button>
          <button className="icon-btn" title="Apagar" onClick={() => remove(e.id)}>
            🗑️
          </button>
        </div>
      </li>
    )
  }

  return (
    <div>
      {!open ? (
        <button className="btn btn-primary" onClick={() => { setForm({ ...EMPTY, date: todayKey() }); setOpen(true) }}>
          + Novo exame / trabalho
        </button>
      ) : (
        <form className="card form" onSubmit={save}>
          <div className="form-grid">
            <label className="field">
              <span>Tipo</span>
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as ExamType })}>
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Disciplina</span>
              <select value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })}>
                <option value="">—</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Data</span>
              <input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </label>
            <label className="field">
              <span>Hora (opcional)</span>
              <input type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
            </label>
            <label className="field span-2">
              <span>Nome (opcional)</span>
              <input
                placeholder="ex.: Teste de Matemática – Funções"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </label>
          </div>
          {subjects.length === 0 && (
            <p className="muted small">Dica: cria as tuas disciplinas no separador "Disciplinas" para dar cor aos eventos.</p>
          )}
          <div className="form-buttons">
            <button className="btn btn-primary" type="submit">
              {editing ? 'Guardar' : 'Adicionar'}
            </button>
            <button className="btn btn-ghost" type="button" onClick={() => { setOpen(false); setEditing(null) }}>
              Cancelar
            </button>
          </div>
        </form>
      )}

      <h2>Próximos</h2>
      {upcoming.length ? (
        <ul className="exam-list">{upcoming.map(row)}</ul>
      ) : (
        <p className="muted">Nada marcado. 🎉</p>
      )}

      {past.length > 0 && (
        <>
          <button className="link-btn" onClick={() => setShowPast(!showPast)}>
            {showPast ? '▾' : '▸'} Feitos / passados ({past.length})
          </button>
          {showPast && <ul className="exam-list">{past.map(row)}</ul>}
        </>
      )}
    </div>
  )
}
