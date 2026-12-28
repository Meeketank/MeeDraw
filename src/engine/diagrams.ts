// Mermaid sequence, class and ER diagrams read into editable objects (tables, lifelines, messages).
import type { DNode, DEdge } from './types'
import { mkNode, uid } from './types'
import { tableSize } from './geom'
export interface Other { nodes: DNode[]; edges: DEdge[]; dir: string; warnings: string[]; keep: boolean }
const clean = (src: string) => src.replace(/%%.*$/gm, '').split('\n').map(l => l.trim()).filter(Boolean)
function table(map: Map<string, DNode>, id: string): DNode {
  let n = map.get(id); if (!n) { n = mkNode('table', 0, 0, id); n.id = id; map.set(id, n) } return n
}
function addRow(n: DNode, row: string) { n.text += '\n' + row; [n.w, n.h] = tableSize(n.text) }
function sizeAll(map: Map<string, DNode>) { for (const n of map.values()) [n.w, n.h] = tableSize(n.text) }

export function parseEr(src: string): Other {
  const map = new Map<string, DNode>(), edges: DEdge[] = [], warnings: string[] = [], L = clean(src).slice(1); let open: DNode | null = null
  for (const l of L) {
    if (open) { if (l === '}') { open = null; continue } addRow(open, l.replace(/\s+/g, ' ').split(' ').join(' | ')); continue }
    const b = l.match(/^(\w+)\s*\{$/); if (b) { open = table(map, b[1]); open.text = b[1]; continue }
    const r = l.match(/^(\w+)\s+(\S*--\S*)\s+(\w+)(?:\s*:\s*(.*))?$/)
    if (r) { table(map, r[1]); table(map, r[3]); edges.push({ id: uid(), from: r[1], to: r[3], label: `${r[4]?.replace(/"/g, '').trim() ?? ''} (${/[{}]/.test(r[2].split(/--|\.\./)[0]) ? 'many' : '1'} to ${/[{}]/.test(r[2].split(/--|\.\./)[1] ?? '') ? 'many' : '1'})`.trim(), dashed: r[2].includes('..') }); continue }
    warnings.push(`Not read: ${l}`)
  }
  sizeAll(map); return { nodes: [...map.values()], edges, dir: 'LR', warnings, keep: false }
}
export function parseClass(src: string): Other {
  const map = new Map<string, DNode>(), edges: DEdge[] = [], warnings: string[] = [], L = clean(src).slice(1); let open: DNode | null = null
  for (const l of L) {
    if (open) { if (l === '}') { open = null; continue } addRow(open, l); continue }
    const b = l.match(/^class\s+(\w+)\s*\{?$/); if (b) { const n = table(map, b[1]); n.text = b[1]; if (l.endsWith('{')) open = n; continue }
    const m = l.match(/^(\w+)\s*:\s*(.+)$/); if (m && !l.includes('--') && !l.includes('..')) { addRow(table(map, m[1]), m[2]); continue }
    const r = l.match(/^(\w+)\s+(?:"[^"]*"\s+)?(<\|--|--\|>|\*--|--\*|o--|--o|-->|<--|\.\.>|<\.\.|\.\.\|>|<\|\.\.|--|\.\.)\s+(?:"[^"]*"\s+)?(\w+)(?:\s*:\s*(.*))?$/)
    if (r) { const rev = /^(<\|--|<--|<\.\.|<\|\.\.|\*--|o--)$/.test(r[2]); table(map, r[1]); table(map, r[3]); edges.push({ id: uid(), from: rev ? r[3] : r[1], to: rev ? r[1] : r[3], label: r[4]?.trim(), dashed: r[2].includes('..'), arrow: !/^(--|\.\.)$/.test(r[2]) }); continue }
    warnings.push(`Not read: ${l}`)
  }
  sizeAll(map); return { nodes: [...map.values()], edges, dir: 'TB', warnings, keep: false }
}
export function parseSequence(src: string): Other {
  const parts: string[] = [], names = new Map<string, string>(), warnings: string[] = [], msgs: { a: string; b: string; t: string; dashed: boolean }[] = []
  const reg = (id: string, label?: string) => { if (!names.has(id)) { parts.push(id); names.set(id, label || id) } else if (label) names.set(id, label) }
  for (const l of clean(src).slice(1)) {
    const p = l.match(/^(?:participant|actor)\s+(\w+)(?:\s+as\s+(.+))?$/); if (p) { reg(p[1], p[2]); continue }
    const m = l.match(/^(\w+)\s*(-->>|->>|--x|-x|-->|->|--\)|-\))\s*[+-]?(\w+)\s*:\s*(.*)$/)
    if (m) { reg(m[1]); reg(m[3]); msgs.push({ a: m[1], b: m[3], t: m[4], dashed: m[2].startsWith('--') }); continue }
    if (/^(autonumber|activate|deactivate|end)\b/.test(l)) continue
    warnings.push(`Kept as source only: ${l}`)
  }
  const nodes: DNode[] = [], edges: DEdge[] = [], X = new Map<string, number>(), last = new Map<string, string>()
  parts.forEach((id, i) => { const n = mkNode('actor', i * 210, 0, names.get(id)!); n.id = 'p_' + id; n.w = Math.max(130, n.text.length * 9 + 30); n.h = 50; nodes.push(n); X.set(id, n.x + n.w / 2); last.set(id, n.id) })
  const dot = (id: string, y: number) => { const d = mkNode('process', X.get(id)! - 6, y, ''); d.shape = 'ellipse'; d.w = 12; d.h = 12; d.text = ''; nodes.push(d); edges.push({ id: uid(), from: last.get(id)!, to: d.id, dashed: true, arrow: false }); last.set(id, d.id); return d.id }
  let y = 100
  for (const m of msgs) {
    if (m.a === m.b) { const a = dot(m.a, y), b = dot(m.b, y + 30); edges.push({ id: uid(), from: a, to: b, label: m.t }); y += 70; continue }
    const a = dot(m.a, y), b = dot(m.b, y); edges.push({ id: uid(), from: a, to: b, label: m.t, dashed: m.dashed }); y += 64
  }
  return { nodes, edges, dir: 'TB', warnings, keep: true }
}
export function parseOther(src: string): Other | null {
  const h = clean(src)[0] ?? ''
  return /^erDiagram/i.test(h) ? parseEr(src) : /^classDiagram/i.test(h) ? parseClass(src) : /^sequenceDiagram/i.test(h) ? parseSequence(src) : null
}
