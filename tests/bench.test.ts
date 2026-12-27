import { it } from 'vitest'
import { layout } from '../src/engine/layout'
import { lint } from '../src/engine/lint'
import { parseMermaid, toMermaid } from '../src/engine/mermaid'
import { buildScene } from '../src/engine/spatial'
import { simulate } from '../src/engine/sim'
import { mkNode, uid, type DEdge } from '../src/engine/types'
// Run with: BENCH=1 npx vitest run tests/bench.test.ts   (prints a markdown table)
it.skipIf(!process.env.BENCH)('benchmark', async () => {
  const rows: string[] = ['| nodes | edges | dagre layout | force layout (max 1000) | lint | mermaid parse | mermaid export | 3D scene | simulate |', '|---|---|---|---|---|---|---|---|---|']
  const t = <T,>(f: () => T) => { const s = performance.now(); f(); return Math.round(performance.now() - s) + ' ms' }
  for (const n of [100, 500, 1000, 5000]) {
    const nodes = Array.from({ length: n }, (_, i) => mkNode(i % 7 === 3 ? 'decision' : 'process', 0, 0, 'Step ' + i)); nodes[0].kind = 'start'
    const edges: DEdge[] = nodes.slice(1).map((x, i) => ({ id: uid(), from: nodes[Math.floor(i / 2)].id, to: x.id, arrow: true }))
    const pos = layout(nodes, edges, 'TB'); nodes.forEach(x => { x.x = pos[x.id].x; x.y = pos[x.id].y })
    const src = toMermaid(nodes, edges)
    rows.push(`| ${n} | ${edges.length} | ${t(() => layout(nodes, edges, 'TB'))} | ${n <= 1000 ? t(() => layout(nodes, edges, 'force')) : 'skipped'} | ${t(() => lint(nodes, edges))} | ${t(() => parseMermaid(src))} | ${t(() => toMermaid(nodes, edges))} | ${t(() => buildScene(nodes, edges))} | ${t(() => simulate(nodes, edges, {}, { maxSteps: 500 }))} |`)
  }
  (await import('node:fs')).writeFileSync('docs/bench-output.md', rows.join('\n') + '\n')
}, 300000)
