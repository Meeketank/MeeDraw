// Meaningful 3D placement: architecture diagrams stack into tiers, flows lie flat and read left-to-right as steps.
import type { DNode, DEdge, Kind } from './types'
import { depths } from './layout'
export interface Tier { y: number; name: string }
export interface Placed { id: string; x: number; y: number; z: number; step: number; tier: number }
export interface Scene { mode: 'architecture' | 'flow'; placed: Placed[]; tiers: Tier[]; half: { x: number; z: number } }
export const TIER_OF: Partial<Record<Kind, number>> = { actor: 3, cloud: 3, service: 2, io: 2, process: 2, decision: 2, start: 2, end: 2, note: 2, text: 2, queue: 1, database: 0 }
export const TIER_NAMES = ['Data', 'Messaging', 'Services', 'Users and clients']
const PX = 0.02 // world units per diagram pixel
/** Push nodes of one tier apart until boxes (plus margin) no longer overlap. Deterministic. */
export function separate(pts: { x: number; z: number }[], minX = 3.1, minZ = 2.2, iters = 80) {
  for (let it = 0; it < iters; it++) { let moved = false
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const dx = pts[j].x - pts[i].x, dz = pts[j].z - pts[i].z, ox = minX - Math.abs(dx), oz = minZ - Math.abs(dz)
      if (ox <= 0 || oz <= 0) continue; moved = true
      if (ox < oz) { const m = (ox / 2 + 0.01) * (dx >= 0 ? 1 : -1); pts[i].x -= m; pts[j].x += m } else { const m = (oz / 2 + 0.01) * (dz >= 0 ? 1 : -1); pts[i].z -= m; pts[j].z += m } }
    if (!moved) break }
}
export function buildScene(nodes: DNode[], edges: DEdge[], gap = 3): Scene {
  const arch = nodes.filter(n => ['database', 'service', 'queue', 'actor', 'cloud'].includes(n.kind)).length >= 2
  const step = depths(nodes, edges)
  const cx = nodes.length ? (Math.min(...nodes.map(n => n.x)) + Math.max(...nodes.map(n => n.x + n.w))) / 2 : 0, cy = nodes.length ? (Math.min(...nodes.map(n => n.y)) + Math.max(...nodes.map(n => n.y + n.h))) / 2 : 0
  const used = new Set<number>()
  const placed = nodes.map(n => { const t = arch ? TIER_OF[n.kind] ?? 2 : 0; used.add(t); return { id: n.id, x: (n.x + n.w / 2 - cx) * PX, z: (n.y + n.h / 2 - cy) * PX, y: t * gap, step: step[n.id] ?? 0, tier: t } })
  const byTier = new Map<number, typeof placed>(); placed.forEach(p => { if (!byTier.has(p.tier)) byTier.set(p.tier, []); byTier.get(p.tier)!.push(p) }); byTier.forEach(g => separate(g))
  const tiers = arch ? [...used].sort().map(t => ({ y: t * gap, name: TIER_NAMES[t] })) : []
  return { mode: arch ? 'architecture' : 'flow', placed, tiers, half: { x: Math.max(3, ...placed.map(p => Math.abs(p.x))) + 2, z: Math.max(3, ...placed.map(p => Math.abs(p.z))) + 2 } }
}
