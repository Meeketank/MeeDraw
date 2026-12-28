export type Kind = 'process' | 'start' | 'end' | 'decision' | 'io' | 'service' | 'database' | 'queue' | 'actor' | 'cloud' | 'note' | 'text' | 'frame' | 'table'
export type Shape = 'rect' | 'round' | 'ellipse' | 'diamond' | 'cylinder' | 'note' | 'text' | 'hex' | 'frame' | 'table' | 'triangle' | 'para' | 'star' | 'doc' | 'cross' | 'pent'
export interface DNode { id: string; kind: Kind; shape: Shape; x: number; y: number; w: number; h: number; text: string; fill?: string; stroke?: string; layer?: number; locked?: boolean; notes?: string }
export interface DEdge { id: string; from: string; to: string; label?: string; dashed?: boolean; route?: 'straight' | 'curve' | 'orth'; arrow?: boolean }
export type PenTool = 'pen' | 'pencil' | 'marker' | 'highlighter'
export interface Stroke { id: string; pts: number[][]; color: string; size: number; tool: PenTool; hidden?: boolean; solid?: boolean }
export interface Cam3 { pos: [number, number, number]; target: [number, number, number] }
export interface Doc { id: string; name: string; nodes: DNode[]; edges: DEdge[]; strokes: Stroke[]; bookmarks: { name: string; cam: Cam3 }[]; created: number; updated: number; mermaidSource?: string }
export const uid = () => Math.random().toString(36).slice(2, 10)
export const KIND_SHAPE: Record<Kind, Shape> = { process: 'rect', start: 'round', end: 'round', decision: 'diamond', io: 'hex', service: 'round', database: 'cylinder', queue: 'rect', actor: 'ellipse', cloud: 'ellipse', note: 'note', text: 'text', frame: 'frame', table: 'table' }
export function mkNode(kind: Kind, x: number, y: number, text = ''): DNode {
  const big = kind === 'decision', fr = kind === 'frame', tb = kind === 'table'
  return { id: uid(), kind, shape: KIND_SHAPE[kind], x, y, w: tb ? 200 : fr ? 360 : big ? 150 : 140, h: tb ? 88 : fr ? 240 : big ? 90 : kind === 'text' ? 36 : 60, text: text || (kind === 'text' ? 'Text' : kind === 'frame' ? 'Lane' : kind === 'table' ? 'Table\nName|Type\nid|number' : kind[0].toUpperCase() + kind.slice(1)) }
}
export function emptyDoc(name = 'Untitled'): Doc { const t = Date.now(); return { id: uid(), name, nodes: [], edges: [], strokes: [], bookmarks: [], created: t, updated: t } }
