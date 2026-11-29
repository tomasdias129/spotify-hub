// Flashcards com repetição espaçada (algoritmo SM-2, o mesmo do Anki "clássico").
// Cada vez que respondes, o cartão volta daqui a mais (ou menos) dias.
import { todayKey } from './study'
import { useStored } from './store'

export interface Deck { id: string; name: string; subjectId: string | null }
export interface Card {
  id: string
  deckId: string
  front: string
  back: string
  due: string // AAAA-MM-DD: dia em que volta a aparecer
  interval: number // dias
  ease: number // facilidade (começa em 2.5)
  reps: number // respostas certas seguidas
  lapses: number // vezes que erraste
  lastReview?: string
}

export type Grade = 0 | 3 | 4 | 5 // Errei, Difícil, Bem, Fácil

const NO_DECKS: Deck[] = []
const NO_CARDS: Card[] = []
export const useDecks = () => useStored('hub.study.decks', NO_DECKS)
export const useCards = () => useStored('hub.study.cards', NO_CARDS)

export function newCard(id: string, deckId: string, front: string, back: string): Card {
  return { id, deckId, front, back, due: todayKey(), interval: 0, ease: 2.5, reps: 0, lapses: 0 }
}

function addDays(days: number, from = new Date()) {
  const d = new Date(from)
  d.setDate(d.getDate() + days)
  return todayKey(d)
}

// Calcula o próximo estado do cartão (função pura, sem efeitos).
export function review(card: Card, grade: Grade, now = new Date()): Card {
  let { interval, ease, reps, lapses } = card
  if (grade === 0) {
    reps = 0
    lapses += 1
    interval = 0 // volta hoje, nesta mesma sessão
  } else {
    reps += 1
    if (reps === 1) interval = grade === 5 ? 3 : 1
    else if (reps === 2) interval = grade === 3 ? 3 : 6
    else interval = Math.round(interval * ease * (grade === 3 ? 0.8 : grade === 5 ? 1.3 : 1))
    interval = Math.max(1, interval)
  }
  ease = Math.max(1.3, ease + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02)))
  return { ...card, interval, ease: Math.round(ease * 100) / 100, reps, lapses, due: addDays(interval, now), lastReview: todayKey(now) }
}

// Texto que aparece nos botões: "daqui a quanto tempo" volta.
export function previewLabel(card: Card, grade: Grade) {
  const n = review(card, grade).interval
  if (n === 0) return 'agora'
  if (n < 30) return `${n} d`
  if (n < 365) return `${Math.round(n / 30)} m`
  return `${(n / 365).toFixed(1)} a`
}

export const isDue = (c: Card, today = todayKey()) => c.due <= today

// Lê várias linhas "frente ; verso" (também aceita tab ou " - ").
export function parseBulk(text: string) {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.split(/\t|;| - | – /)
      return m.length >= 2 ? { front: m[0].trim(), back: m.slice(1).join(' - ').trim() } : null
    })
    .filter((x): x is { front: string; back: string } => !!x && !!x.front && !!x.back)
}
