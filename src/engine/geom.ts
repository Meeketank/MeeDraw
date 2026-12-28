import type { DNode, DEdge } from './types'
export const center = (n: DNode) => [n.x + n.w / 2, n.y + n.h / 2]
/** Point where a ray from the node centre toward p leaves the node outline. */
export function clip(n: DNode, p: number[]): number[] {
  const [cx, cy] = center(n), dx = p[0] - cx, dy = p[1] - cy
  if (!dx && !dy) return [cx, cy]
  const hw = n.w / 2, hh = n.h / 2; let t: number
  if (n.shape === 'ellipse') t = 1 / Math.hypot(dx / hw, dy / hh)
  else if (n.shape === 'diamond') t = 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh)
  else t = Math.min(hw / Math.abs(dx || 1e-9), hh / Math.abs(dy || 1e-9))
  return [cx + dx * t, cy + dy * t]
}
export function edgePath(a: DNode, b: DNode, route: DEdge['route'] = 'straight') {
  const ca = center(a), cb = center(b)
  if (route === 'orth') {
    const horiz = Math.abs(cb[0] - ca[0]) > Math.abs(cb[1] - ca[1]), m = horiz ? [(ca[0] + cb[0]) / 2, ca[1]] : [ca[0], (ca[1] + cb[1]) / 2], m2 = horiz ? [m[0], cb[1]] : [cb[0], m[1]]
    const s = clip(a, m), e = clip(b, m2)
    return { d: `M${s[0]},${s[1]} L${m[0]},${m[1]} L${m2[0]},${m2[1]} L${e[0]},${e[1]}`, mid: [(m[0] + m2[0]) / 2, (m[1] + m2[1]) / 2], end: e, from: m2 }
  }
  if (route === 'curve') {
    const c = [(ca[0] + cb[0]) / 2 - (cb[1] - ca[1]) * 0.15, (ca[1] + cb[1]) / 2 + (cb[0] - ca[0]) * 0.15], s = clip(a, c), e = clip(b, c)
    return { d: `M${s[0]},${s[1]} Q${c[0]},${c[1]} ${e[0]},${e[1]}`, mid: [(s[0] + 2 * c[0] + e[0]) / 4, (s[1] + 2 * c[1] + e[1]) / 4], end: e, from: c }
  }
  const s = clip(a, cb), e = clip(b, ca)
  return { d: `M${s[0]},${s[1]} L${e[0]},${e[1]}`, mid: [(s[0] + e[0]) / 2, (s[1] + e[1]) / 2], end: e, from: s }
}
export function strokePath(pts: number[][], solid?: boolean) {
  if (!pts.length) return ''
  if (pts.length === 1) return `M${pts[0][0]},${pts[0][1]} l0.01,0`
  if (solid) return 'M' + pts.map(p => p.slice(0, 2).join(',')).join(' L')
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 1; i < pts.length - 1; i++) d += ` Q${pts[i][0]},${pts[i][1]} ${(pts[i][0] + pts[i + 1][0]) / 2},${(pts[i][1] + pts[i + 1][1]) / 2}`
  const l = pts[pts.length - 1]; return d + ` L${l[0]},${l[1]}`
}
export function nodeInRect(n: DNode, r: { x0: number; y0: number; x1: number; y1: number }) { return n.x < r.x1 && n.x + n.w > r.x0 && n.y < r.y1 && n.y + n.h > r.y0 }
export function distToStroke(pts: number[][], p: number[]) {
  let m = Infinity
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[i + 1] ?? a, l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l)) : 0
    m = Math.min(m, Math.hypot(p[0] - (a[0] + t * (b[0] - a[0])), p[1] - (a[1] + t * (b[1] - a[1])))) }
  return m
}

/** Polygon outline for the extra library shapes, or null for shapes drawn another way. */
export function polyPoints(shape: string, x: number, y: number, w: number, h: number): string | null {
  const cx = x + w / 2, cy = y + h / 2, r = (a: number[][]) => a.map(p => p.join(',')).join(' ')
  switch (shape) {
    case 'triangle': return r([[cx, y], [x + w, y + h], [x, y + h]])
    case 'para': return r([[x + w * 0.18, y], [x + w, y], [x + w * 0.82, y + h], [x, y + h]])
    case 'pent': return r([[cx, y], [x + w, y + h * 0.38], [x + w * 0.81, y + h], [x + w * 0.19, y + h], [x, y + h * 0.38]])
    case 'cross': { const a = w / 3, b = h / 3; return r([[x + a, y], [x + 2 * a, y], [x + 2 * a, y + b], [x + w, y + b], [x + w, y + 2 * b], [x + 2 * a, y + 2 * b], [x + 2 * a, y + h], [x + a, y + h], [x + a, y + 2 * b], [x, y + 2 * b], [x, y + b], [x + a, y + b]]) }
    case 'star': return r(Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? 0.42 : 1; return [+(cx + Math.cos(a) * w / 2 * k).toFixed(1), +(cy + Math.sin(a) * h / 2 * k).toFixed(1)] }))
    case 'doc': return null
    default: return null
  }
}
export const docPath = (x: number, y: number, w: number, h: number) => `M${x},${y} h${w} v${h - 10} q${-w / 4},-14 ${-w / 2},0 t${-w / 2},0 z`

/** Table text: first line is the title, other lines are rows, cells split by "|". */
export function tableRows(text: string): { title: string; rows: string[][]; cols: number } {
  const [title = '', ...rest] = text.split('\n'), rows = rest.map(r => r.split('|').map(c => c.trim())), cols = Math.max(1, ...rows.map(r => r.length))
  return { title, rows, cols }
}
export function tableSize(text: string): [number, number] {
  const { title, rows, cols } = tableRows(text), widths = Array.from({ length: cols }, (_, c) => Math.max(...rows.map(r => (r[c] ?? '').length), 3))
  return [Math.max(title.length * 9 + 24, widths.reduce((a, b) => a + b * 8 + 16, 0)), 28 + Math.max(1, rows.length) * 22]
}
