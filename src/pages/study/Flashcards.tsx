import { useMemo, useState } from 'react'
import { isDue, newCard, parseBulk, previewLabel, review, useCards, useDecks, type Card, type Grade } from '../../lib/flashcards'
import { formatDate, todayKey, useSubjects } from '../../lib/study'
import { uid } from '../../lib/store'

type Screen = { name: 'list' } | { name: 'deck'; id: string } | { name: 'review'; deckId: string | null }

export default function Flashcards() {
  const [screen, setScreen] = useState<Screen>({ name: 'list' })
  if (screen.name === 'deck') return <DeckView id={screen.id} go={setScreen} />
  if (screen.name === 'review') return <Review deckId={screen.deckId} go={setScreen} />
  return <DeckList go={setScreen} />
}

function DeckList({ go }: { go: (s: Screen) => void }) {
  const [decks, setDecks] = useDecks()
  const [cards] = useCards()
  const [subjects] = useSubjects()
  const [name, setName] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const today = todayKey()
  const dueAll = cards.filter((c) => isDue(c, today) && decks.some((d) => d.id === c.deckId)).length

  return (
    <div>
      {dueAll > 0 && (
        <button className="card review-all" onClick={() => go({ name: 'review', deckId: null })}>
          <span className="big">🧠</span>
          <div>
            <strong>{dueAll} {dueAll === 1 ? 'cartão para rever' : 'cartões para rever'} hoje</strong>
            <span className="muted small">Carrega para começar →</span>
          </div>
        </button>
      )}

      <form
        className="card form"
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim()) return
          const id = uid()
          setDecks((old) => [...old, { id, name: name.trim(), subjectId: subjectId || null }])
          setName('')
          go({ name: 'deck', id })
        }}
      >
        <div className="form-grid">
          <label className="field">
            <span>Novo baralho</span>
            <input placeholder="ex.: Verbos irregulares" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            <span>Disciplina</span>
            <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              <option value="">—</option>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        </div>
        <div className="form-buttons">
          <button className="btn btn-primary" type="submit">Criar baralho</button>
        </div>
      </form>

      <div className="deck-list">
        {decks.map((d) => {
          const deckCards = cards.filter((c) => c.deckId === d.id)
          const due = deckCards.filter((c) => isDue(c, today)).length
          const subject = subjects.find((s) => s.id === d.subjectId)
          return (
            <div key={d.id} className="deck">
              <button className="deck-main" onClick={() => go({ name: 'deck', id: d.id })}>
                <span className="exam-dot" style={{ background: subject?.color ?? 'var(--muted)' }} />
                <div className="exam-info">
                  <strong className="ellipsis">{d.name}</strong>
                  <span className="muted small">
                    {deckCards.length} cartões{subject ? ` · ${subject.name}` : ''}
                  </span>
                </div>
              </button>
              <button className="btn btn-small btn-primary" disabled={!due} onClick={() => go({ name: 'review', deckId: d.id })}>
                {due ? `Rever ${due}` : '✓ Em dia'}
              </button>
            </div>
          )
        })}
        {decks.length === 0 && <p className="muted">Cria o teu primeiro baralho em cima. 🃏</p>}
      </div>
    </div>
  )
}

function DeckView({ id, go }: { id: string; go: (s: Screen) => void }) {
  const [decks, setDecks] = useDecks()
  const [cards, setCards] = useCards()
  const [front, setFront] = useState('')
  const [back, setBack] = useState('')
  const [bulk, setBulk] = useState('')
  const [showBulk, setShowBulk] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const deck = decks.find((d) => d.id === id)
  const deckCards = cards.filter((c) => c.deckId === id)
  const due = deckCards.filter((c) => isDue(c)).length
  const parsed = useMemo(() => parseBulk(bulk), [bulk])

  if (!deck) return <button className="link-btn" onClick={() => go({ name: 'list' })}>← Baralhos</button>

  return (
    <div>
      <button className="link-btn" onClick={() => go({ name: 'list' })}>← Baralhos</button>
      <div className="page-header">
        <input
          className="inline-input deck-title"
          value={deck.name}
          onChange={(e) => setDecks((old) => old.map((d) => (d.id === id ? { ...d, name: e.target.value } : d)))}
        />
        <button className="btn btn-primary" disabled={!due} onClick={() => go({ name: 'review', deckId: id })}>
          {due ? `🧠 Rever ${due}` : '✓ Em dia'}
        </button>
      </div>

      <form
        className="card form"
        onSubmit={(e) => {
          e.preventDefault()
          if (!front.trim() || !back.trim()) return
          setCards((old) => [...old, newCard(uid(), id, front.trim(), back.trim())])
          setFront('')
          setBack('')
          ;(e.currentTarget.querySelector('textarea') as HTMLTextAreaElement | null)?.focus()
        }}
      >
        <label className="field">
          <span>Frente (pergunta)</span>
          <textarea rows={2} value={front} onChange={(e) => setFront(e.target.value)} placeholder="ex.: Capital de França" />
        </label>
        <label className="field">
          <span>Verso (resposta)</span>
          <textarea rows={2} value={back} onChange={(e) => setBack(e.target.value)} placeholder="ex.: Paris" />
        </label>
        <div className="form-buttons">
          <button className="btn btn-primary" type="submit" disabled={!front.trim() || !back.trim()}>+ Adicionar cartão</button>
          <button className="btn btn-ghost" type="button" onClick={() => setShowBulk(!showBulk)}>📋 Importar vários</button>
        </div>
      </form>

      {showBulk && (
        <div className="card form">
          <label className="field">
            <span>Um cartão por linha: frente ; verso</span>
            <textarea rows={6} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={'to be ; ser/estar\nto go ; ir\nto have ; ter'} />
          </label>
          <div className="form-buttons">
            <button
              className="btn btn-primary"
              disabled={!parsed.length}
              onClick={() => {
                setCards((old) => [...old, ...parsed.map((p) => newCard(uid(), id, p.front, p.back))])
                setBulk('')
                setShowBulk(false)
              }}
            >
              Importar {parsed.length} cartões
            </button>
          </div>
        </div>
      )}

      <h2>Cartões ({deckCards.length})</h2>
      <ul className="card-list">
        {deckCards.map((c) =>
          editing === c.id ? (
            <li key={c.id} className="flash-row editing">
              <textarea rows={2} defaultValue={c.front} id={`f-${c.id}`} />
              <textarea rows={2} defaultValue={c.back} id={`b-${c.id}`} />
              <button
                className="btn btn-small btn-primary"
                onClick={() => {
                  const f = (document.getElementById(`f-${c.id}`) as HTMLTextAreaElement).value.trim()
                  const b = (document.getElementById(`b-${c.id}`) as HTMLTextAreaElement).value.trim()
                  if (f && b) setCards((old) => old.map((x) => (x.id === c.id ? { ...x, front: f, back: b } : x)))
                  setEditing(null)
                }}
              >
                Guardar
              </button>
            </li>
          ) : (
            <li key={c.id} className="flash-row">
              <span className="flash-front">{c.front}</span>
              <span className="muted flash-back">{c.back}</span>
              <span className="muted small nowrap">{isDue(c) ? 'hoje' : formatDate(c.due)}</span>
              <button className="icon-btn" title="Editar" onClick={() => setEditing(c.id)}>✏️</button>
              <button className="icon-btn" title="Apagar" onClick={() => confirm('Apagar este cartão?') && setCards((old) => old.filter((x) => x.id !== c.id))}>🗑️</button>
            </li>
          ),
        )}
      </ul>

      <button
        className="link-btn danger"
        onClick={() => {
          if (!confirm(`Apagar o baralho "${deck.name}" e os seus ${deckCards.length} cartões?`)) return
          setCards((old) => old.filter((c) => c.deckId !== id))
          setDecks((old) => old.filter((d) => d.id !== id))
          go({ name: 'list' })
        }}
      >
        🗑️ Apagar baralho
      </button>
    </div>
  )
}

function Review({ deckId, go }: { deckId: string | null; go: (s: Screen) => void }) {
  const [cards, setCards] = useCards()
  const [decks] = useDecks()
  // A fila é fixada no início; os cartões errados voltam para o fim.
  const [queue, setQueue] = useState<string[]>(() =>
    cards
      .filter((c) => isDue(c) && (deckId ? c.deckId === deckId : decks.some((d) => d.id === c.deckId)))
      .sort(() => Math.random() - 0.5)
      .map((c) => c.id),
  )
  const [total] = useState(queue.length)
  const [done, setDone] = useState(0)
  const [right, setRight] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const card = cards.find((c) => c.id === queue[0])
  const deckName = deckId ? decks.find((d) => d.id === deckId)?.name : 'Todos os baralhos'

  function answer(grade: Grade) {
    if (!card) return
    const next: Card = review(card, grade)
    setCards((old) => old.map((c) => (c.id === card.id ? next : c)))
    setFlipped(false)
    if (grade === 0) setQueue((q) => [...q.slice(1), card.id])
    else {
      setQueue((q) => q.slice(1))
      setDone((d) => d + 1)
      setRight((r) => r + 1)
    }
  }

  if (!card) {
    return (
      <div className="review-done">
        <span className="big">🎉</span>
        <h2>Revisão terminada!</h2>
        <p className="muted">{total} {total === 1 ? 'cartão revisto' : 'cartões revistos'}. Volta amanhã para os próximos.</p>
        <button className="btn btn-primary" onClick={() => go(deckId ? { name: 'deck', id: deckId } : { name: 'list' })}>Voltar</button>
      </div>
    )
  }

  return (
    <div className="review">
      <div className="review-top">
        <button className="link-btn" onClick={() => go(deckId ? { name: 'deck', id: deckId } : { name: 'list' })}>✕ Sair</button>
        <span className="muted small">{deckName} · {Math.min(done + 1, total)} / {total}</span>
      </div>
      <div className="progress"><div style={{ width: `${(right / Math.max(1, total)) * 100}%`, background: 'var(--accent)' }} /></div>

      <button className={`flashcard ${flipped ? 'flipped' : ''}`} onClick={() => setFlipped(true)}>
        <span className="flash-text">{card.front}</span>
        {flipped ? (
          <>
            <hr />
            <span className="flash-text answer">{card.back}</span>
          </>
        ) : (
          <span className="muted small tap-hint">Toca para ver a resposta</span>
        )}
      </button>

      {flipped ? (
        <div className="grade-buttons">
          {(
            [
              [0, 'Errei', 'g-again'],
              [3, 'Difícil', 'g-hard'],
              [4, 'Bem', 'g-good'],
              [5, 'Fácil', 'g-easy'],
            ] as const
          ).map(([g, label, cls]) => (
            <button key={g} className={`grade ${cls}`} onClick={() => answer(g)}>
              <strong>{label}</strong>
              <span className="small">{previewLabel(card, g)}</span>
            </button>
          ))}
        </div>
      ) : (
        <button className="btn btn-primary btn-big show-answer" onClick={() => setFlipped(true)}>Mostrar resposta</button>
      )}
    </div>
  )
}
