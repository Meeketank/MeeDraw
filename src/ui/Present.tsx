import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../store'
import { NodeView } from './Canvas2D'
import { edgePath, strokePath } from '../engine/geom'
import { depths } from '../engine/layout'

/** Presentation: overview first, then one slide per step in flow order. Camera glides to each object and its links light up. */
export function Present({ close }: { close: () => void }) {
  const doc = useStore(s => s.doc), steps = useMemo(() => { const real = doc.nodes.filter(n => !['frame', 'text'].includes(n.kind)), d = depths(real, doc.edges); return [...real].sort((a, b) => d[a.id] - d[b.id] || a.y - b.y || a.x - b.x) }, [doc])
  const [i, setI] = useState(-1), [size, setSize] = useState({ w: innerWidth, h: innerHeight })
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); if (['ArrowRight', ' ', 'PageDown'].includes(e.key)) setI(x => Math.min(steps.length - 1, x + 1)); if (['ArrowLeft', 'PageUp'].includes(e.key)) setI(x => Math.max(-1, x - 1)) }, r = () => setSize({ w: innerWidth, h: innerHeight })
    window.addEventListener('keydown', k); window.addEventListener('resize', r); let was = false; const fs = () => { if (document.fullscreenElement) was = true; else if (was) close() }; document.addEventListener('fullscreenchange', fs); document.documentElement.requestFullscreen?.().catch(() => {}); return () => { document.removeEventListener('fullscreenchange', fs); window.removeEventListener('keydown', k); window.removeEventListener('resize', r); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}) } }, [steps.length, close])
  const all = doc.nodes, x0 = Math.min(...all.map(n => n.x), 0), y0 = Math.min(...all.map(n => n.y), 0), x1 = Math.max(...all.map(n => n.x + n.w), 1), y1 = Math.max(...all.map(n => n.y + n.h), 1)
  const cur = i >= 0 ? steps[i] : null, view = cur ? { x: cur.x - 260, y: cur.y - 160, w: cur.w + 520, h: cur.h + 320 } : { x: x0 - 40, y: y0 - 40, w: x1 - x0 + 80, h: y1 - y0 + 80 }
  const k = Math.min(size.w / view.w, (size.h - 90) / view.h), tx = (size.w - view.w * k) / 2 - view.x * k, ty = (size.h - 90 - view.h * k) / 2 - view.y * k
  const near = new Set(cur ? [cur.id, ...doc.edges.flatMap(e => (e.from === cur.id ? [e.to] : e.to === cur.id ? [e.from] : []))] : [])
  return <div className="present" role="dialog" aria-label="Presentation">
    <svg width={size.w} height={size.h - 90}><g style={{ transform: `translate(${tx}px,${ty}px) scale(${k})`, transition: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'none' : 'transform .7s cubic-bezier(.4,0,.2,1)' }}>
      <defs><marker id="pah" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="14" markerHeight="14" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="context-stroke" /></marker></defs>
      {doc.strokes.filter(s => !s.hidden).map(s => <path key={s.id} d={strokePath(s.pts, s.solid)} fill="none" stroke={s.color} strokeWidth={s.size} strokeLinecap="round" strokeLinejoin="round" opacity={cur ? 0.25 : 1} />)}
      {doc.edges.map(e => { const a = doc.nodes.find(n => n.id === e.from), b = doc.nodes.find(n => n.id === e.to); if (!a || !b) return null; const p = edgePath(a, b, e.route), on = cur && (e.from === cur.id || e.to === cur.id)
        return <g key={e.id} opacity={!cur || on ? 1 : 0.15}><path d={p.d} fill="none" stroke={on ? 'var(--accent)' : 'var(--edge)'} strokeWidth={on ? 3.5 : 1.8} markerEnd="url(#pah)" />{e.label && <text x={p.mid[0]} y={p.mid[1] - 6} textAnchor="middle" fontSize="13" fill="var(--fg2)">{e.label}</text>}</g> })}
      {[...doc.nodes].sort((a, b) => +(b.kind === 'frame') - +(a.kind === 'frame')).map(n => <g key={n.id} opacity={!cur || near.has(n.id) || n.kind === 'frame' ? 1 : 0.2}><NodeView n={n} sel={cur?.id === n.id} /></g>)}</g></svg>
    <div className="pbar"><button onClick={() => setI(Math.max(-1, i - 1))} disabled={i < 0}>Back</button>
      <div className="pnote"><b>{cur ? cur.text : doc.name}</b><span>{cur ? (cur.notes || `Step ${i + 1} of ${steps.length}. ${doc.edges.filter(e => e.from === cur.id).length ? 'Leads to ' + doc.edges.filter(e => e.from === cur.id).map(e => doc.nodes.find(n => n.id === e.to)?.text).join(', ') : 'End of this path.'}`) : `${steps.length} steps. Press the right arrow or Next.`}</span></div>
      <button className="primary" onClick={() => setI(Math.min(steps.length - 1, i + 1))} disabled={i >= steps.length - 1}>Next</button><button onClick={close}>Exit</button></div></div>
}
