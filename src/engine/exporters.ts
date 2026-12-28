import type { Doc, DNode } from './types'
import { tableRows, polyPoints, docPath, edgePath, strokePath } from './geom'
import { toMermaid } from './mermaid'
import { sanitizeSvgText } from './storage'
import { lint } from './lint'
import { traceBitmap } from './sketch'
import type { Stroke } from './types'
import { uid } from './types'

const pw = (t: string, s: number) => (t === 'pencil' ? Math.max(1, s * 0.6) : t === 'marker' ? s * 2.2 : t === 'highlighter' ? s * 5 : s)
export function toSvg(doc: Doc, o: { dark?: boolean; transparent?: boolean; pad?: number; only?: string[] } = {}): string {
  const pad = o.pad ?? 40, nodes = o.only?.length ? doc.nodes.filter(n => o.only!.includes(n.id)) : doc.nodes
  const pts = [...nodes.flatMap(n => [[n.x, n.y], [n.x + n.w, n.y + n.h]]), ...doc.strokes.filter(s => !s.hidden).flatMap(s => s.pts)]
  const x0 = Math.min(0, ...pts.map(p => p[0])) , y0 = Math.min(0, ...pts.map(p => p[1]))
  const mx = pts.length ? Math.min(...pts.map(p => p[0])) : 0, my = pts.length ? Math.min(...pts.map(p => p[1])) : 0, Mx = pts.length ? Math.max(...pts.map(p => p[0])) : 100, My = pts.length ? Math.max(...pts.map(p => p[1])) : 100
  void x0; void y0
  const c = o.dark ? { bg: '#14151f', node: '#23253a', st: '#8b8fe8', fg: '#f1f2ff', edge: '#a5b4fc' } : { bg: '#ffffff', node: '#f4f5ff', st: '#4f46e5', fg: '#1a1b2e', edge: '#475569' }
  const W = Mx - mx + pad * 2, H = My - my + pad * 2, out: string[] = []
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${mx - pad} ${my - pad} ${W} ${H}" font-family="system-ui,sans-serif">`)
  out.push(`<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0,0L10,5L0,10z" fill="${c.edge}"/></marker></defs>`)
  if (!o.transparent) out.push(`<rect x="${mx - pad}" y="${my - pad}" width="${W}" height="${H}" fill="${c.bg}"/>`)
  for (const s of doc.strokes.filter(s => !s.hidden)) out.push(`<path d="${strokePath(s.pts, s.solid)}" fill="none" stroke="${sanitizeSvgText(s.color)}" stroke-width="${pw(s.tool, s.size)}" stroke-opacity="${s.tool === 'highlighter' ? 0.35 : 1}" stroke-linecap="round" stroke-linejoin="round"/>`)
  const byId = new Map(doc.nodes.map(n => [n.id, n]))
  for (const e of doc.edges) { const a = byId.get(e.from), b = byId.get(e.to); if (!a || !b || (o.only?.length && !(nodes.includes(a) && nodes.includes(b)))) continue; const p = edgePath(a, b, e.route)
    out.push(`<path d="${p.d}" fill="none" stroke="${c.edge}" stroke-width="1.8"${e.dashed ? ' stroke-dasharray="6 5"' : ''}${e.arrow === false ? '' : ' marker-end="url(#a)"'}/>`)
    if (e.label) out.push(`<text x="${p.mid[0]}" y="${p.mid[1] - 4}" text-anchor="middle" font-size="12" fill="${c.fg}">${sanitizeSvgText(e.label)}</text>`) }
  for (const n of [...nodes].sort((a, b) => +(b.kind === 'frame') - +(a.kind === 'frame'))) out.push(nodeSvg(n, c))
  return out.join('\n') + '</svg>'
}
function nodeSvg(n: DNode, c: { node: string; st: string; fg: string }): string {
  const { x, y, w, h } = n, cx = x + w / 2, cy = y + h / 2, a = `fill="${n.shape === 'text' ? 'none' : n.fill ?? c.node}" stroke="${n.shape === 'text' ? 'none' : n.stroke ?? c.st}" stroke-width="1.6"`
  let s = ''
  if (n.shape === 'frame') return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="none" stroke="${n.stroke ?? c.st}" stroke-dasharray="7 5"/><text x="${x + 12}" y="${y + 18}" font-size="13" font-weight="700" fill="${c.fg}">${sanitizeSvgText(n.text)}</text>`
  if (n.shape === 'table') { const { title, rows, cols } = tableRows(n.text), rh = (h - 28) / Math.max(1, rows.length), cw = w / cols
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" ${a}/><rect x="${x}" y="${y}" width="${w}" height="28" rx="6" fill="${c.st}" fill-opacity=".18"/><text x="${x + 10}" y="${y + 19}" font-size="13" font-weight="700" fill="${c.fg}">${sanitizeSvgText(title)}</text>` + rows.map((r, i) => `<line x1="${x}" x2="${x + w}" y1="${y + 28 + i * rh}" y2="${y + 28 + i * rh}" stroke="${c.st}" stroke-opacity=".5"/>` + r.map((t, j) => `<text x="${x + j * cw + 10}" y="${y + 28 + i * rh + rh / 2 + 4}" font-size="12" fill="${c.fg}">${sanitizeSvgText(t)}</text>`).join('')).join('') }
  if (n.shape === 'ellipse') s = `<ellipse cx="${cx}" cy="${cy}" rx="${w / 2}" ry="${h / 2}" ${a}/>`
  else if (n.shape === 'diamond') s = `<polygon points="${cx},${y} ${x + w},${cy} ${cx},${y + h} ${x},${cy}" ${a}/>`
  else if (n.shape === 'hex') s = `<polygon points="${x + 18},${y} ${x + w - 18},${y} ${x + w},${cy} ${x + w - 18},${y + h} ${x + 18},${y + h} ${x},${cy}" ${a}/>`
  else if (n.shape === 'cylinder') s = `<path d="M${x},${y + 12} v${h - 24} a${w / 2},12 0 0 0 ${w},0 v${-(h - 24)}" ${a}/><ellipse cx="${cx}" cy="${y + 12}" rx="${w / 2}" ry="12" ${a}/>`
  else if (n.shape === 'doc') s = `<path d="${docPath(x, y, w, h)}" ${a}/>`
  else if (polyPoints(n.shape, x, y, w, h)) s = `<polygon points="${polyPoints(n.shape, x, y, w, h)}" ${a}/>`
  else s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${n.shape === 'round' ? Math.min(h / 2, 30) : 8}" ${a}/>`
  return s + `<text x="${cx}" y="${cy + 5}" text-anchor="middle" font-size="14" font-weight="500" fill="${c.fg}">${sanitizeSvgText(n.text)}</text>`
}
export async function svgToPng(svg: string, scale = 2): Promise<Blob> {
  const img = new Image(), url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('Could not render the diagram to an image')); img.src = url })
  const c = document.createElement('canvas'); c.width = img.width * scale; c.height = img.height * scale; const g = c.getContext('2d')!; g.scale(scale, scale); g.drawImage(img, 0, 0); URL.revokeObjectURL(url)
  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('PNG export failed'))), 'image/png'))
}
export function toMarkdown(doc: Doc): string {
  const byId = new Map(doc.nodes.map(n => [n.id, n])), issues = lint(doc.nodes, doc.edges)
  const L = [`# ${doc.name}`, '', `Generated by MeeDraw on ${new Date().toISOString().slice(0, 10)}.`, '', '## Diagram', '', '```mermaid', toMermaid(doc.nodes, doc.edges), '```', '', '## Steps and objects', '']
  doc.nodes.forEach(n => { const out = doc.edges.filter(e => e.from === n.id).map(e => `${e.label ? e.label + ': ' : ''}${byId.get(e.to)?.text ?? '?'}`); L.push(`- **${n.text}** (${n.kind})${out.length ? ' leads to ' + out.join('; ') : ''}`) })
  L.push('', '## Review notes', ''); L.push(...(issues.length ? issues.map(i => `- ${i.level}: ${i.msg}`) : ['- No structural issues found.'])); return L.join('\n')
}
export function toCsv(doc: Doc): string { const q = (s = '') => `"${s.replace(/"/g, '""')}"`; const t = new Map(doc.nodes.map(n => [n.id, n.text])); return 'from,to,label\n' + doc.edges.map(e => [q(t.get(e.from)), q(t.get(e.to)), q(e.label)].join(',')).join('\n') }
export function download(name: string, data: Blob | string, type = 'text/plain') { const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000) }
export function printPdf(svg: string) { const w = window.open('', '_blank'); if (!w) throw new Error('Allow pop-ups to export PDF'); w.document.write(`<!doctype html><title>MeeDraw</title><style>@page{margin:12mm}body{margin:0}svg{width:100%;height:auto}</style>${svg}`); w.document.close(); w.focus(); setTimeout(() => w.print(), 300) }
/** Photo or pencil drawing on paper to clean vector strokes. */
export async function imageToStrokes(file: File, o: { threshold: number; maxSize?: number }): Promise<Stroke[]> {
  if (file.size > 15e6) throw new Error('Image is larger than 15 MB')
  const bmp = await createImageBitmap(file), m = o.maxSize ?? 700, sc = Math.min(1, m / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * sc), h = Math.round(bmp.height * sc)
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true })!; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(bmp, 0, 0, w, h)
  const d = g.getImageData(0, 0, w, h).data, gray = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) gray[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]
  // local contrast: subtract blurred background so shadows on paper do not become ink
  const bg = new Float32Array(w * h), R = 12; for (let y = 0; y < h; y++) { let s = 0, n = 0; for (let x = -R; x < w; x++) { if (x + R < w) { s += gray[y * w + x + R]; n++ } if (x - R - 1 >= 0) { s -= gray[y * w + x - R - 1]; n-- } if (x >= 0) bg[y * w + x] = s / n } }
  for (let i = 0; i < w * h; i++) gray[i] = Math.max(0, Math.min(255, 255 - Math.max(0, bg[i] - gray[i]) * 4 * (255 / Math.max(1, o.threshold))))
  return traceBitmap(gray, w, h, 200, 1.6).map(p => ({ id: uid(), pts: p, color: '#1a1b2e', size: 2, tool: 'pen' as const, solid: true }))
}
