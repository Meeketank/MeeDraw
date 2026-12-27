// Own parser for the flowchart subset (round-trips); the real mermaid library renders/validates in the UI.
import type { DNode, DEdge, Kind } from './types'
import { mkNode, uid } from './types'
const SH: [RegExp, Kind, string, string][] = [
  [/^\(\[(.*)\]\)$/, 'start', '([', '])'], [/^\[\((.*)\)\]$/, 'database', '[(', ')]'], [/^\(\((.*)\)\)$/, 'cloud', '((', '))'],
  [/^\{\{(.*)\}\}$/, 'io', '{{', '}}'], [/^\{(.*)\}$/, 'decision', '{', '}'], [/^\((.*)\)$/, 'service', '(', ')'], [/^\[\/(.*)\/\]$/, 'io', '[/', '/]'], [/^\[(.*)\]$/, 'process', '[', ']']]
export interface Parsed { nodes: DNode[]; edges: DEdge[]; dir: string; warnings: string[] }
export function parseMermaid(src: string): Parsed {
  const nodes = new Map<string, DNode>(), edges: DEdge[] = [], warnings: string[] = []
  const lines = src.replace(/%%.*$/gm, '').split(/\n|;/).map(l => l.trim()).filter(Boolean)
  const head = lines.shift() ?? ''
  const hm = head.match(/^(?:flowchart|graph)\s*(TB|TD|BT|LR|RL)?/i)
  if (!hm) throw new Error('Only flowchart/graph diagrams can be edited visually. Other types are kept as source.')
  const dir = (hm[1] || 'TD').toUpperCase()
  const ref = (s: string): string => {
    const m = s.trim().match(/^([\w.-]+)\s*(.*)$/); if (!m) throw new Error(`Cannot read "${s}"`)
    const [, id, rest] = m; let n = nodes.get(id)
    if (!n) { n = mkNode('process', 0, 0, id); n.id = id; nodes.set(id, n) }
    if (rest) { let hit = false; for (const [re, kind, ,] of SH) { const mm = rest.match(re); if (mm) { n.kind = kind; n.text = mm[1].replace(/^"|"$/g, ''); n.shape = mkNode(kind, 0, 0).shape; hit = true; break } } if (!hit) warnings.push(`Unsupported node syntax: ${s}`) }
    if (n.kind === 'process' && rest) { if (/\b(queue|topic|kafka|broker|stream)\b/i.test(n.text)) { n.kind = 'queue'; n.shape = mkNode('queue', 0, 0).shape } }
    return id
  }
  for (const line of lines) {
    if (/^(subgraph|end|style|classDef|class|linkStyle|click)\b/.test(line)) { warnings.push(`Kept as source only: ${line}`); continue }
    const parts = line.split(/\s*(-->|---|-\.->|==>)\s*(?:\|([^|]*)\|)?\s*/)
    // parts: n, op, label, n, op, label, n ...
    if (parts.length === 1) { ref(parts[0]); continue }
    let prev = ref(parts[0])
    for (let i = 1; i < parts.length; i += 3) { const op = parts[i], label = parts[i + 1], to = ref(parts[i + 2]); edges.push({ id: uid(), from: prev, to, label: label?.trim() || undefined, dashed: op === '-.->', arrow: op !== '---' }); prev = to }
  }
  return { nodes: [...nodes.values()], edges, dir, warnings }
}
export function toMermaid(nodes: DNode[], edges: DEdge[], dir = 'TD'): string {
  const out = [`flowchart ${dir}`], idOf = new Map<string, string>()
  nodes.forEach((n, i) => idOf.set(n.id, /^[A-Za-z_][\w]*$/.test(n.id) ? n.id : 'n' + i))
  for (const n of nodes.filter(n => n.kind !== 'frame')) { const [, , o, c] = SH.find(s => s[1] === n.kind) ?? SH[SH.length - 1]; out.push(`  ${idOf.get(n.id)}${o}${(n.text || ' ').replace(/[\[\]{}()|"]/g, ' ')}${c}`) }
  for (const e of edges) { const a = idOf.get(e.from), b = idOf.get(e.to); if (!a || !b) continue; out.push(`  ${a} ${e.dashed ? '-.->' : e.arrow === false ? '---' : '-->'}${e.label ? `|${e.label.replace(/\|/g, '/')}|` : ''} ${b}`) }
  return out.join('\n')
}
