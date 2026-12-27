// Pencil to clean geometry: simplify, recognise shapes, trace images.
import type { DNode, DEdge, Stroke } from './types'
import { mkNode, uid } from './types'
type P = number[]
const d2 = (a: P, b: P) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2
const dist = (a: P, b: P) => Math.sqrt(d2(a, b))
function segDist(p: P, a: P, b: P) {
  const l = d2(a, b); if (!l) return dist(p, a)
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l))
  return dist(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])])
}
/** Ramer-Douglas-Peucker (iterative, safe for long strokes). */
export function simplify(pts: P[], eps: number): P[] {
  if (pts.length < 3) return pts.slice()
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1
  const st: [number, number][] = [[0, pts.length - 1]]
  while (st.length) {
    const [s, e] = st.pop()!; let m = 0, idx = -1
    for (let i = s + 1; i < e; i++) { const d = segDist(pts[i], pts[s], pts[e]); if (d > m) { m = d; idx = i } }
    if (idx >= 0 && m > eps) { keep[idx] = 1; st.push([s, idx], [idx, e]) }
  }
  return pts.filter((_, i) => keep[i])
}
export const pathLength = (pts: P[]) => pts.reduce((s, p, i) => (i ? s + dist(p, pts[i - 1]) : 0), 0)
export function bounds(pts: P[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 }
}
export type Recognised = { type: 'line'; a: P; b: P } | { type: 'arrow'; a: P; b: P } | { type: 'polyline'; pts: P[] } | { type: 'rect' | 'ellipse' | 'diamond' | 'triangle'; box: ReturnType<typeof bounds> } | { type: 'none' }
/** Recognise a hand drawn stroke. Pure geometry, no AI. */
export function recognise(raw: P[]): Recognised {
  if (raw.length < 3) return { type: 'none' }
  const len = pathLength(raw), bb = bounds(raw), diag = Math.hypot(bb.w, bb.h)
  if (diag < 12) return { type: 'none' }
  const closed = dist(raw[0], raw[raw.length - 1]) < Math.max(18, len * 0.18)
  const s = simplify(raw, Math.max(3, diag * 0.04))
  if (!closed) {
    if (s.length === 2) return { type: 'line', a: s[0], b: s[1] }
    // arrow: long shaft plus a short hook near the end
    if (s.length >= 4 && s.length <= 5) {
      const shaft = dist(s[0], s[1]) > diag * 0.5 ? [s[0], s[1]] : null
      if (shaft && pathLength(s.slice(1)) < diag * 0.6) return { type: 'arrow', a: s[0], b: s[1] }
    }
    return s.length <= 8 ? { type: 'polyline', pts: s } : { type: 'none' }
  }
  const poly = simplify([...raw, raw[0]], Math.max(4, diag * 0.06)); poly.pop()
  if (poly.length === 3) return { type: 'triangle', box: bb }
  if (poly.length === 4) {
    const near = (p: P, q: P) => Math.abs(p[0] - q[0]) < bb.w * 0.2 || Math.abs(p[1] - q[1]) < bb.h * 0.2
    const axis = poly.every((p, i) => near(p, poly[(i + 1) % 4]))
    return { type: axis ? 'rect' : 'diamond', box: bb }
  }
  if (poly.length >= 5 && poly.length <= 5 + 1 && bb.w > 0 && bb.h > 0) {
    // 5-6 corners of a squarish loop is still a rectangle with rounded corners
    const fillRatio = len / (2 * (bb.w + bb.h)); if (fillRatio > 0.82 && fillRatio < 1.15 && poly.length === 5) return { type: 'rect', box: bb }
  }
  // ellipse test: radius spread around centroid fitted ellipse
  const cx = bb.x0 + bb.w / 2, cy = bb.y0 + bb.h / 2, rx = bb.w / 2 || 1, ry = bb.h / 2 || 1
  const err = raw.reduce((e, p) => e + Math.abs(Math.hypot((p[0] - cx) / rx, (p[1] - cy) / ry) - 1), 0) / raw.length
  return err < 0.2 ? { type: 'ellipse', box: bb } : { type: 'none' }
}
/** Convert a stroke into a clean node or a straightened solid line. Original stroke stays, hidden. */
export function convertStroke(s: Stroke): { nodes: DNode[]; edges: DEdge[]; strokes: Stroke[] } | null {
  const r = recognise(s.pts)
  const out = { nodes: [] as DNode[], edges: [] as DEdge[], strokes: [] as Stroke[] }
  const line = (pts: P[]) => out.strokes.push({ id: uid(), pts, color: s.color, size: Math.max(2, s.size), tool: 'pen', solid: true })
  if (r.type === 'line') line([r.a, r.b])
  else if (r.type === 'arrow') { line([r.a, r.b]); const ang = Math.atan2(r.b[1] - r.a[1], r.b[0] - r.a[0]), h = 14; line([[r.b[0] - h * Math.cos(ang - 0.45), r.b[1] - h * Math.sin(ang - 0.45)], r.b, [r.b[0] - h * Math.cos(ang + 0.45), r.b[1] - h * Math.sin(ang + 0.45)]]) }
  else if (r.type === 'polyline') line(r.pts)
  else if (r.type === 'rect' || r.type === 'ellipse' || r.type === 'diamond' || r.type === 'triangle') {
    const n = mkNode(r.type === 'diamond' ? 'decision' : 'process', r.box.x0, r.box.y0, '')
    n.x = r.box.x0; n.y = r.box.y0; n.w = Math.max(40, r.box.w); n.h = Math.max(30, r.box.h)
    n.shape = r.type === 'ellipse' ? 'ellipse' : r.type === 'diamond' ? 'diamond' : r.type === 'triangle' ? 'hex' : 'rect'; n.stroke = s.color
    out.nodes.push(n)
  } else return null
  return out
}
/** Straighten any stroke into a solid polyline (keeps corners, removes wobble). */
export function solidify(s: Stroke, strength = 0.025): Stroke {
  const bb = bounds(s.pts)
  return { ...s, pts: simplify(s.pts, Math.max(2, Math.hypot(bb.w, bb.h) * strength)), solid: true, tool: 'pen' }
}
/** Trace dark lines in an image into vector polylines (threshold + boundary follow + simplify). */
export function traceBitmap(gray: Uint8Array, w: number, h: number, threshold = 128, eps = 1.4): P[][] {
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && gray[y * w + x] < threshold
  const seen = new Uint8Array(w * h), out: P[][] = []
  const dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!on(x, y) || seen[y * w + x] || on(x - 1, y)) continue // start at left edge of a run
    const pts: P[] = []; let cx = x, cy = y, d = 6, guard = 0
    do {
      pts.push([cx, cy]); seen[cy * w + cx] = 1
      let moved = false
      for (let k = 0; k < 8; k++) {
        const nd = (d + 6 + k) % 8, nx = cx + dirs[nd][0], ny = cy + dirs[nd][1]
        if (on(nx, ny)) { cx = nx; cy = ny; d = nd; moved = true; break }
      }
      if (!moved) break
    } while ((cx !== x || cy !== y) && ++guard < 200000)
    if (pts.length > 12) out.push(simplify(pts, eps))
  }
  return out
}
