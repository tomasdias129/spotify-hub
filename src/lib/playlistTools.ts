// Lógica pura (sem pedidos) das ferramentas de playlists, fácil de testar.
import type { Track } from './spotify'

export interface Entry { track: Track; addedAt: string }

// Chave para detetar duplicados: a mesma música pode ter IDs diferentes
// (single vs. álbum), por isso comparamos também nome + artista principal.
export function dupKey(t: Track) {
  const name = t.name.toLowerCase().replace(/\s*[([].*?(remaster|version|versão|edit).*?[)\]]/g, '').trim()
  return `${name}::${(t.artists[0]?.name ?? '').toLowerCase()}`
}

export function findDuplicates(entries: Entry[]) {
  const seen = new Map<string, number>()
  const dups: { index: number; firstIndex: number; entry: Entry }[] = []
  entries.forEach((e, i) => {
    const keys = [e.track.id, dupKey(e.track)]
    const first = keys.map((k) => seen.get(k)).find((x) => x !== undefined)
    if (first !== undefined) dups.push({ index: i, firstIndex: first, entry: e })
    else keys.forEach((k) => seen.set(k, i))
  })
  return dups
}

export function dedupe(entries: Entry[]) {
  const remove = new Set(findDuplicates(entries).map((d) => d.index))
  return entries.filter((_, i) => !remove.has(i))
}

export type SortKey = 'artist' | 'name' | 'year-asc' | 'year-desc' | 'added-desc' | 'added-asc' | 'duration' | 'shuffle' | 'reverse'
export const SORTS: { id: SortKey; label: string }[] = [
  { id: 'artist', label: 'Artista (A → Z)' },
  { id: 'name', label: 'Nome da música (A → Z)' },
  { id: 'year-desc', label: 'Ano (mais recentes primeiro)' },
  { id: 'year-asc', label: 'Ano (mais antigas primeiro)' },
  { id: 'added-desc', label: 'Adicionadas recentemente primeiro' },
  { id: 'added-asc', label: 'Adicionadas há mais tempo primeiro' },
  { id: 'duration', label: 'Duração (curtas primeiro)' },
  { id: 'reverse', label: 'Inverter a ordem' },
  { id: 'shuffle', label: 'Baralhar (aleatório)' },
]

const collator = new Intl.Collator('pt', { sensitivity: 'base' })
const year = (t: Track) => t.album.release_date ?? '0000'

export function sortEntries(entries: Entry[], key: SortKey): Entry[] {
  const list = [...entries]
  switch (key) {
    case 'artist':
      return list.sort(
        (a, b) =>
          collator.compare(a.track.artists[0]?.name ?? '', b.track.artists[0]?.name ?? '') ||
          collator.compare(year(a.track), year(b.track)) ||
          collator.compare(a.track.name, b.track.name),
      )
    case 'name':
      return list.sort((a, b) => collator.compare(a.track.name, b.track.name))
    case 'year-asc':
      return list.sort((a, b) => year(a.track).localeCompare(year(b.track)))
    case 'year-desc':
      return list.sort((a, b) => year(b.track).localeCompare(year(a.track)))
    case 'added-desc':
      return list.sort((a, b) => b.addedAt.localeCompare(a.addedAt))
    case 'added-asc':
      return list.sort((a, b) => a.addedAt.localeCompare(b.addedAt))
    case 'duration':
      return list.sort((a, b) => a.track.duration_ms - b.track.duration_ms)
    case 'reverse':
      return list.reverse()
    case 'shuffle':
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[list[i], list[j]] = [list[j], list[i]]
      }
      return list
  }
}

// Agrupa por artista principal; só devolve artistas com pelo menos "min" músicas.
export function groupByArtist(entries: Entry[], min: number) {
  const groups = new Map<string, Entry[]>()
  for (const e of entries) {
    const a = e.track.artists[0]?.name ?? 'Desconhecido'
    if (!groups.has(a)) groups.set(a, [])
    groups.get(a)!.push(e)
  }
  return [...groups.entries()].filter(([, l]) => l.length >= min).sort((a, b) => b[1].length - a[1].length)
}
