import { useRef, useState, useEffect, useCallback } from 'react'
import { useStore } from '../store'
import { mkNode, uid, type DNode, type Kind, type PenTool } from '../engine/types'
import { tableRows, polyPoints, docPath, edgePath, strokePath, nodeInRect, distToStroke } from '../engine/geom'

export const PEN_TOOLS: PenTool[] = ['pen', 'pencil', 'marker', 'highlighter']
const SHAPE_TOOLS: Kind[] = ['frame', 'process', 'start', 'decision', 'io', 'database', 'service', 'actor', 'cloud', 'note', 'text', 'table']
const pw = (t: PenTool, s: number) => (t === 'pencil' ? Math.max(1, s * 0.6) : t === 'marker' ? s * 2.2 : t === 'highlighter' ? s * 5 : s)
const po = (t: PenTool) => (t === 'highlighter' ? 0.35 : t === 'pencil' ? 0.8 : 1)

type Drag =
  | { t: 'pan'; sx: number; sy: number; cx: number; cy: number }
  | { t: 'move'; sx: number; sy: number; orig: Record<string, [number, number]>; strokes: Record<string, number[][]>; moved: boolean }
  | { t: 'resize'; id: string; sx: number; sy: number; w: number; h: number }
  | { t: 'draw'; id: string }
  | { t: 'marquee'; x0: number; y0: number }
  | { t: 'link'; from: string }
  | { t: 'erase' }

export function Canvas2D({ highlight }: { highlight: Record<string, string> }) {
  const doc = useStore(s => s.doc), sel = useStore(s => s.sel), tool = useStore(s => s.tool), pen = useStore(s => s.pen)
  const st = useStore, ref = useRef<SVGSVGElement>(null)
  const [cam, setCam] = useState({ x: 200, y: 120, k: 1 }), camRef = useRef(cam); camRef.current = cam
  const drag = useRef<Drag | null>(null), live = useRef<number[][] | null>(null)
  const [, force] = useState(0), [box, setBox] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; w: number[]; id: string | null } | null>(null)
  const [linkTo, setLinkTo] = useState<number[] | null>(null), [editing, setEditing] = useState<string | null>(null)
  const pointers = useRef(new Map<number, [number, number]>()), pinch = useRef<{ d: number; k: number } | null>(null), space = useRef(false)

  const toWorld = useCallback((e: { clientX: number; clientY: number }) => { const r = ref.current!.getBoundingClientRect(), c = camRef.current; return [(e.clientX - r.left - c.x) / c.k, (e.clientY - r.top - c.y) / c.k] }, [])
  const snapV = (v: number) => (st.getState().snapOn ? Math.round(v / 10) * 10 : v)
  const inside = (n: DNode, p: number[]) => p[0] >= n.x && p[0] <= n.x + n.w && p[1] >= n.y && p[1] <= n.y + n.h
  // frames (lanes) are hit only on their title band or border, so shapes and empty space inside stay usable
  const nodeAt = (p: number[]) => [...doc.nodes].reverse().find(n => n.kind !== 'frame' && inside(n, p)) ?? [...doc.nodes].reverse().find(n => n.kind === 'frame' && inside(n, p) && (p[1] < n.y + 30 || p[1] > n.y + n.h - 8 || p[0] < n.x + 8 || p[0] > n.x + n.w - 8))

  useEffect(() => { const down = (e: KeyboardEvent) => { if (e.code === 'Space' && !(e.target as HTMLElement).closest('input,textarea,[contenteditable]')) space.current = true }, up = (e: KeyboardEvent) => { if (e.code === 'Space') space.current = false }
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) } }, [])
  useEffect(() => { const el = ref.current!; const w = (e: WheelEvent) => { e.preventDefault(); const r = el.getBoundingClientRect(), c = camRef.current
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 50 && !e.deltaX) { const k = Math.min(4, Math.max(0.1, c.k * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)))), mx = e.clientX - r.left, my = e.clientY - r.top; setCam({ k, x: mx - ((mx - c.x) / c.k) * k, y: my - ((my - c.y) / c.k) * k }) }
      else setCam({ ...c, x: c.x - e.deltaX, y: c.y - e.deltaY }) }
    const g = (e: Event) => e.preventDefault()  // Safari pinch: zoom the drawing, not the page
    el.addEventListener('wheel', w, { passive: false }); el.addEventListener('gesturestart', g); el.addEventListener('gesturechange', g); return () => { el.removeEventListener('wheel', w); el.removeEventListener('gesturestart', g); el.removeEventListener('gesturechange', g) } }, [])
  useEffect(() => { if (!menu) return; const k = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(null); addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [menu])
  useEffect(() => { (window as unknown as { __md: unknown }).__md = { fit: () => fit() } })
  function fit() { const n = st.getState().doc.nodes; if (!n.length || !ref.current) return; const r = ref.current.getBoundingClientRect()
    const x0 = Math.min(...n.map(a => a.x)), y0 = Math.min(...n.map(a => a.y)), x1 = Math.max(...n.map(a => a.x + a.w)), y1 = Math.max(...n.map(a => a.y + a.h)), k = Math.min(1.5, Math.min((r.width - 80) / (x1 - x0), (r.height - 80) / (y1 - y0)))
    setCam({ k, x: (r.width - (x1 - x0) * k) / 2 - x0 * k, y: (r.height - (y1 - y0) * k) / 2 - y0 * k }) }
  useEffect(() => { const t = setTimeout(fit, 50); return () => clearTimeout(t) }, [doc.id])
  useEffect(() => { const h = () => fit(); window.addEventListener('md-fit', h); return () => window.removeEventListener('md-fit', h) }, [])

  function onDown(e: React.PointerEvent) {
    if ((e.target as Element).closest('.inline-edit')) return
    ref.current!.setPointerCapture(e.pointerId); pointers.current.set(e.pointerId, [e.clientX, e.clientY])
    if (pointers.current.size === 2) { const [a, b] = [...pointers.current.values()]; pinch.current = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), k: camRef.current.k }; drag.current = null; live.current = null; return }
    const p = toWorld(e), S = st.getState(), t = e.button === 1 || space.current ? 'hand' : S.tool
    if (editing) setEditing(null)
    if (t === 'hand') { drag.current = { t: 'pan', sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y }; return }
    if (PEN_TOOLS.includes(t as PenTool)) { const id = uid(); S.mark(); live.current = [[...p, e.pressure || 0.5]]; drag.current = { t: 'draw', id }; force(n => n + 1); return }
    if (t === 'eraser') { S.mark(); drag.current = { t: 'erase' }; eraseAt(p); return }
    if (SHAPE_TOOLS.includes(t as Kind)) { const k = t as Kind, n = mkNode(k, snapV(p[0] - 70), snapV(p[1] - 30)); S.addNode(n); S.setTool('select'); S.select([n.id]); if (k !== 'table') setEditing(n.id); return }
    if (t === 'connect') { const n = nodeAt(p); if (n) { drag.current = { t: 'link', from: n.id }; setLinkTo(p) } return }
    // select tool
    const hitStroke = doc.strokes.find(s => !s.hidden && distToStroke(s.pts, p) < Math.max(6, pw(s.tool, s.size) / 2 + 3) / camRef.current.k)
    const n = nodeAt(p)
    if (n || hitStroke) {
      const id = (n ?? hitStroke)!.id, next = e.shiftKey ? (S.sel.includes(id) ? S.sel.filter(x => x !== id) : [...S.sel, id]) : S.sel.includes(id) ? S.sel : [id]
      S.select(next)
      const locked = n?.locked; if (locked) return
      const orig: Record<string, [number, number]> = {}, strokes: Record<string, number[][]> = {}
      const carried = new Set(next); doc.nodes.filter(f => f.kind === 'frame' && next.includes(f.id)).forEach(f => doc.nodes.forEach(c => { if (c.kind !== 'frame' && c.x >= f.x && c.y >= f.y && c.x + c.w <= f.x + f.w && c.y + c.h <= f.y + f.h) carried.add(c.id) }))
      doc.nodes.filter(x => carried.has(x.id) && !x.locked).forEach(x => (orig[x.id] = [x.x, x.y])); doc.strokes.filter(x => next.includes(x.id)).forEach(x => (strokes[x.id] = x.pts))
      drag.current = { t: 'move', sx: p[0], sy: p[1], orig, strokes, moved: false }; return
    }
    const edge = doc.edges.find(ed => { const a = doc.nodes.find(x => x.id === ed.from), b = doc.nodes.find(x => x.id === ed.to); if (!a || !b) return false; const m = edgePath(a, b, ed.route).mid; return Math.hypot(m[0] - p[0], m[1] - p[1]) < 14 / camRef.current.k })
    if (edge) { S.select([edge.id]); return }
    if (!e.shiftKey) S.select([])
    drag.current = { t: 'marquee', x0: p[0], y0: p[1] }; setBox({ x0: p[0], y0: p[1], x1: p[0], y1: p[1] })
  }
  function eraseAt(p: number[]) {
    const r = 12 / camRef.current.k, S = st.getState()
    const hit = S.doc.strokes.filter(s => distToStroke(s.pts, p) < r + pw(s.tool, s.size) / 2).map(s => s.id)
    if (hit.length) S.patch(d => { d.strokes = d.strokes.filter(s => !hit.includes(s.id)) })
  }
  function onMove(e: React.PointerEvent) {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, [e.clientX, e.clientY])
    if (pinch.current && pointers.current.size === 2) { const [a, b] = [...pointers.current.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = ref.current!.getBoundingClientRect(), mx = (a[0] + b[0]) / 2 - r.left, my = (a[1] + b[1]) / 2 - r.top, c = camRef.current
      const k = Math.min(4, Math.max(0.1, pinch.current.k * (d / pinch.current.d))); setCam({ k, x: mx - ((mx - c.x) / c.k) * k, y: my - ((my - c.y) / c.k) * k }); return }
    const g = drag.current; if (!g) return; const p = toWorld(e), S = st.getState()
    if (g.t === 'pan') setCam({ ...cam, x: g.cx + e.clientX - g.sx, y: g.cy + e.clientY - g.sy })
    else if (g.t === 'draw') { const l = live.current!, last = l[l.length - 1]; if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 1.2 / camRef.current.k) { l.push([...p, e.pressure || 0.5]); force(n => n + 1) } }
    else if (g.t === 'erase') eraseAt(p)
    else if (g.t === 'move') { const dx = p[0] - g.sx, dy = p[1] - g.sy; if (!g.moved && Math.hypot(dx, dy) < 3 / camRef.current.k) return; if (!g.moved) { g.moved = true; S.mark() }
      S.patch(d => { d.nodes.forEach(n => { const o = g.orig[n.id]; if (o) { n.x = snapV(o[0] + dx); n.y = snapV(o[1] + dy) } }); d.strokes.forEach(s => { const o = g.strokes[s.id]; if (o) s.pts = o.map(q => [q[0] + dx, q[1] + dy, q[2]]) }) }, false) }
    else if (g.t === 'resize') S.patch(d => { const n = d.nodes.find(n => n.id === g.id); if (n) { n.w = Math.max(40, snapV(g.w + p[0] - g.sx)); n.h = Math.max(30, snapV(g.h + p[1] - g.sy)) } }, false)
    else if (g.t === 'marquee') setBox({ x0: g.x0, y0: g.y0, x1: p[0], y1: p[1] })
    else if (g.t === 'link') setLinkTo(p)
  }
  function onUp(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId); if (pinch.current) { if (pointers.current.size < 2) pinch.current = null; return }
    const g = drag.current; drag.current = null; if (!g) return; const p = toWorld(e), S = st.getState()
    if (g.t === 'draw') { const pts = live.current!; live.current = null; const t = S.tool as PenTool; S.patch(d => { d.strokes.push({ id: g.id, pts, color: S.pen.color, size: S.pen.size, tool: PEN_TOOLS.includes(t) ? t : 'pen' }) }, false); force(n => n + 1) }
    else if (g.t === 'marquee' && box) { const r = { x0: Math.min(box.x0, p[0]), y0: Math.min(box.y0, p[1]), x1: Math.max(box.x0, p[0]), y1: Math.max(box.y0, p[1]) }; setBox(null)
      const ids = [...doc.nodes.filter(n => nodeInRect(n, r)).map(n => n.id), ...doc.strokes.filter(s => !s.hidden && s.pts.some(q => q[0] >= r.x0 && q[0] <= r.x1 && q[1] >= r.y0 && q[1] <= r.y1)).map(s => s.id)]; S.select(e.shiftKey ? [...new Set([...S.sel, ...ids])] : ids) }
    else if (g.t === 'link') { const n = nodeAt(p); setLinkTo(null); if (n) S.connect(g.from, n.id) }
  }
  // viewport culling + level of detail keep 1000s of objects smooth: draw only what is on screen, drop labels when zoomed far out
  const vw = ref.current?.clientWidth ?? 1400, vh = ref.current?.clientHeight ?? 900, m = 120 / cam.k, vx0 = -cam.x / cam.k - m, vy0 = -cam.y / cam.k - m, vx1 = (vw - cam.x) / cam.k + m, vy1 = (vh - cam.y) / cam.k + m
  const onScreen = (n: DNode) => n.x < vx1 && n.x + n.w > vx0 && n.y < vy1 && n.y + n.h > vy0, many = doc.nodes.length > 400, lod = many && cam.k < 0.3
  const shownNodes = many ? doc.nodes.filter(n => n.kind === 'frame' || onScreen(n)) : doc.nodes, nodeById = new Map(doc.nodes.map(n => [n.id, n]))
  const editedNode = editing ? doc.nodes.find(n => n.id === editing) : null
  const selNode = sel.length === 1 ? doc.nodes.find(n => n.id === sel[0]) : null
  const cursor = tool === 'hand' ? 'grab' : tool === 'select' ? 'default' : 'crosshair'
  return (<>
    <svg ref={ref} className="canvas" style={{ cursor, touchAction: 'none' }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
      onContextMenu={e => { e.preventDefault(); const w = toWorld(e), n = nodeAt(w), S = st.getState(); if (n && !S.sel.includes(n.id)) S.select([n.id]); setMenu({ x: Math.min(e.clientX, innerWidth - 190), y: Math.min(e.clientY, innerHeight - 330), w, id: n?.id ?? null }) }}
      onDoubleClick={e => { const n = nodeAt(toWorld(e)); if (n) { st.getState().select([n.id]); setEditing(n.id) } }}>
      <defs>
        <pattern id="gridp" width={20 * cam.k} height={20 * cam.k} patternUnits="userSpaceOnUse" x={cam.x} y={cam.y}><circle cx="1" cy="1" r="1" fill="var(--grid)" /></pattern>
        <marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="context-stroke" /></marker>
      </defs>
      {useStore.getState().grid && <rect width="100%" height="100%" fill="url(#gridp)" />}
      <g transform={`translate(${cam.x},${cam.y}) scale(${cam.k})`}>
        {doc.strokes.filter(s => !s.hidden).map(s => <path key={s.id} d={strokePath(s.pts, s.solid)} fill="none" stroke={s.color} strokeWidth={pw(s.tool, s.size)} strokeOpacity={po(s.tool)} strokeLinecap="round" strokeLinejoin="round" className={sel.includes(s.id) ? 'selstroke' : ''} />)}
        {doc.edges.map(ed => { const a = nodeById.get(ed.from), b = nodeById.get(ed.to); if (!a || !b) return null; if (many && !onScreen(a) && !onScreen(b)) return null; const p = edgePath(a, b, ed.route), on = sel.includes(ed.id)
          return <g key={ed.id}><path d={p.d} fill="none" stroke={highlight[ed.id] ?? (on ? 'var(--accent)' : 'var(--edge)')} strokeWidth={on || highlight[ed.id] ? 3 : 1.8} strokeDasharray={ed.dashed ? '6 5' : undefined} markerEnd={ed.arrow === false || lod ? undefined : 'url(#ah)'} />
            {ed.label && !lod && <g><rect x={p.mid[0] - ed.label.length * 3.6 - 5} y={p.mid[1] - 10} width={ed.label.length * 7.2 + 10} height={20} rx={5} fill="var(--bg)" /><text x={p.mid[0]} y={p.mid[1] + 4} textAnchor="middle" fontSize="12" fill="var(--fg2)">{ed.label}</text></g>}</g> })}
        {[...shownNodes].sort((a, b) => +(b.kind === 'frame') - +(a.kind === 'frame')).map(n => <NodeView key={n.id} n={n} sel={sel.includes(n.id)} hl={highlight[n.id]} lod={lod} />)}
        {live.current && (() => { const t = (PEN_TOOLS.includes(tool as PenTool) ? tool : 'pen') as PenTool; return <path d={strokePath(live.current!)} fill="none" stroke={pen.color} strokeWidth={pw(t, pen.size)} strokeOpacity={po(t)} strokeLinecap="round" strokeLinejoin="round" /> })()}
        {selNode && !selNode.locked && tool === 'select' && <>
          <rect x={selNode.x + selNode.w - 6} y={selNode.y + selNode.h - 6} width={12} height={12} rx={3} className="handle" style={{ cursor: 'nwse-resize' }} onPointerDown={e => { e.stopPropagation(); ref.current!.setPointerCapture(e.pointerId); st.getState().mark(); const p = toWorld(e); drag.current = { t: 'resize', id: selNode.id, sx: p[0], sy: p[1], w: selNode.w, h: selNode.h } }} />
          <circle cx={selNode.x + selNode.w + 14} cy={selNode.y + selNode.h / 2} r={8} className="handle port" style={{ cursor: 'crosshair' }} onPointerDown={e => { e.stopPropagation(); ref.current!.setPointerCapture(e.pointerId); drag.current = { t: 'link', from: selNode.id }; setLinkTo(toWorld(e)) }}><title>Drag to connect</title></circle></>}
        {linkTo && drag.current?.t === 'link' && (() => { const f = doc.nodes.find(n => n.id === (drag.current as { from: string }).from)!; const c = [f.x + f.w / 2, f.y + f.h / 2]; return <line x1={c[0]} y1={c[1]} x2={linkTo[0]} y2={linkTo[1]} stroke="var(--accent)" strokeWidth={2} strokeDasharray="5 4" /> })()}
        {box && <rect x={Math.min(box.x0, box.x1)} y={Math.min(box.y0, box.y1)} width={Math.abs(box.x1 - box.x0)} height={Math.abs(box.y1 - box.y0)} fill="var(--accent)" fillOpacity={0.08} stroke="var(--accent)" strokeDasharray="4 3" />}
        {editedNode && <foreignObject x={editedNode.x} y={editedNode.y} width={editedNode.w} height={editedNode.h}>
          <textarea className="inline-edit" autoFocus defaultValue={editedNode.text} onFocus={e => e.currentTarget.select()} onBlur={e => { st.getState().patch(d => { const n = d.nodes.find(n => n.id === editedNode.id); if (n) n.text = e.target.value }, true); setEditing(null) }}
            onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') setEditing(null); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); (e.target as HTMLTextAreaElement).blur() } }} /></foreignObject>}
      </g>
    </svg>
    {menu && <CanvasMenu m={menu} close={() => setMenu(null)} edit={setEditing} fit={fit} />}
  </>)
}
type Menu = { x: number; y: number; w: number[]; id: string | null }
function CanvasMenu({ m, close, edit, fit }: { m: Menu; close: () => void; edit: (id: string) => void; fit: () => void }) {
  const S = useStore(), n = S.doc.nodes.find(x => x.id === m.id), many = S.sel.length > 0
  const run = (f: () => void) => () => { f(); close() }
  const order = (front: boolean) => S.patch(d => { const ids = new Set(S.sel); const a = d.nodes.filter(x => ids.has(x.id)), b = d.nodes.filter(x => !ids.has(x.id)); d.nodes = front ? [...b, ...a] : [...a, ...b] }, true)
  type It = [string, () => void, boolean?, string?] | 'sep'
  const items: It[] = many ? [
    ...(n && n.kind !== 'table' ? [['Edit text', run(() => edit(n.id))] as It] : []),
    ['Copy', run(S.copy), false, 'Ctrl+C'], ['Cut', run(() => { S.copy(); S.remove() }), false, 'Ctrl+X'], ['Paste', run(S.paste), !S.clip, 'Ctrl+V'], ['Duplicate', run(S.duplicate), false, 'Ctrl+D'], 'sep',
    ['Bring to front', run(() => order(true))], ['Send to back', run(() => order(false))],
    ...(n ? [[n.locked ? 'Unlock' : 'Lock', run(() => S.patch(d => { const x = d.nodes.find(q => q.id === n.id)!; x.locked = !x.locked }, true))] as It] : []), 'sep',
    ['Delete', run(S.remove), false, 'Del']] : [
    ['Paste here', run(() => { S.paste() }), !S.clip, 'Ctrl+V'], ['Add box here', run(() => { const b = mkNode('process', m.w[0] - 70, m.w[1] - 30); S.addNode(b); S.select([b.id]); edit(b.id) })],
    ['Select all', run(() => S.select([...S.doc.nodes.map(x => x.id), ...S.doc.strokes.map(x => x.id)])), false, 'Ctrl+A'], 'sep',
    ['Fit view', run(fit)], ['Tidy layout', run(() => S.autoLayout('TB')), S.doc.nodes.length < 2], ['Undo', run(S.doUndo), false, 'Ctrl+Z'], ['Redo', run(S.doRedo), false, 'Ctrl+Y']]
  return <><div className="cm-back" onPointerDown={close} onContextMenu={e => { e.preventDefault(); close() }} /><div className="cmenu" role="menu" style={{ left: m.x, top: m.y }}>
    {items.map((it, i) => it === 'sep' ? <hr key={i} /> : <button key={i} role="menuitem" disabled={it[2]} onClick={it[1]}>{it[0]}{it[3] && <kbd>{it[3]}</kbd>}</button>)}</div></>
}
export function NodeView({ n, sel, hl, lod }: { n: DNode; sel: boolean; hl?: string; lod?: boolean }) {
  const stroke = hl ?? (sel ? 'var(--accent)' : n.stroke ?? 'var(--node-stroke)'), fill = n.fill ?? (n.kind === 'note' ? 'var(--note)' : 'var(--node)'), sw = sel || hl ? 2.8 : 1.6
  const { x, y, w, h } = n, cx = x + w / 2, cy = y + h / 2
  let shape
  switch (n.shape) {
    case 'ellipse': shape = <ellipse cx={cx} cy={cy} rx={w / 2} ry={h / 2} />; break
    case 'diamond': shape = <polygon points={`${cx},${y} ${x + w},${cy} ${cx},${y + h} ${x},${cy}`} />; break
    case 'round': shape = <rect x={x} y={y} width={w} height={h} rx={Math.min(h / 2, 30)} />; break
    case 'hex': shape = <polygon points={`${x + 18},${y} ${x + w - 18},${y} ${x + w},${cy} ${x + w - 18},${y + h} ${x + 18},${y + h} ${x},${cy}`} />; break
    case 'cylinder': shape = <g><path d={`M${x},${y + 12} v${h - 24} a${w / 2},12 0 0 0 ${w},0 v${-(h - 24)}`} /><ellipse cx={cx} cy={y + 12} rx={w / 2} ry={12} /></g>; break
    case 'frame': return <g className="node"><rect x={x} y={y} width={w} height={h} rx={10} fill="var(--accent)" fillOpacity={0.05} stroke={stroke} strokeWidth={sw} strokeDasharray="7 5" /><rect x={x} y={y} width={w} height={26} rx={10} fill="var(--accent)" fillOpacity={0.14} stroke="none" /><text x={x + 12} y={y + 17} fontSize="13" fontWeight={700} fill="var(--fg)" stroke="none">{n.text}</text></g>
    case 'doc': shape = <path d={docPath(x, y, w, h)} />; break
    case 'triangle': case 'para': case 'pent': case 'cross': case 'star': shape = <polygon points={polyPoints(n.shape, x, y, w, h)!} />; break
    case 'table': { const { title, rows, cols } = tableRows(n.text), rh = (h - 28) / Math.max(1, rows.length), cw = w / cols
      return <g className="node" fill={fill} stroke={stroke} strokeWidth={sw}><rect x={x} y={y} width={w} height={h} rx={6} /><rect x={x} y={y} width={w} height={28} rx={6} fill="var(--accent)" fillOpacity={0.18} />
        {!lod && <><text x={x + 10} y={y + 19} fontSize="13" fontWeight={700} fill="var(--fg)" stroke="none">{title}</text>
          {rows.map((r, i) => <g key={i}><line x1={x} x2={x + w} y1={y + 28 + i * rh} y2={y + 28 + i * rh} strokeOpacity={0.5} />{r.map((c, j) => <text key={j} x={x + j * cw + 10} y={y + 28 + i * rh + rh / 2 + 4} fontSize="12" fill="var(--fg)" stroke="none">{c}</text>)}</g>)}</>}</g> }
    case 'text': shape = <rect x={x} y={y} width={w} height={h} fill="none" stroke="none" />; break
    default: shape = <rect x={x} y={y} width={w} height={h} rx={n.shape === 'note' ? 2 : 8} />
  }
  const lines = n.text.split('\n')
  return <g className="node" fill={fill} stroke={stroke} strokeWidth={sw} opacity={n.locked ? 0.9 : 1}>
    {shape}
    {!lod && <text x={cx} y={cy - ((lines.length - 1) * 8)} textAnchor="middle" dominantBaseline="middle" fill="var(--fg)" stroke="none" fontSize="14" fontWeight={500}>{lines.map((l, i) => <tspan key={i} x={cx} dy={i ? 17 : 0}>{l}</tspan>)}</text>}
    {n.locked && <text x={x + w - 6} y={y + 12} fontSize="10" fill="var(--fg2)" stroke="none" textAnchor="end">locked</text>}
  </g>
}
export { SHAPE_TOOLS }
