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
import { separate } from '../src/engine/spatial'
it('separate removes overlaps', () => {
  const pts = Array.from({ length: 12 }, (_, i) => ({ x: (i % 3) * 0.2, z: Math.floor(i / 3) * 0.1 })); separate(pts)
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) expect(Math.abs(pts[i].x - pts[j].x) >= 3.09 || Math.abs(pts[i].z - pts[j].z) >= 2.19).toBe(true)
})
