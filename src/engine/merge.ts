// Three-way merge of two edited copies of a project against their common ancestor, per object id.
// Used for Drive sync: nobody's change is silently lost. When both sides changed the same object, local wins and it is counted.
import type { Doc } from './types'
export interface MergeResult { doc: Doc; conflicts: number; incoming: number }
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
function mergeList<T extends { id: string }>(base: T[], local: T[], remote: T[], tally: { c: number; i: number }): T[] {
  const B = new Map(base.map(x => [x.id, x])), L = new Map(local.map(x => [x.id, x])), R = new Map(remote.map(x => [x.id, x])), out: T[] = [], seen = new Set<string>()
  const take = (id: string) => {
    seen.add(id); const b = B.get(id), l = L.get(id), r = R.get(id)
    if (l && r) { if (eq(l, r)) return l; if (b && eq(b, l)) { tally.i++; return r } if (b && eq(b, r)) return l; tally.c++; return l }
    if (l) { if (b && eq(b, l)) { tally.i++; return undefined } if (b) tally.c++; return l }   // gone remotely: drop if untouched here
    if (r) { if (b && eq(b, r)) return undefined; if (b) { tally.c++; return r } tally.i++; return r } // gone here: keep only if remote edited it
    return undefined
  }
  for (const x of remote) { const m = take(x.id); if (m) out.push(m) }
  for (const x of local) if (!seen.has(x.id)) { const m = take(x.id); if (m) out.push(m) }
  return out
}
export function mergeDocs(base: Doc | null, local: Doc, remote: Doc): MergeResult {
  const b = base ?? { ...local, nodes: [], edges: [], strokes: [] }, t = { c: 0, i: 0 }
  const nodes = mergeList(b.nodes, local.nodes, remote.nodes, t), edges = mergeList(b.edges, local.edges, remote.edges, t), strokes = mergeList(b.strokes, local.strokes, remote.strokes, t)
  const live = new Set(nodes.map(n => n.id))
  return { doc: { ...local, name: base && local.name === base.name ? remote.name : local.name, nodes, edges: edges.filter(e => live.has(e.from) && live.has(e.to)), strokes, updated: Math.max(local.updated, remote.updated) }, conflicts: t.c, incoming: t.i }
}
export const sameContent = (a: Doc, b: Doc) => eq([a.name, a.nodes, a.edges, a.strokes], [b.name, b.nodes, b.edges, b.strokes])
