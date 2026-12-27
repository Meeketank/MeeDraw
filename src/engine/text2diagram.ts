// Deterministic text to diagram (no AI needed). Handles steps, "if X then A else B", arrows, bullets.
import type { DNode, DEdge } from './types'
import { mkNode, uid } from './types'
export interface Generated { nodes: DNode[]; edges: DEdge[]; assumptions: string[] }
const clean = (s: string) => s.replace(/^[\s\-*•\d.)]+/, '').replace(/[.;]+$/, '').trim()
export function textToDiagram(text: string): Generated {
  const nodes: DNode[] = [], edges: DEdge[] = [], assumptions: string[] = [], byText = new Map<string, DNode>()
  const get = (t: string, kind?: 'decision' | 'start' | 'end') => {
    const k = t.toLowerCase(); let n = byText.get(k)
    if (!n) { n = mkNode(kind ?? (/^(start|begin)$/i.test(t) ? 'start' : /^(end|finish|stop|done)$/i.test(t) ? 'end' : 'process'), 0, 0, t.charAt(0).toUpperCase() + t.slice(1)); byText.set(k, n); nodes.push(n) }
    return n
  }
  const link = (a: DNode, b: DNode, label?: string) => { if (a !== b && !edges.some(e => e.from === a.id && e.to === b.id)) edges.push({ id: uid(), from: a.id, to: b.id, label, arrow: true }) }
  const raw = text.split(/\n|(?<=[.!?])\s+(?=[A-Z])|\bthen\b|->|→|=>/i).map(clean).filter(Boolean)
  let prev: DNode | undefined, last: { dec: DNode; pending: string[] } | undefined
  for (const s of raw) {
    const m = s.match(/^if\s+(.+?)(?:,|\s+then)\s+(.+?)(?:,?\s+(?:else|otherwise)\s+(.+))?$/i)
    if (m) {
      const d = get(m[1].replace(/\?$/, '') + '?', 'decision'); if (prev) link(prev, d)
      link(d, get(clean(m[2])), 'Yes'); if (m[3]) link(d, get(clean(m[3])), 'No')
      else { assumptions.push(`"${m[1]}" has no else branch. Add one if the "No" path matters.`); last = { dec: d, pending: ['No'] } }
      prev = nodes.find(n => n.text.toLowerCase() === clean(m[2]).toLowerCase()) ?? d; continue
    }
    const n = get(s); if (prev) link(prev, n); prev = n
  }
  if (nodes.length && !nodes.some(n => n.kind === 'start')) { const s = mkNode('start', 0, 0, 'Start'); nodes.unshift(s); const first = nodes.find(n => n !== s && !edges.some(e => e.to === n.id)); if (first) link(s, first); assumptions.push('Added a Start node.') }
  void last
  return { nodes, edges, assumptions }
}
