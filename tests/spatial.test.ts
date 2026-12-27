import { it, expect } from 'vitest'
import { buildScene } from '../src/engine/spatial'
import { parseMermaid } from '../src/engine/mermaid'
import { layout } from '../src/engine/layout'
const place = (src: string) => { const p = parseMermaid(src), pos = layout(p.nodes, p.edges, 'TB'); return { nodes: p.nodes.map(n => ({ ...n, ...pos[n.id] })), edges: p.edges } }
it('architecture: users above services above data', () => {
  const { nodes, edges } = place('flowchart LR\nU((User)) --> W(Web)\nW --> A(API)\nA --> D[(DB)]\nA --> Q[Queue]')
  const s = buildScene(nodes, edges), y = (id: string) => s.placed.find(p => p.id === id)!.y
  expect(s.mode).toBe('architecture'); expect(y('U')).toBeGreaterThan(y('A')); expect(y('A')).toBeGreaterThan(y('D')); expect(s.tiers.map(t => t.name)).toContain('Data')
})
it('plain flowchart stays flat', () => { const { nodes, edges } = place('flowchart TD\nS([Start]) --> A[Do]\nA --> E([End])'); const s = buildScene(nodes, edges); expect(s.mode).toBe('flow'); expect(new Set(s.placed.map(p => p.y)).size).toBe(1); expect(s.placed.find(p => p.id === 'E')!.step).toBe(2) })
