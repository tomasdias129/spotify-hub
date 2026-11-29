// Junta os dados de dois dispositivos sem perder nada.
// Cada item tem _u (quando foi alterado). Os apagados ficam registados em
// "deleted" (id -> quando), para não "ressuscitarem" no outro dispositivo.

export interface Item { id: string; _u?: number; [k: string]: unknown }
export interface ListDoc { items: Item[]; deleted: Record<string, number> }
export interface ValueDoc { value: unknown; _u: number }

export function mergeLists(a: ListDoc, b: ListDoc): ListDoc {
  const deleted: Record<string, number> = { ...a.deleted }
  for (const [id, t] of Object.entries(b.deleted)) deleted[id] = Math.max(deleted[id] ?? 0, t)
  const byId = new Map<string, Item>()
  const order: string[] = []
  for (const item of [...a.items, ...b.items]) {
    const cur = byId.get(item.id)
    if (!cur) order.push(item.id)
    if (!cur || (item._u ?? 0) > (cur._u ?? 0)) byId.set(item.id, item)
  }
  const items = order
    .map((id) => byId.get(id)!)
    .filter((it) => !(it.id in deleted) || (it._u ?? 0) > deleted[it.id])
  // Um item alterado depois de apagado "ganha": tira-o da lista de apagados.
  for (const it of items) delete deleted[it.id]
  return { items, deleted }
}

export function mergeValues(a: ValueDoc, b: ValueDoc): ValueDoc {
  return b._u > a._u ? b : a
}

// Compara a lista antiga com a nova: marca _u nos itens novos/alterados
// e devolve os ids que desapareceram.
export function stampChanges(oldItems: Item[], newItems: Item[], now: number) {
  const oldById = new Map(oldItems.map((i) => [i.id, i]))
  const strip = ({ _u, ...rest }: Item) => JSON.stringify(rest)
  const stamped = newItems.map((it) => {
    const prev = oldById.get(it.id)
    return !prev || strip(prev) !== strip(it) ? { ...it, _u: now } : it
  })
  const newIds = new Set(newItems.map((i) => i.id))
  const removed = oldItems.filter((i) => !newIds.has(i.id)).map((i) => i.id)
  return { stamped, removed }
}
