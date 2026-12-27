import type { DNode, DEdge } from './types'
import { evaluate, runAssignments, type Vars } from './expr'
export interface Step { node: string; vars: Vars; note: string; out?: string }
export interface SimResult { steps: Step[]; status: 'done' | 'error' | 'limit' | 'waiting'; error?: string }
/** Node text conventions: process "x = x + 1", decision "x > 3", output "print x" / "out: x". Branch labels yes/no/true/false or an equal-value. */
export function simulate(all: DNode[], edges: DEdge[], inputs: Vars = {}, opts: { maxSteps?: number; breakpoints?: Set<string> } = {}): SimResult {
  const nodes = all.filter(n => n.kind !== 'frame'), max = opts.maxSteps ?? 500, byId = new Map(nodes.map(n => [n.id, n])), steps: Step[] = []
  let cur: DNode | undefined = nodes.find(n => n.kind === 'start') ?? nodes.find(n => !edges.some(e => e.to === n.id))
  if (!cur) return { steps, status: 'error', error: 'Add a Start node (or a node with no incoming connection)' }
  let vars: Vars = { ...inputs }
  try {
    while (cur && steps.length < max) {
      let note = '', out: string | undefined
      const t = cur.text.trim(), outs = edges.filter(e => e.from === cur!.id)
      let next: DNode | undefined
      if (cur.kind === 'decision') {
        const r = evaluate(t.replace(/\?$/, ''), vars); note = `${t} is ${r}`
        const want = r ? ['yes', 'true', 'y'] : ['no', 'false', 'n']
        const e = outs.find(e => want.includes((e.label ?? '').toLowerCase())) ?? (outs.length === 2 ? outs[r ? 0 : 1] : undefined)
        if (!e) throw new Error(`Decision "${t}" has no ${r ? 'yes' : 'no'} branch`)
        next = byId.get(e.to)
      } else {
        const pm = t.match(/^(?:print|out(?:put)?|show)\s*:?\s*(.+)$/i)
        if (pm) { out = String(evaluate(pm[1], vars)); note = `output ${out}` }
        else if (cur.kind === 'process' && /^[A-Za-z_]\w*\s*[-+*/]?=(?!=)/.test(t)) { vars = runAssignments(t, vars); note = t }
        else note = t
        next = outs[0] ? byId.get(outs[0].to) : undefined
      }
      steps.push({ node: cur.id, vars: { ...vars }, note, out })
      if (cur.kind === 'end') return { steps, status: 'done' }
      if (opts.breakpoints?.has(next?.id ?? '')) return { steps, status: 'waiting' }
      cur = next
    }
  } catch (e) { return { steps, status: 'error', error: (e as Error).message } }
  return { steps, status: cur ? 'limit' : 'done' }
}
