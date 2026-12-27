import type { DNode, DEdge } from './types'
export interface Issue { level: 'error' | 'warn' | 'info'; msg: string; nodes: string[] }
export function findCycles(nodes: DNode[], edges: DEdge[]): string[][] {
  const adj = new Map<string, string[]>(); nodes.forEach(n => adj.set(n.id, []))
  edges.forEach(e => adj.get(e.from)?.push(e.to))
  const color = new Map<string, number>(), stack: string[] = [], cycles: string[][] = []
  const dfs = (u: string) => { color.set(u, 1); stack.push(u)
    for (const v of adj.get(u) ?? []) { if (!adj.has(v)) continue
      if (color.get(v) === 1) cycles.push(stack.slice(stack.indexOf(v))); else if (!color.get(v)) dfs(v) }
    stack.pop(); color.set(u, 2) }
  nodes.forEach(n => { if (!color.get(n.id)) dfs(n.id) }); return cycles
}
export function reachable(edges: DEdge[], from: string, reverse = false): Set<string> {
  const seen = new Set([from]), q = [from]
  while (q.length) { const c = q.shift()!; for (const e of edges) { const [a, b] = reverse ? [e.to, e.from] : [e.from, e.to]; if (a === c && !seen.has(b)) { seen.add(b); q.push(b) } } }
  return seen
}
export function lint(nodes: DNode[], edges: DEdge[]): Issue[] {
  const out: Issue[] = [], ids = new Set(nodes.map(n => n.id)), real = nodes.filter(n => n.kind !== 'text' && n.kind !== 'note')
  for (const e of edges) if (!ids.has(e.from) || !ids.has(e.to)) out.push({ level: 'error', msg: 'A connection points to a missing object', nodes: [] })
  const touched = new Set(edges.flatMap(e => [e.from, e.to]))
  real.filter(n => !touched.has(n.id) && real.length > 1).forEach(n => out.push({ level: 'warn', msg: `"${n.text}" is not connected to anything`, nodes: [n.id] }))
  const seen = new Map<string, string>()
  real.forEach(n => { const k = n.text.trim().toLowerCase(); if (!k) out.push({ level: 'info', msg: 'An object has no label', nodes: [n.id] }); else if (seen.has(k)) out.push({ level: 'warn', msg: `Duplicate label "${n.text}"`, nodes: [n.id, seen.get(k)!] }); else seen.set(k, n.id) })
  findCycles(nodes, edges).forEach(c => out.push({ level: 'info', msg: `Loop: ${c.map(id => nodes.find(n => n.id === id)?.text).join(' to ')}`, nodes: c }))
  nodes.filter(n => n.kind === 'decision').forEach(n => { const o = edges.filter(e => e.from === n.id); if (o.length < 2) out.push({ level: 'warn', msg: `Decision "${n.text}" has ${o.length} exit${o.length === 1 ? '' : 's'}`, nodes: [n.id] }); else if (o.some(e => !e.label)) out.push({ level: 'info', msg: `Decision "${n.text}" has unlabeled branches`, nodes: [n.id] }) })
  const starts = nodes.filter(n => n.kind === 'start')
  if (starts.length) { const r = new Set(starts.flatMap(s => [...reachable(edges, s.id)])); real.filter(n => !r.has(n.id) && n.kind !== 'start').forEach(n => out.push({ level: 'warn', msg: `"${n.text}" cannot be reached from Start`, nodes: [n.id] })) }
  return out
}
