import dagre from '@dagrejs/dagre'
import type { DNode, DEdge } from './types'
export type LayoutKind = 'TB' | 'LR' | 'BT' | 'RL' | 'radial' | 'circular' | 'grid' | 'force'
type Pos = Record<string, { x: number; y: number }>
export function layout(all: DNode[], edges: DEdge[], kind: LayoutKind, gap = 60): Pos {
  const out: Pos = {}, nodes = all.filter(n => n.kind !== 'frame')
  if (!nodes.length) return out
  if (kind === 'TB' || kind === 'LR' || kind === 'BT' || kind === 'RL') {
    const g = new dagre.graphlib.Graph(); g.setGraph({ rankdir: kind, nodesep: gap * 0.6, ranksep: gap, marginx: 20, marginy: 20 }); g.setDefaultEdgeLabel(() => ({}))
    nodes.forEach(n => g.setNode(n.id, { width: n.w, height: n.h }))
    edges.forEach(e => { if (g.hasNode(e.from) && g.hasNode(e.to)) g.setEdge(e.from, e.to) })
    dagre.layout(g)
    nodes.forEach(n => { const p = g.node(n.id); out[n.id] = { x: Math.round(p.x - n.w / 2), y: Math.round(p.y - n.h / 2) } })
    return out
  }
  if (kind === 'grid') {
    const cols = Math.ceil(Math.sqrt(nodes.length)), cw = Math.max(...nodes.map(n => n.w)) + gap, ch = Math.max(...nodes.map(n => n.h)) + gap
    nodes.forEach((n, i) => { out[n.id] = { x: (i % cols) * cw, y: Math.floor(i / cols) * ch } }); return out
  }
  if (kind === 'circular') {
    const r = Math.max(120, (nodes.length * (150 + gap)) / (2 * Math.PI))
    nodes.forEach((n, i) => { const a = (i / nodes.length) * 2 * Math.PI - Math.PI / 2; out[n.id] = { x: Math.round(r * Math.cos(a) - n.w / 2), y: Math.round(r * Math.sin(a) - n.h / 2) } }); return out
  }
  if (kind === 'radial') {
    const depth = depths(nodes, edges), levels: Record<number, DNode[]> = {}
    nodes.forEach(n => (levels[depth[n.id]] ||= []).push(n))
    Object.entries(levels).forEach(([d, ns]) => { const r = Number(d) * (170 + gap); ns.forEach((n, i) => { const a = (i / ns.length) * 2 * Math.PI - Math.PI / 2 + Number(d) * 0.3; out[n.id] = { x: Math.round(r * Math.cos(a) - n.w / 2), y: Math.round(r * Math.sin(a) - n.h / 2) } }) })
    return out
  }
  if (nodes.length > 1500) return layout(all, edges, 'TB', gap) // force layout is O(n^2) on the main thread
  // force: deterministic Fruchterman-Reingold from a circular start
  const P = layout(nodes, edges, 'circular', gap), idx = new Map(nodes.map((n, i) => [n.id, i]))
  const px = nodes.map(n => P[n.id].x), py = nodes.map(n => P[n.id].y), k = 220
  for (let it = 0; it < 150; it++) {
    const t = 60 * (1 - it / 150), dx = new Array(nodes.length).fill(0), dy = new Array(nodes.length).fill(0)
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      let ex = px[i] - px[j], ey = py[i] - py[j]; const d = Math.hypot(ex, ey) || 0.01, f = (k * k) / d
      ex /= d; ey /= d; dx[i] += ex * f; dy[i] += ey * f; dx[j] -= ex * f; dy[j] -= ey * f
    }
    for (const e of edges) { const a = idx.get(e.from), b = idx.get(e.to); if (a === undefined || b === undefined) continue
      let ex = px[a] - px[b], ey = py[a] - py[b]; const d = Math.hypot(ex, ey) || 0.01, f = (d * d) / k; ex /= d; ey /= d
      dx[a] -= ex * f; dy[a] -= ey * f; dx[b] += ex * f; dy[b] += ey * f }
    for (let i = 0; i < nodes.length; i++) { const d = Math.hypot(dx[i], dy[i]) || 1; px[i] += (dx[i] / d) * Math.min(d, t); py[i] += (dy[i] / d) * Math.min(d, t) }
  }
  nodes.forEach((n, i) => { out[n.id] = { x: Math.round(px[i]), y: Math.round(py[i]) } }); return out
}
/** BFS depth from roots (nodes with no incoming edge); cycles handled. */
export function depths(nodes: DNode[], edges: DEdge[]): Record<string, number> {
  const inc = new Set(edges.map(e => e.to)), d: Record<string, number> = {}, q: string[] = []
  nodes.forEach(n => { if (!inc.has(n.id)) { d[n.id] = 0; q.push(n.id) } })
  if (!q.length && nodes.length) { d[nodes[0].id] = 0; q.push(nodes[0].id) }
  while (q.length) { const c = q.shift()!; for (const e of edges) if (e.from === c && d[e.to] === undefined) { d[e.to] = d[c] + 1; q.push(e.to) } }
  nodes.forEach(n => { if (d[n.id] === undefined) d[n.id] = 0 })
  return d
}
/** Make Beautiful: pick direction from structure, relayout, snap to grid, equalise sizes of same kind. */
export function beautify(all: DNode[], edges: DEdge[]): { nodes: DNode[] } {
  const nodes = all.filter(n => n.kind !== 'frame')
  const dir: LayoutKind = nodes.length > 3 && nodes.length / Math.max(1, Math.max(...Object.values(depths(nodes, edges))) + 1) > 4 ? 'LR' : 'TB'
  const p = layout(nodes, edges, dir, 70)
  const snap = (v: number) => Math.round(v / 10) * 10
  return { nodes: nodes.map(n => ({ ...n, x: snap(p[n.id].x), y: snap(p[n.id].y), w: Math.max(n.w, Math.ceil((n.text.length * 8 + 40) / 10) * 10) })) }
}
