// Optional AI. Provider independent; the app works fully without it. Keys stay in this browser only.
import type { Generated } from './text2diagram'
import { mkNode, uid, type Kind } from './types'
export interface AiConfig { kind: 'openai' | 'ollama'; baseUrl: string; model: string; apiKey?: string }
export const loadAi = (): AiConfig | null => { try { return JSON.parse(localStorage.getItem('md.ai') || 'null') } catch { return null } }
export const saveAi = (c: AiConfig | null) => c ? localStorage.setItem('md.ai', JSON.stringify(c)) : localStorage.removeItem('md.ai')
const SYS = 'Return ONLY JSON: {"nodes":[{"id":"a","label":"..","kind":"start|process|decision|end|database|service|io"}],"edges":[{"from":"a","to":"b","label":""}],"assumptions":["..."]}. Do not invent steps the user did not imply; list guesses in assumptions.'
export async function aiGenerate(cfg: AiConfig, prompt: string, signal?: AbortSignal): Promise<Generated> {
  const url = cfg.kind === 'ollama' ? cfg.baseUrl.replace(/\/$/, '') + '/api/chat' : cfg.baseUrl.replace(/\/$/, '') + '/chat/completions'
  const body = cfg.kind === 'ollama' ? { model: cfg.model, stream: false, format: 'json', messages: [{ role: 'system', content: SYS }, { role: 'user', content: prompt }] }
    : { model: cfg.model, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: SYS }, { role: 'user', content: prompt }] }
  const r = await fetch(url, { method: 'POST', signal, headers: { 'content-type': 'application/json', ...(cfg.apiKey ? { authorization: 'Bearer ' + cfg.apiKey } : {}) }, body: JSON.stringify(body) })
  if (!r.ok) throw new Error(`AI provider answered ${r.status}`)
  const j = await r.json(); return parseAiJson(cfg.kind === 'ollama' ? j.message?.content : j.choices?.[0]?.message?.content)
}
export function parseAiJson(text: string): Generated {
  let j: { nodes?: { id: string; label: string; kind?: string }[]; edges?: { from: string; to: string; label?: string }[]; assumptions?: string[] }
  try { j = JSON.parse(text.replace(/^```(?:json)?|```$/g, '').trim()) } catch { throw new Error('The AI did not return valid JSON') }
  if (!Array.isArray(j.nodes) || !j.nodes.length) throw new Error('The AI returned no nodes')
  const ok: Kind[] = ['start', 'process', 'decision', 'end', 'database', 'service', 'io'], map = new Map<string, string>()
  const nodes = j.nodes.slice(0, 200).map(n => { const m = mkNode(ok.includes(n.kind as Kind) ? (n.kind as Kind) : 'process', 0, 0, String(n.label ?? n.id).slice(0, 120)); map.set(String(n.id), m.id); return m })
  const edges = (j.edges ?? []).filter(e => map.has(String(e.from)) && map.has(String(e.to))).map(e => ({ id: uid(), from: map.get(String(e.from))!, to: map.get(String(e.to))!, label: e.label ? String(e.label).slice(0, 60) : undefined, arrow: true }))
  return { nodes, edges, assumptions: (j.assumptions ?? []).map(String) }
}
