import { lazy, Suspense, useEffect, useState } from 'react'
import { useStore, type Tool } from '../store'
import { useUi } from './ui'
import { Canvas2D } from './Canvas2D'
import { Inspector, CodePanel, RunPanel, ReviewPanel, AiPanel, VersionsPanel, ExportPanel, Settings, AgentsPanel, SharePanel } from './Panels'
import { AccountChip } from './Account'
import { useSync, attach } from '../cloud/sync'
import { Present } from './Present'
import { Mark } from './Logo'
import { imageToStrokes } from '../engine/exporters'
import { webglOk } from '../three/gl'
import { setPrefs } from '../theme'
import type { LayoutKind } from '../engine/layout'

const Studio = lazy(() => import('../three/Studio').then(m => ({ default: m.Studio })))
const TOOLS: [Tool, string, string][] = [['select', 'Select', 'V'], ['hand', 'Pan', 'H'], ['pen', 'Pen', 'P'], ['pencil', 'Pencil', 'N'], ['marker', 'Marker', 'M'], ['highlighter', 'Highlight', 'L'], ['eraser', 'Eraser', 'E'],
  ['frame', 'Lane', 'F'], ['process', 'Box', 'R'], ['decision', 'Decision', 'D'], ['start', 'Start/End', 'S'], ['database', 'Database', 'B'], ['service', 'Service', ''], ['io', 'Input/Output', ''], ['note', 'Note', ''], ['text', 'Text', 'T'], ['connect', 'Connect', 'C']]
const COLORS = ['#4f46e5', '#22d3ee', '#10b981', '#f59e0b', '#ef6a5b', '#ec4899', '#1a1b2e', '#ffffff']
const LAYOUTS: [LayoutKind, string][] = [['TB', 'Top to bottom'], ['LR', 'Left to right'], ['BT', 'Bottom to top'], ['RL', 'Right to left'], ['radial', 'Radial'], ['circular', 'Circular'], ['grid', 'Grid'], ['force', 'Force directed']]
const PANELS: [string, string][] = [['props', 'Properties'], ['code', 'Code'], ['run', 'Run'], ['review', 'Review'], ['agents', 'Agents'], ['ai', 'Describe'], ['share', 'Share'], ['versions', 'Versions'], ['export', 'Export'], ['settings', 'Settings']]

export function Editor() {
  const drive = useSync(), S = useStore(), { doc, mode, tool, saved, panel, pen } = S, hl = useUi(s => s.hl), [palette, setPalette] = useState(false), [help, setHelp] = useState(false), [present, setPresent] = useState(false), [focus, setFocus] = useState(false), gl = webglOk()
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,select,[contenteditable]')) return
      const m = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), s = useStore.getState()
      if (m && k === 'z') { e.preventDefault(); e.shiftKey ? s.doRedo() : s.doUndo() } else if (m && k === 'y') { e.preventDefault(); s.doRedo() }
      else if (m && k === 'k') { e.preventDefault(); setPalette(p => !p) } else if (m && k === 'd') { e.preventDefault(); s.duplicate() } else if (m && k === 'c') s.copy(); else if (m && k === 'v') s.paste()
      else if (m && k === 'a') { e.preventDefault(); s.select([...s.doc.nodes.map(n => n.id), ...s.doc.strokes.filter(x => !x.hidden).map(x => x.id)]) }
      else if (e.key === 'Delete' || e.key === 'Backspace') s.remove(); else if (e.key === 'Escape') { s.select([]); s.setTool('select') } else if (e.key === '?') setHelp(h => !h)
      else if (!m) { const t = TOOLS.find(t => t[2].toLowerCase() === k); if (t) s.setTool(t[0]) }
    }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [])
  useEffect(() => { attach(useStore.getState().doc) }, [doc.id])
  useEffect(() => { const t = setInterval(() => { const s = useStore.getState(); if (s.undo.length) s.checkpoint('Auto', true) }, 120000); return () => clearInterval(t) }, [])
  const cmds: [string, string, () => void][] = [['Undo', 'Ctrl+Z', S.doUndo], ['Redo', 'Ctrl+Shift+Z', S.doRedo], ['Make beautiful', '', S.makeBeautiful], ['Pencil sketches to shapes', '', () => S.convertSketches()], ['Make pencil lines solid', '', () => S.solidifySketches()],
    ['Present', '', () => setPresent(true)], ['Switch to 3D', '', () => S.setMode('3d')], ['Switch to 2D', '', () => S.setMode('2d')], ...LAYOUTS.map(([k, n]) => [`Layout: ${n}`, '', () => S.autoLayout(k)] as [string, string, () => void]),
    ...PANELS.map(([k, n]) => [`Open ${n}`, '', () => S.setPanel(k)] as [string, string, () => void]), ['Fit to screen', '', () => window.dispatchEvent(new Event('md-fit'))], ['Save checkpoint', '', () => S.checkpoint('Checkpoint')], ['Home', '', () => S.go('home')], ['Keyboard shortcuts', '?', () => setHelp(true)],
    ['Toggle dark mode', '', () => setPrefs({ theme: document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark' })], ['Toggle grid', '', () => S.flags({ grid: !S.grid })]]
  const pickImage = async (f: File) => { try { S.say('Tracing…'); const pts = await imageToStrokes(f, { threshold: 128 }); if (!pts.length) return S.say('No dark lines found. Try a clearer photo on plain paper'); S.patch(d => { const bx = 0; pts.forEach(p => { p.pts = p.pts.map(q => [q[0] + bx, q[1]]) }); d.strokes.push(...pts) }, true); S.select(pts.map(p => p.id)); S.say(`Traced ${pts.length} line${pts.length > 1 ? 's' : ''}. Try Pencil to shapes`) } catch (e) { S.say((e as Error).message) } }
  const side = panel ?? (S.sel.length ? 'props' : null), body = { props: <Inspector />, code: <CodePanel />, run: <RunPanel />, review: <ReviewPanel />, agents: <AgentsPanel />, share: <SharePanel />, ai: <AiPanel />, versions: <VersionsPanel />, export: <ExportPanel />, settings: <Settings /> }[side ?? 'props']
  return <div className="editor">
    <div className="top"><button className="ghost" onClick={() => S.go('home')} aria-label="Home"><Mark size={22} /></button>
      <input className="name" value={doc.name} aria-label="Project name" onChange={e => S.patch(d => { d.name = e.target.value })} /><span className="dim" style={{ fontSize: 12 }}>{saved === 'saved' ? 'Saved' : saved === 'saving' ? 'Saving…' : 'Save failed'}{drive.link && ' · ' + (drive.state === 'synced' ? 'Drive synced' : drive.state === 'offline' ? 'Drive offline' : drive.state === 'syncing' ? 'Drive…' : drive.state === 'readonly' ? 'View only' : 'Drive')}</span><span className="sep" />
      <button onClick={S.doUndo} disabled={!S.undo.length} title="Undo (Ctrl+Z)">Undo</button><button onClick={S.doRedo} disabled={!S.redo.length}>Redo</button><span className="sep" />
      <button className={mode === '2d' ? 'on' : ''} onClick={() => S.setMode('2d')}>2D</button><button className={mode === '3d' ? 'on' : ''} onClick={() => S.setMode('3d')} disabled={!gl} title={gl ? '' : 'WebGL is not available, staying in 2D'}>3D</button><span className="sep" />
      <button onClick={() => setPresent(true)} disabled={!doc.nodes.length}>Present</button><button onClick={S.makeBeautiful} disabled={!doc.nodes.length}>Make beautiful</button>
      <select aria-label="Auto layout" value="" onChange={e => { if (e.target.value) S.autoLayout(e.target.value as LayoutKind) }}><option value="">Layout…</option>{LAYOUTS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
      <button className="desk" onClick={() => setPalette(true)}>Commands</button><span style={{ flex: 1 }} />
      <AccountChip />
      {PANELS.map(([k, n]) => <button key={k} className={'desk' + (panel === k ? ' on' : '')} onClick={() => S.setPanel(k)}>{n}</button>)}
      <select className="mob" aria-label="Panels" value={panel ?? ''} onChange={e => S.setPanel(e.target.value || null)}><option value="">Panels…</option>{PANELS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
      <button className="mob" onClick={() => setPalette(true)}>⋯</button></div>
    {mode === '2d' ? <div className="tools">
      {TOOLS.map(([t, n, k]) => <button key={t} className={tool === t ? 'on' : ''} title={`${n}${k ? ' (' + k + ')' : ''}`} onClick={() => S.setTool(t)}>{n}</button>)}<span className="sep" />
      {COLORS.map(c => <button key={c} className={'swatch' + (pen.color === c ? ' on' : '')} style={{ background: c }} aria-label={'Pen colour ' + c} onClick={() => S.setPen({ color: c })} />)}
      <input type="range" min={1} max={14} value={pen.size} onChange={e => S.setPen({ size: +e.target.value })} aria-label="Pen size" style={{ width: 70 }} /><span className="sep" />
      <button onClick={() => S.convertSketches()} title="Recognise rough shapes and arrows. Originals stay, hidden.">Pencil to shapes</button><button onClick={() => S.solidifySketches()} title="Straighten wobbly lines into solid lines">Make solid lines</button>
      <label className="btnlike">Trace a photo<input hidden type="file" accept="image/*" onChange={e => { const f = e.target.files?.[0]; if (f) pickImage(f); e.target.value = '' }} /></label>
      <span className="sep" /><button onClick={() => S.flags({ grid: !S.grid })} className={S.grid ? 'on' : ''}>Grid</button><button onClick={() => S.flags({ snapOn: !S.snapOn })} className={S.snapOn ? 'on' : ''}>Snap</button>
      <button onClick={() => window.dispatchEvent(new Event('md-fit'))}>Fit</button></div> : <div className="tools"><span className="dim">3D studio: your 2D diagram, lifted into space. Switch back to 2D to edit.</span></div>}
    <div className="work"><div className="stage">
      {mode === '2d' ? <><Canvas2D highlight={hl} />{!doc.nodes.length && !doc.strokes.length && <Empty />}</> : <Suspense fallback={<div className="empty"><div>Loading 3D engine…</div></div>}>{doc.nodes.length ? <Studio focus={null} /> : <div className="empty"><div>Nothing to show in 3D yet. Add objects in 2D first.</div></div>}</Suspense>}</div>
      {side && !focus && <aside className="side" aria-label="Side panel"><button className="mob ghost" style={{ alignSelf: 'flex-end' }} onClick={() => { S.setPanel(null); S.select([]) }}>Close</button>{body}</aside>}</div>
    <div className="status"><span>{doc.nodes.length} objects</span><span>{doc.edges.length} connections</span><span>{S.sel.length} selected</span><span style={{ flex: 1 }} /><button className="ghost" style={{ padding: 0 }} onClick={() => setFocus(f => !f)}>{focus ? 'Show panels' : 'Focus'}</button><button className="ghost" style={{ padding: 0 }} onClick={() => setHelp(true)}>Shortcuts (?)</button></div>
    {present && <Present close={() => setPresent(false)} />}
    {palette && <Palette cmds={cmds} close={() => setPalette(false)} />}
    {help && <div className="modal" onClick={() => setHelp(false)}><div className="box" onClick={e => e.stopPropagation()}><h3>Keyboard shortcuts</h3>
      {[...TOOLS.filter(t => t[2]).map(t => [t[1], t[2]]), ['Undo / Redo', 'Ctrl+Z / Ctrl+Shift+Z'], ['Copy / Paste / Duplicate', 'Ctrl+C / V / D'], ['Select all', 'Ctrl+A'], ['Delete', 'Del'], ['Pan', 'Hold Space and drag'], ['Zoom', 'Wheel or pinch'], ['Commands', 'Ctrl+K'], ['Rename', 'Double click'], ['Deselect', 'Esc']].map(([a, b]) => <div key={a} className="cmd"><span>{a}</span><kbd>{b}</kbd></div>)}<button onClick={() => setHelp(false)}>Close</button></div></div>}
  </div>
}
function Empty() { return <div className="empty"><div><b style={{ color: 'var(--fg)', fontSize: 16 }}>Empty canvas</b><br />Pick a shape on the toolbar and click, draw with the pencil, describe a diagram in the Describe panel, or open a template from Home.</div></div> }
function Palette({ cmds, close }: { cmds: [string, string, () => void][]; close: () => void }) {
  const [q, setQ] = useState(''), [i, setI] = useState(0), list = cmds.filter(c => c[0].toLowerCase().includes(q.toLowerCase()))
  const go = (c?: [string, string, () => void]) => { if (c) { close(); c[2]() } }
  return <div className="modal" onClick={close}><div className="box" onClick={e => e.stopPropagation()}><input className="big" autoFocus placeholder="Type a command" value={q} onChange={e => { setQ(e.target.value); setI(0) }}
    onKeyDown={e => { if (e.key === 'Escape') close(); if (e.key === 'ArrowDown') { e.preventDefault(); setI(Math.min(i + 1, list.length - 1)) } if (e.key === 'ArrowUp') { e.preventDefault(); setI(Math.max(i - 1, 0)) } if (e.key === 'Enter') go(list[i]) }} />
    {list.map((c, k) => <div key={c[0]} className={'cmd' + (k === i ? ' act' : '')} onClick={() => go(c)}><span>{c[0]}</span><kbd>{c[1]}</kbd></div>)}{!list.length && <p className="dim">No matching command</p>}</div></div>
}
