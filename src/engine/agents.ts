// Small agent framework. Agents are deterministic, read the diagram, and can only PROPOSE changes.
// Applying a proposal is a separate, undoable, logged user action. No agent can write on its own.
import type { Doc } from './types'
import { mkNode, uid } from './types'
import { lint, findCycles } from './lint'
import { depths, layout, type LayoutKind } from './layout'
import { toMarkdown } from './exporters'
export interface Proposal { id: string; title: string; detail: string; apply?: (d: Doc) => void; output?: string }
export interface Agent { id: string; name: string; description: string; permissions: ['read', 'propose']; run: (d: Doc) => Proposal[] }
const P = (title: string, detail: string, apply?: (d: Doc) => void, output?: string): Proposal => ({ id: uid(), title, detail, apply, output })

export const AGENTS: Agent[] = [
  { id: 'critic', name: 'Diagram critic', description: 'Finds missing labels, missing Start, unlabeled decision branches and loose objects.', permissions: ['read', 'propose'],
    run: d => { const out: Proposal[] = []
      d.nodes.filter(n => n.kind === 'decision').forEach(n => { const o = d.edges.filter(e => e.from === n.id); if (o.length === 2 && o.some(e => !e.label)) out.push(P(`Label the branches of "${n.text}"`, 'Sets Yes on the first exit and No on the second. Swap them if the order is wrong.', dd => { const oo = dd.edges.filter(e => e.from === n.id); oo[0].label ||= 'Yes'; oo[1].label ||= 'No' })) })
      if (d.nodes.length > 2 && !d.nodes.some(n => n.kind === 'start')) { const roots = d.nodes.filter(n => !['frame', 'note', 'text'].includes(n.kind) && !d.edges.some(e => e.to === n.id)); if (roots.length) out.push(P('Add a Start node', `Connects a new Start to ${roots.length} entry point${roots.length > 1 ? 's' : ''}.`, dd => { const r = roots[0], s = mkNode('start', r.x, r.y - 110, 'Start'); dd.nodes.push(s); roots.forEach(x => dd.edges.push({ id: uid(), from: s.id, to: x.id, arrow: true })) })) }
      const empty = d.nodes.filter(n => !n.text.trim() && !d.edges.some(e => e.from === n.id || e.to === n.id) && !['frame'].includes(n.kind)); if (empty.length) out.push(P(`Remove ${empty.length} empty unconnected object${empty.length > 1 ? 's' : ''}`, 'They have no text and no connections.', dd => { const ids = new Set(empty.map(n => n.id)); dd.nodes = dd.nodes.filter(n => !ids.has(n.id)) }))
      lint(d.nodes, d.edges).filter(i => i.level !== 'info').forEach(i => out.push(P(i.msg, 'Reported only. Needs your judgement, so there is no automatic fix.'))); return out } },
  { id: 'layout', name: 'Layout advisor', description: 'Recommends a layout direction from the shape of the graph.', permissions: ['read', 'propose'],
    run: d => { const n = d.nodes.filter(x => x.kind !== 'frame'); if (n.length < 3) return []
      const dep = depths(n, d.edges), levels = Math.max(...Object.values(dep)) + 1, cyc = findCycles(n, d.edges).length
      const k: LayoutKind = cyc > 1 && levels < 3 ? 'circular' : n.length / levels > 4 ? 'LR' : 'TB', why = k === 'circular' ? 'It has several loops and little depth.' : k === 'LR' ? 'It is wide and shallow, so left to right uses space better.' : 'It reads as a top to bottom flow.'
      return [P(`Use ${k === 'TB' ? 'top to bottom' : k === 'LR' ? 'left to right' : 'circular'} layout`, why, dd => { const pos = layout(dd.nodes, dd.edges, k); dd.nodes.forEach(x => { if (pos[x.id] && !x.locked) { x.x = pos[x.id].x; x.y = pos[x.id].y } }) })] } },
  { id: 'docs', name: 'Documentation writer', description: 'Writes a Markdown description of the diagram. Changes nothing.', permissions: ['read', 'propose'], run: d => [P('Documentation draft', 'Copy it or download it from Export.', undefined, toMarkdown(d))] },
]
export interface LogEntry { at: number; agent: string; action: 'run' | 'apply' | 'dismiss'; what: string; project: string }
const KEY = 'md.audit'
export const readLog = (): LogEntry[] => { try { return JSON.parse(localStorage.getItem(KEY) || '[]') } catch { return [] } }
export function logAgent(e: Omit<LogEntry, 'at'>) { try { localStorage.setItem(KEY, JSON.stringify([...readLog(), { ...e, at: Date.now() }].slice(-200))) } catch { /* storage blocked: log is best effort */ } }
