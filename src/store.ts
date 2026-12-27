import { create } from 'zustand'
import { emptyDoc, uid, type Doc, type DNode, type DEdge, type Stroke, type Kind, type PenTool } from './engine/types'
import { saveDoc, saveVersion } from './engine/storage'
import { layout, beautify, type LayoutKind } from './engine/layout'
import { convertStroke, solidify } from './engine/sketch'

export type Tool = 'select' | 'hand' | PenTool | 'eraser' | 'connect' | Kind
export type Mode = '2d' | '3d'
export type Screen = 'splash' | 'home' | 'editor'
type Content = Pick<Doc, 'nodes' | 'edges' | 'strokes'>
const snap = (d: Doc): Content => structuredClone({ nodes: d.nodes, edges: d.edges, strokes: d.strokes })

interface S {
  screen: Screen; doc: Doc; sel: string[]; tool: Tool; mode: Mode; saved: 'saved' | 'saving' | 'error'
  undo: Content[]; redo: Content[]; clip: Content | null; toast: string | null
  pen: { color: string; size: number }; panel: string | null; palette: boolean; grid: boolean; snapOn: boolean
  go: (s: Screen) => void; open: (d: Doc) => void; newDoc: (name?: string) => void; setTool: (t: Tool) => void; setMode: (m: Mode) => void
  select: (ids: string[]) => void; mark: () => void; doUndo: () => void; doRedo: () => void
  patch: (f: (d: Doc) => void, mark?: boolean) => void
  addNode: (n: DNode) => void; updateNode: (id: string, p: Partial<DNode>) => void
  connect: (a: string, b: string) => void; remove: () => void; duplicate: () => void; copy: () => void; paste: () => void
  autoLayout: (k: LayoutKind) => void; makeBeautiful: () => void; convertSketches: (ids?: string[]) => void; solidifySketches: (ids?: string[]) => void
  load: (nodes: DNode[], edges: DEdge[], opts?: { replace?: boolean }) => void
  adopt: (d: Doc) => void
  say: (t: string) => void; setPanel: (p: string | null) => void; checkpoint: (name: string, auto?: boolean) => Promise<void>; restore: (d: Doc) => void
  setPen: (p: Partial<{ color: string; size: number }>) => void; flags: (p: { grid?: boolean; snapOn?: boolean; palette?: boolean }) => void
}
let timer: ReturnType<typeof setTimeout> | undefined, toastT: ReturnType<typeof setTimeout> | undefined
export const useStore = create<S>((set, get) => {
  const persist = () => {
    set({ saved: 'saving' }); clearTimeout(timer)
    timer = setTimeout(async () => { try { await saveDoc(get().doc); set({ saved: 'saved' }) } catch { set({ saved: 'error' }) } }, 400)
  }
  const edit = (f: (d: Doc) => void, mark = true) => {
    const s = get(); if (mark) set({ undo: [...s.undo.slice(-99), snap(s.doc)], redo: [] })
    const d = structuredClone(get().doc); f(d); d.updated = Date.now(); set({ doc: d }); persist()
  }
  const ids = (s: S, given?: string[]) => new Set(given ?? s.sel)
  return {
    screen: 'splash', doc: emptyDoc(), sel: [], tool: 'select', mode: '2d', saved: 'saved', undo: [], redo: [], clip: null, toast: null,
    pen: { color: '#4f46e5', size: 3 }, panel: null, palette: false, grid: true, snapOn: true,
    go: screen => set({ screen }),
    open: doc => { set({ doc, sel: [], undo: [], redo: [], screen: 'editor', mode: '2d', tool: 'select', panel: null }) },
    newDoc: name => { const d = emptyDoc(name); saveDoc(d); get().open(d) },
    setTool: tool => set({ tool, sel: tool === 'select' ? get().sel : [] }), setMode: mode => set({ mode }),
    select: sel => set({ sel }),
    mark: () => { const s = get(); set({ undo: [...s.undo.slice(-99), snap(s.doc)], redo: [] }) },
    patch: (f, mark = false) => edit(f, mark),
    doUndo: () => { const s = get(), p = s.undo.at(-1); if (!p) return; set({ undo: s.undo.slice(0, -1), redo: [...s.redo, snap(s.doc)], doc: { ...s.doc, ...p, updated: Date.now() }, sel: [] }); persist() },
    doRedo: () => { const s = get(), p = s.redo.at(-1); if (!p) return; set({ redo: s.redo.slice(0, -1), undo: [...s.undo, snap(s.doc)], doc: { ...s.doc, ...p, updated: Date.now() }, sel: [] }); persist() },
    addNode: n => { edit(d => { d.nodes.push(n) }); set({ sel: [n.id] }) },
    updateNode: (id, p) => edit(d => { const n = d.nodes.find(n => n.id === id); if (n) Object.assign(n, p) }, false),
    connect: (a, b) => { if (a === b || get().doc.edges.some(e => e.from === a && e.to === b)) return; edit(d => { d.edges.push({ id: uid(), from: a, to: b, arrow: true }) }) },
    remove: () => { const s = get(), x = ids(s); if (!x.size) return
      edit(d => { d.nodes = d.nodes.filter(n => !x.has(n.id) || n.locked); const live = new Set(d.nodes.map(n => n.id)); d.edges = d.edges.filter(e => !x.has(e.id) && live.has(e.from) && live.has(e.to)); d.strokes = d.strokes.filter(t => !x.has(t.id)) }); set({ sel: [] }); get().say('Deleted. Press Ctrl+Z to undo') },
    duplicate: () => { const s = get(), x = ids(s), map = new Map<string, string>(), added: string[] = []
      edit(d => { d.nodes.filter(n => x.has(n.id)).forEach(n => { const c = { ...n, id: uid(), x: n.x + 24, y: n.y + 24 }; map.set(n.id, c.id); added.push(c.id); d.nodes.push(c) })
        d.edges.filter(e => map.has(e.from) && map.has(e.to)).forEach(e => d.edges.push({ ...e, id: uid(), from: map.get(e.from)!, to: map.get(e.to)! }))
        d.strokes.filter(t => x.has(t.id)).forEach(t => { const c: Stroke = { ...t, id: uid(), pts: t.pts.map(p => [p[0] + 24, p[1] + 24]) }; added.push(c.id); d.strokes.push(c) }) }); set({ sel: added }) },
    copy: () => { const s = get(), x = ids(s); set({ clip: structuredClone({ nodes: s.doc.nodes.filter(n => x.has(n.id)), edges: s.doc.edges.filter(e => x.has(e.from) && x.has(e.to)), strokes: s.doc.strokes.filter(t => x.has(t.id)) }) }); get().say('Copied') },
    paste: () => { const c = get().clip; if (!c) return; const map = new Map<string, string>(), added: string[] = []
      edit(d => { c.nodes.forEach(n => { const m = { ...n, id: uid(), x: n.x + 30, y: n.y + 30 }; map.set(n.id, m.id); added.push(m.id); d.nodes.push(m) })
        c.edges.forEach(e => d.edges.push({ ...e, id: uid(), from: map.get(e.from)!, to: map.get(e.to)! }))
        c.strokes.forEach(t => { const m = { ...t, id: uid(), pts: t.pts.map(p => [p[0] + 30, p[1] + 30]) }; added.push(m.id); d.strokes.push(m) }) }); set({ sel: added }) },
    autoLayout: k => { const d = get().doc; const p = layout(d.nodes, d.edges, k); edit(dd => dd.nodes.forEach(n => { if (!n.locked && p[n.id]) { n.x = p[n.id].x; n.y = p[n.id].y } })); get().say('Layout applied') },
    makeBeautiful: () => { const d = get().doc; const r = beautify(d.nodes.filter(n => !n.locked), d.edges); const m = new Map(r.nodes.map(n => [n.id, n])); edit(dd => dd.nodes.forEach(n => { const b = m.get(n.id); if (b) Object.assign(n, { x: b.x, y: b.y, w: b.w }) })); get().say('Tidied') },
    convertSketches: given => { const s = get(), x = given ?? (s.sel.length ? s.sel : s.doc.strokes.filter(t => !t.hidden && !t.solid).map(t => t.id)), X = new Set(x); let made = 0
      edit(d => { for (const t of d.strokes.filter(t => X.has(t.id) && !t.hidden)) { const r = convertStroke(t); if (!r) continue; made++; t.hidden = true; d.nodes.push(...r.nodes); d.edges.push(...r.edges); d.strokes.push(...r.strokes) } })
      get().say(made ? `Converted ${made} sketch${made > 1 ? 'es' : ''}. Originals are hidden, not deleted` : 'No shapes recognised. Try Make solid lines instead') },
    solidifySketches: given => { const s = get(), X = ids(s, given ?? (s.sel.length ? s.sel : s.doc.strokes.filter(t => !t.hidden && !t.solid).map(t => t.id)))
      edit(d => { d.strokes = d.strokes.map(t => X.has(t.id) && !t.solid ? solidify(t) : t) }); get().say('Lines are now solid and straight') },
    load: (nodes, edges, o) => { edit(d => { if (o?.replace) { d.nodes = []; d.edges = [] } d.nodes.push(...nodes); d.edges.push(...edges) }); set({ sel: nodes.map(n => n.id) }); setTimeout(() => window.dispatchEvent(new Event('md-fit')), 60) },
    adopt: d => { set({ doc: { ...get().doc, name: d.name, nodes: d.nodes, edges: d.edges, strokes: d.strokes, updated: Date.now() }, sel: get().sel.filter(id => d.nodes.some(n => n.id === id) || d.strokes.some(s => s.id === id)) }); persist() },
    say: t => { set({ toast: t }); clearTimeout(toastT); toastT = setTimeout(() => set({ toast: null }), 3200) },
    setPanel: panel => set({ panel: get().panel === panel ? null : panel }),
    checkpoint: async (name, auto = false) => { await saveVersion({ vid: uid(), docId: get().doc.id, name, at: Date.now(), doc: structuredClone(get().doc), auto }); if (!auto) get().say('Checkpoint saved') },
    restore: d => { const s = get(); set({ undo: [...s.undo, snap(s.doc)], redo: [], doc: { ...s.doc, nodes: d.nodes, edges: d.edges, strokes: d.strokes, updated: Date.now() }, sel: [] }); persist(); get().say('Version restored. Undo brings back what you had') },
    setPen: p => set({ pen: { ...get().pen, ...p } }), flags: p => set(p as never),
  }
})
