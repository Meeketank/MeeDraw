// Importers for other diagram text formats. Each returns nodes+edges (positions are set later by layout).
import type { DNode, DEdge } from './types'
import { mkNode, uid, type Kind } from './types'
import { parseMermaid } from './mermaid'
export interface Imported { nodes: DNode[]; edges: DEdge[]; warnings: string[]; format: string; keep?: boolean; dir?: string }
function graph() { const nodes = new Map<string, DNode>(), edges: DEdge[] = []
  const node = (key: string, text?: string, kind?: Kind) => { let n = nodes.get(key); if (!n) { n = mkNode(kind ?? 'process', 0, 0, text ?? key); n.id = key.replace(/[^\w]/g, '_') + '_' + nodes.size; nodes.set(key, n) } else if (text) n.text = text; if (kind) { const m = mkNode(kind, 0, 0); n.kind = kind; n.shape = m.shape } return n }
  const link = (a: DNode, b: DNode, label?: string, dashed?: boolean) => edges.push({ id: uid(), from: a.id, to: b.id, label, dashed, arrow: true })
  return { nodes, edges, node, link, out: (format: string, warnings: string[]): Imported => ({ nodes: [...nodes.values()], edges, warnings, format }) } }
const unq = (s: string) => s.trim().replace(/^"(.*)"$/, '$1')
const DOT_SHAPE: Record<string, Kind> = { diamond: 'decision', cylinder: 'database', ellipse: 'process', oval: 'process', box: 'process', hexagon: 'io', doublecircle: 'end', circle: 'start', note: 'note', house: 'service' }
export function parseDot(src: string): Imported {
  const g = graph(), warnings: string[] = []
  const body = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$|#.*$/gm, '')
  if (!/^\s*(strict\s+)?(di)?graph\b/i.test(body)) throw new Error('Not a Graphviz DOT file (expected "digraph" or "graph")')
  const inner = body.slice(body.indexOf('{') + 1, body.lastIndexOf('}')); if (body.indexOf('{') < 0) throw new Error('Missing { in DOT file')
  const attrs = (s?: string) => { const o: Record<string, string> = {}; (s ?? '').replace(/(\w+)\s*=\s*("([^"]*)"|[^\s,\]]+)/g, (_, k, v, q) => (o[k] = q ?? v, '')); return o }
  for (const st of inner.split(/;|\n/).map(x => x.trim()).filter(Boolean)) {
    if (/^(subgraph|rankdir|node\s*\[|edge\s*\[|graph\s*\[|[{}])/i.test(st) || /^\w+\s*=/.test(st)) { if (/^subgraph/i.test(st)) warnings.push('Subgraphs are flattened'); continue }
    const am = st.match(/\[(.*)\]\s*$/), a = attrs(am?.[1]), main = (am ? st.slice(0, am.index) : st).trim()
    const parts = main.split(/\s*-[->]\s*/).map(unq).filter(Boolean)
    if (parts.length === 1) { g.node(parts[0], a.label, DOT_SHAPE[a.shape]); continue }
    for (let i = 0; i < parts.length - 1; i++) g.link(g.node(parts[i]), g.node(parts[i + 1]), a.label, a.style === 'dashed')
  }
  if (!g.nodes.size) throw new Error('No nodes found in the DOT file'); return g.out('Graphviz DOT', warnings)
}
export function toDot(nodes: DNode[], edges: DEdge[]): string {
  const q = (s: string) => '"' + s.replace(/"/g, '\\"') + '"', sh: Partial<Record<Kind, string>> = { decision: 'diamond', database: 'cylinder', start: 'circle', end: 'doublecircle', io: 'hexagon', note: 'note' }
  return ['digraph G {', '  rankdir=TB;', ...nodes.map(n => `  ${q(n.id)} [label=${q(n.text)}${sh[n.kind] ? ` shape=${sh[n.kind]}` : ' shape=box'}];`), ...edges.map(e => `  ${q(e.from)} -> ${q(e.to)}${e.label || e.dashed ? ` [${e.label ? 'label=' + q(e.label) : ''}${e.dashed ? ' style=dashed' : ''}]` : ''};`), '}'].join('\n')
}
export function parseCsvEdges(src: string): Imported {
  const g = graph(), rows: string[][] = []
  for (const line of src.split(/\r?\n/)) { if (!line.trim()) continue; const cells: string[] = []; line.replace(/("([^"]|"")*"|[^,]*)(,|$)/g, (m, c) => { if (m) cells.push(c.replace(/^"|"$/g, '').replace(/""/g, '"')); return '' }); rows.push(cells.slice(0, Math.ceil(cells.length))) }
  if (rows.length < 2) throw new Error('CSV needs a header and at least one row')
  const head = rows[0].map(h => h.trim().toLowerCase()), fi = head.findIndex(h => /^(from|source|parent)$/.test(h)), ti = head.findIndex(h => /^(to|target|child)$/.test(h)), li = head.findIndex(h => /^(label|name|relation)$/.test(h))
  const [f, t] = fi >= 0 && ti >= 0 ? [fi, ti] : [0, 1]; if (rows[0].length < 2) throw new Error('CSV needs at least two columns (from, to)')
  for (const r of rows.slice(1)) { if (!r[f]?.trim() || !r[t]?.trim()) continue; g.link(g.node(r[f].trim()), g.node(r[t].trim()), li >= 0 ? r[li]?.trim() || undefined : undefined) }
  if (!g.edges.length) throw new Error('No rows with both a from and a to value'); return g.out('CSV edge list', fi >= 0 ? [] : ['No from/to headers found, used the first two columns'])
}
/** PlantUML subset: activity-style `A -> B : label`, `(*) --> A`, and `start`/`:step;`/`stop` lines. */
export function parsePlantUml(src: string): Imported {
  const g = graph(), warnings: string[] = []
  if (!/@startuml/i.test(src)) throw new Error('Not a PlantUML file (missing @startuml)')
  let prev: DNode | undefined
  for (const raw of src.split(/\r?\n/)) { const l = raw.trim(); if (!l || /^(@|'|skinparam|title|!)/i.test(l)) continue
    if (/^start$/i.test(l)) { prev = g.node('Start', 'Start', 'start'); continue } if (/^(stop|end)$/i.test(l)) { const e = g.node('End', 'End', 'end'); if (prev) g.link(prev, e); prev = e; continue }
    const act = l.match(/^:(.*);$/); if (act) { const n = g.node(act[1].trim() + '#' + g.nodes.size, act[1].trim()); if (prev) g.link(prev, n); prev = n; continue }
    const m = l.match(/^(\(\*\)|[\w\s"]+?)\s*(-+>|\.+>|-+\|>)\s*(\(\*\)|[\w\s"]+?)\s*(?::\s*(.*))?$/)
    if (m) { const nm = (s: string) => (s === '(*)' ? 'Start' : unq(s)); g.link(g.node(nm(m[1]), undefined, m[1] === '(*)' ? 'start' : undefined), g.node(nm(m[3]), undefined, m[3] === '(*)' ? 'end' : undefined), m[4]?.trim(), m[2].startsWith('.')); continue }
    warnings.push(`Skipped: ${l.slice(0, 50)}`) }
  if (!g.edges.length) throw new Error('No connections found. Supported: A -> B : label, :step; lines with start/stop'); return g.out('PlantUML (subset)', warnings.slice(0, 8))
}
/** Sniff by file name and content. Mermaid code inside Markdown fences is supported. */
export function importText(name: string, text: string): Imported {
  const n = name.toLowerCase()
  if (/\.(dot|gv)$/.test(n) || /^\s*(strict\s+)?di?graph\b/i.test(text)) return parseDot(text)
  if (/\.csv$/.test(n)) return parseCsvEdges(text)
  if (/\.(puml|plantuml)$/.test(n) || /@startuml/i.test(text)) return parsePlantUml(text)
  const fence = text.match(/```mermaid\s*([\s\S]*?)```/), src = fence ? fence[1] : text, p = parseMermaid(src)
  return { nodes: p.nodes, edges: p.edges, warnings: p.warnings, format: 'Mermaid', keep: p.keep, dir: p.dir }
}
