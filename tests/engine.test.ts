import { describe, it, expect } from 'vitest'
import { simplify, recognise, solidify, traceBitmap, convertStroke } from '../src/engine/sketch'
import { evaluate, runAssignments } from '../src/engine/expr'
import { parseMermaid, toMermaid } from '../src/engine/mermaid'
import { simulate } from '../src/engine/sim'
import { textToDiagram } from '../src/engine/text2diagram'
import { layout, beautify } from '../src/engine/layout'
import { lint, findCycles } from '../src/engine/lint'
import { mkNode } from '../src/engine/types'

const circle = (cx: number, cy: number, r: number, n = 60) => Array.from({ length: n + 1 }, (_, i) => [cx + r * Math.cos((i / n) * 6.283) + Math.sin(i) * 1.5, cy + r * Math.sin((i / n) * 6.283)])
const wobblyLine = Array.from({ length: 40 }, (_, i) => [i * 5, 100 + Math.sin(i) * 2])
describe('sketch', () => {
  it('simplifies a wobbly line to two points', () => expect(simplify(wobblyLine, 4)).toHaveLength(2))
  it('recognises line, ellipse, rect', () => {
    expect(recognise(wobblyLine).type).toBe('line')
    expect(recognise(circle(100, 100, 50)).type).toBe('ellipse')
    const r = [...Array.from({ length: 20 }, (_, i) => [i * 10, 0]), ...Array.from({ length: 12 }, (_, i) => [190, i * 10]), ...Array.from({ length: 20 }, (_, i) => [190 - i * 10, 110]), ...Array.from({ length: 12 }, (_, i) => [0, 110 - i * 10])]
    expect(recognise(r).type).toBe('rect')
  })
  it('recognises an arrow and a triangle', () => {
    const shaft = Array.from({ length: 20 }, (_, i) => [i * 10, 0]); const hook = [[190, 0], [175, 10], [190, 0], [175, -10]]
    expect(['arrow', 'polyline']).toContain(recognise([...shaft, ...hook]).type)
    const tri = [[0, 100], [50, 0], [100, 100], [50, 100], [0, 100]].flatMap((p, i, a) => i ? Array.from({ length: 10 }, (_, k) => [a[i - 1][0] + ((p[0] - a[i - 1][0]) * k) / 10, a[i - 1][1] + ((p[1] - a[i - 1][1]) * k) / 10]) : [])
    expect(recognise(tri).type).toBe('triangle')
  })
  it('convertStroke makes a node from a circle and keeps stroke untouched', () => {
    const s = { id: 's', pts: circle(100, 100, 50), color: '#000', size: 3, tool: 'pen' as const }
    const r = convertStroke(s)!; expect(r.nodes[0].shape).toBe('ellipse'); expect(s.pts.length).toBe(61)
  })
  it('solidify reduces points', () => expect(solidify({ id: 'a', pts: wobblyLine, color: '#000', size: 2, tool: 'pencil' }).pts.length).toBeLessThan(5))
  it('traces a filled rectangle outline from a bitmap', () => {
    const w = 40, h = 30, g = new Uint8Array(w * h).fill(255)
    for (let y = 5; y < 25; y++) for (let x = 8; x < 32; x++) g[y * w + x] = 0
    const t = traceBitmap(g, w, h); expect(t.length).toBe(1); expect(t[0].length).toBeGreaterThanOrEqual(4); expect(t[0].length).toBeLessThanOrEqual(8)
  })
})
describe('expr', () => {
  it('evaluates safely', () => { expect(evaluate('1 + 2 * 3', {})).toBe(7); expect(evaluate('x > 2 && !(x == 5)', { x: 4 })).toBe(true); expect(evaluate('"a" + 1', {})).toBe('a1') })
  it('rejects unknown vars and code', () => { expect(() => evaluate('process', {})).toThrow(); expect(() => evaluate('1/0', {})).toThrow(); expect(() => evaluate('constructor.constructor("x")()', {})).toThrow() })
  it('assignments', () => expect(runAssignments('x = 2; x += 3', {}).x).toBe(5))
})
describe('mermaid', () => {
  const src = 'flowchart TD\n A([Start]) --> B{Is ok?}\n B -->|Yes| C[Do it]\n B -->|No| D[(Store)]\n C --> E([End])'
  it('parses', () => { const p = parseMermaid(src); expect(p.nodes).toHaveLength(5); expect(p.edges).toHaveLength(4); expect(p.nodes.find(n => n.id === 'B')!.kind).toBe('decision'); expect(p.edges[1].label).toBe('Yes') })
  it('round trips', () => { const a = parseMermaid(src), b = parseMermaid(toMermaid(a.nodes, a.edges)); expect(b.nodes.map(n => [n.id, n.kind, n.text])).toEqual(a.nodes.map(n => [n.id, n.kind, n.text])); expect(b.edges.map(e => [e.from, e.to, e.label])).toEqual(a.edges.map(e => [e.from, e.to, e.label])) })
  it('rejects non-flowchart with a helpful error', () => expect(() => parseMermaid('gantt\ntitle x')).toThrow(/kept as source/))
  it('chains', () => expect(parseMermaid('graph LR\nA-->B-->C').edges).toHaveLength(2))
})
describe('simulation', () => {
  const g = () => { const p = parseMermaid('flowchart TD\nS([Start]) --> I[i = 0]\nI --> D{i < 3}\nD -->|yes| P[print i]\nP --> N[i = i + 1]\nN --> D\nD -->|no| E([End])'); return p }
  it('runs a loop and prints', () => { const p = g(), r = simulate(p.nodes, p.edges); expect(r.status).toBe('done'); expect(r.steps.filter(s => s.out).map(s => s.out)).toEqual(['0', '1', '2']) })
  it('stops on infinite loops', () => { const p = parseMermaid('flowchart TD\nS([Start]) --> A[x = 1]\nA --> A2[x = 2]\nA2 --> A'); expect(simulate(p.nodes, p.edges, {}, { maxSteps: 50 }).status).toBe('limit') })
  it('reports errors', () => { const p = parseMermaid('flowchart TD\nS([Start]) --> D{nope > 1}\nD -->|yes| E([End])'); expect(simulate(p.nodes, p.edges).error).toMatch(/Unknown variable/) })
})
describe('text to diagram', () => {
  it('builds a branching flow with assumptions', () => {
    const r = textToDiagram('User enters email, then verify the email. If the code is correct, open the dashboard else show error. Finish')
    expect(r.nodes.some(n => n.kind === 'decision')).toBe(true); expect(r.edges.length).toBeGreaterThan(3); expect(r.nodes[0].kind).toBe('start')
  })
})
describe('layout and lint', () => {
  const p = parseMermaid('flowchart TD\nA-->B\nA-->C\nB-->D\nC-->D')
  it('layered layout puts A above D', () => { const pos = layout(p.nodes, p.edges, 'TB'); expect(pos.A.y).toBeLessThan(pos.D.y) })
  it('LR layout puts A left of D', () => { const pos = layout(p.nodes, p.edges, 'LR'); expect(pos.A.x).toBeLessThan(pos.D.x) })
  it('every layout returns finite positions', () => { for (const k of ['TB', 'LR', 'BT', 'RL', 'radial', 'circular', 'grid', 'force'] as const) { const pos = layout(p.nodes, p.edges, k); expect(Object.values(pos).every(v => Number.isFinite(v.x) && Number.isFinite(v.y))).toBe(true); expect(Object.keys(pos)).toHaveLength(4) } })
  it('beautify keeps count', () => expect(beautify(p.nodes, p.edges).nodes).toHaveLength(4))
  it('finds cycles, orphans, dup labels', () => {
    const a = mkNode('process', 0, 0, 'X'), b = mkNode('process', 0, 0, 'X'), c = mkNode('process', 0, 0, 'Y')
    const e = [{ id: '1', from: a.id, to: b.id }, { id: '2', from: b.id, to: a.id }]
    expect(findCycles([a, b], e)).toHaveLength(1)
    const m = lint([a, b, c], e).map(i => i.msg).join('|'); expect(m).toMatch(/not connected/); expect(m).toMatch(/Duplicate/); expect(m).toMatch(/Loop/)
  })
})
import { parseDot, toDot, parseCsvEdges, parsePlantUml, importText } from '../src/engine/importers'
describe('importers', () => {
  it('DOT parse and export round trip', () => { const r = parseDot('digraph G { a [label="Start" shape=circle]; b [shape=diamond]; a -> b [label="go"]; b -> c; }'); expect(r.nodes).toHaveLength(3); expect(r.edges[0].label).toBe('go'); expect(r.nodes[1].kind).toBe('decision'); const t = parseDot(toDot(r.nodes, r.edges)); expect(t.edges).toHaveLength(2) })
  it('DOT rejects garbage', () => expect(() => parseDot('hello')).toThrow(/DOT/))
  it('CSV with headers and quoted commas', () => { const r = parseCsvEdges('from,to,label\n"A, Inc",B,owns\nB,C,'); expect(r.edges).toHaveLength(2); expect(r.nodes.map(n => n.text)).toContain('A, Inc'); expect(r.edges[0].label).toBe('owns') })
  it('PlantUML', () => { const r = parsePlantUml('@startuml\nstart\n:Enter email;\n:Send code;\nstop\n@enduml'); expect(r.nodes).toHaveLength(4); expect(r.edges).toHaveLength(3); const s = parsePlantUml('@startuml\nA -> B : hi\n@enduml'); expect(s.edges[0].label).toBe('hi') })
  it('sniffs mermaid in markdown', () => expect(importText('x.md', 'text\n```mermaid\nflowchart TD\nA-->B\n```').edges).toHaveLength(1))
})
describe('frames', () => {
  it('are ignored by layout, lint, simulation, mermaid', () => {
    const f = mkNode('frame', 0, 0, 'Lane A'), a = mkNode('start', 0, 0, 'Start'), b = mkNode('end', 0, 0, 'End'), e = [{ id: '1', from: a.id, to: b.id }]
    expect(Object.keys(layout([f, a, b], e, 'TB'))).toHaveLength(2); expect(beautify([f, a, b], e).nodes).toHaveLength(2)
    expect(lint([f, a, b], e).some(i => i.msg.includes('Lane'))).toBe(false); expect(simulate([f, a, b], e).status).toBe('done'); expect(toMermaid([f, a, b], e)).not.toMatch(/Lane/)
  })
})
import { AGENTS } from '../src/engine/agents'
import { emptyDoc } from '../src/engine/types'
describe('agents', () => {
  it('propose without changing, and apply label + start fixes', () => {
    const d = emptyDoc(); const p = parseMermaid('flowchart TD\nA[Enter] --> B{Ok?}\nB --> C[Yes path]\nB --> D[No path]'); d.nodes = p.nodes; d.edges = p.edges
    const before = JSON.stringify(d), props = AGENTS.find(a => a.id === 'critic')!.run(d); expect(JSON.stringify(d)).toBe(before)
    const label = props.find(x => /Label the branches/.test(x.title))!, start = props.find(x => /Start/.test(x.title))!; label.apply!(d); start.apply!(d)
    expect(d.edges.filter(e => e.from === 'B').map(e => e.label)).toEqual(['Yes', 'No']); expect(d.nodes.some(n => n.kind === 'start')).toBe(true)
  })
  it('layout advisor and docs agent', () => { const d = emptyDoc(); const p = parseMermaid('flowchart TD\nA-->B\nB-->C'); d.nodes = p.nodes; d.edges = p.edges; expect(AGENTS[1].run(d)[0].apply).toBeTypeOf('function'); expect(AGENTS[2].run(d)[0].output).toMatch(/^# /) })
})

import { polyPoints } from '../src/engine/geom'
import { toSvg } from '../src/engine/exporters'
import { mkNode as mk } from '../src/engine/types'
describe('library shapes', () => {
  it('draw and export every extra shape', () => {
    for (const s of ['triangle', 'para', 'pent', 'cross', 'star']) expect(polyPoints(s, 0, 0, 100, 60)!.split(' ').length).toBeGreaterThan(2)
    const d = emptyDoc(); for (const s of ['triangle', 'star', 'doc', 'cross']) { const n = mk('process', 0, 0, s); n.shape = s as never; d.nodes.push(n) }
    const svg = toSvg(d); expect((svg.match(/<polygon/g) ?? []).length).toBe(3); expect(svg).toContain('<path')
  })
})

import { placed } from '../src/engine/mermaid'
describe('other diagram types', () => {
  it('reads ER as tables', () => {
    const p = parseMermaid('erDiagram\n CUSTOMER ||--o{ ORDER : places\n CUSTOMER {\n  string name\n  int id PK\n }')
    expect(p.nodes.map(n => n.kind)).toEqual(['table', 'table']); expect(p.nodes[0].text).toContain('int | id | PK'); expect(p.edges[0].label).toBe('places (1 to many)')
    expect(placed(p)[0].w).toBe(p.nodes[0].w)
  })
  it('reads class diagrams with inheritance direction', () => {
    const p = parseMermaid('classDiagram\n class Animal {\n +name\n +eat()\n }\n Animal <|-- Dog\n Dog : +bark()')
    expect(p.edges[0]).toMatchObject({ from: 'Dog', to: 'Animal' }); expect(p.nodes.find(n => n.id === 'Dog')!.text).toContain('+bark()')
  })
  it('reads sequence diagrams with lifelines and ordered messages', () => {
    const p = parseMermaid('sequenceDiagram\n participant A as Alice\n A->>B: hi\n B-->>A: ok\n A->>A: think')
    expect(p.keep).toBe(true); expect(p.edges.filter(e => e.label).map(e => e.label)).toEqual(['hi', 'ok', 'think'])
    const ys = p.nodes.filter(n => n.w === 12).map(n => n.y); expect(ys[0]).toBe(ys[1]); expect(ys[2]).toBeGreaterThan(ys[0])
  })
})
