import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { useUi } from './ui'
import { parseMermaid, toMermaid, placed } from '../engine/mermaid'
import { layout } from '../engine/layout'
import { lint } from '../engine/lint'
import { simulate, type SimResult } from '../engine/sim'
import { textToDiagram } from '../engine/text2diagram'
import { aiGenerate, loadAi, saveAi, type AiConfig } from '../engine/ai'
import { validateDoc, listVersions, type Version } from '../engine/storage'
import { toSvg, svgToPng, toMarkdown, toCsv, download, printPdf } from '../engine/exporters'
import { getPrefs, setPrefs } from '../theme'
import type { Vars } from '../engine/expr'
import type { Kind } from '../engine/types'
import { useAccount } from '../cloud/account'
import { useSync, saveToDrive, unlink, syncNow, openFromDrive } from '../cloud/sync'
import { listMine, listPeople, shareWith, unshare, shareLink, linkDrive, pickFile, type Meta, type Perm } from '../cloud/drive'
import { AGENTS, logAgent, readLog, type Proposal } from '../engine/agents'
import { tableSize } from '../engine/geom'
import { importText, toDot } from '../engine/importers'

const KINDS: Kind[] = ['frame', 'process', 'start', 'end', 'decision', 'io', 'service', 'database', 'queue', 'actor', 'cloud', 'note', 'text', 'table']
export function Inspector() {
  const { doc, sel, patch } = useStore(), n = sel.length === 1 ? doc.nodes.find(x => x.id === sel[0]) : null, e = sel.length === 1 ? doc.edges.find(x => x.id === sel[0]) : null
  const st = sel.length === 1 ? doc.strokes.find(x => x.id === sel[0]) : null
  if (!sel.length) return <><h3>Properties</h3><p className="dim">Select an object to edit it. Double click to rename. Drag the cyan dot on a selected shape to connect it. Drag the corner to resize.</p></>
  if (n) { const set = (p: Partial<typeof n>) => patch(d => { Object.assign(d.nodes.find(x => x.id === n.id)!, p) }, true)
    return <><h3>Object</h3><label>Text<textarea style={{ minHeight: 60, fontFamily: 'inherit' }} value={n.text} onChange={ev => patch(d => { d.nodes.find(x => x.id === n.id)!.text = ev.target.value })} /></label>
      {n.kind === 'table' && <label>Table (title, then one row per line, cells split by |)<textarea style={{ minHeight: 90, fontFamily: 'monospace' }} value={n.text} onChange={ev => { const [w, h] = tableSize(ev.target.value); set({ text: ev.target.value, w, h }) }} /></label>}
      <label>Speaker notes<textarea style={{ minHeight: 50, fontFamily: 'inherit' }} placeholder="Shown in presentation mode" value={n.notes ?? ''} onChange={ev => patch(d => { d.nodes.find(x => x.id === n.id)!.notes = ev.target.value })} /></label>
      <label>Type<select value={n.kind} onChange={ev => set({ kind: ev.target.value as Kind })}>{KINDS.map(k => <option key={k}>{k}</option>)}</select></label>
      <label>Shape<select value={n.shape} onChange={ev => set({ shape: ev.target.value as never })}>{[['rect', 'Rectangle'], ['round', 'Rounded'], ['ellipse', 'Ellipse'], ['diamond', 'Diamond'], ['hex', 'Hexagon'], ['cylinder', 'Cylinder'], ['triangle', 'Triangle'], ['para', 'Parallelogram'], ['pent', 'Pentagon'], ['star', 'Star'], ['cross', 'Cross'], ['doc', 'Document']].map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <div className="grid2"><label>Width<input type="number" value={Math.round(n.w)} onChange={ev => set({ w: Math.max(30, +ev.target.value) })} /></label><label>Height<input type="number" value={Math.round(n.h)} onChange={ev => set({ h: Math.max(24, +ev.target.value) })} /></label>
        <label>X<input type="number" value={Math.round(n.x)} onChange={ev => set({ x: +ev.target.value })} /></label><label>Y<input type="number" value={Math.round(n.y)} onChange={ev => set({ y: +ev.target.value })} /></label>
        <label>Fill<input type="color" value={n.fill ?? '#ffffff'} onChange={ev => set({ fill: ev.target.value })} /></label><label>Outline<input type="color" value={n.stroke ?? '#6366f1'} onChange={ev => set({ stroke: ev.target.value })} /></label></div>
      <div className="row" style={{ justifyContent: 'flex-start' }}><button onClick={() => set({ locked: !n.locked })}>{n.locked ? 'Unlock' : 'Lock'}</button><button onClick={() => patch(d => { const i = d.nodes.findIndex(x => x.id === n.id); const [m] = d.nodes.splice(i, 1); d.nodes.push(m) }, true)}>Bring to front</button></div></> }
  if (e) return <><h3>Connection</h3><label>Label<input value={e.label ?? ''} onChange={ev => patch(d => { d.edges.find(x => x.id === e.id)!.label = ev.target.value })} /></label>
    <label>Route<select value={e.route ?? 'straight'} onChange={ev => patch(d => { d.edges.find(x => x.id === e.id)!.route = ev.target.value as never }, true)}><option>straight</option><option>curve</option><option>orth</option></select></label>
    <div className="row" style={{ justifyContent: 'flex-start' }}><button onClick={() => patch(d => { const x = d.edges.find(y => y.id === e.id)!; x.dashed = !x.dashed }, true)}>Dashed</button><button onClick={() => patch(d => { const x = d.edges.find(y => y.id === e.id)!; [x.from, x.to] = [x.to, x.from] }, true)}>Reverse</button></div></>
  if (st) return <><h3>Stroke</h3><p className="dim">{st.tool}, {st.pts.length} points{st.solid ? ', solid' : ''}</p><div className="row" style={{ justifyContent: 'flex-start' }}><button onClick={() => useStore.getState().convertSketches()}>Convert to shape</button><button onClick={() => useStore.getState().solidifySketches()}>Solid lines</button></div></>
  return <><h3>{sel.length} selected</h3><p className="dim">Delete, duplicate, copy and paste work on the whole selection.</p></>
}
export function CodePanel() {
  const { doc, load, say, patch } = useStore(), gen = useMemo(() => toMermaid(doc.nodes, doc.edges), [doc.nodes, doc.edges])
  const [src, setSrc] = useState(doc.mermaidSource ?? gen), [err, setErr] = useState<string | null>(null), [svg, setSvg] = useState(''), dirty = useRef(false)
  useEffect(() => { if (!dirty.current) setSrc(gen) }, [gen])
  const big = src.length > 20000
  useEffect(() => { if (big) { setSvg(''); setErr(null); return } let dead = false; const t = setTimeout(async () => { try { const m = (await import('mermaid')).default; m.initialize({ startOnLoad: false, securityLevel: 'strict', theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'default' }); await m.parse(src); const r = await m.render('mm' + Math.random().toString(36).slice(2), src); if (!dead) { setSvg(r.svg); setErr(null) } } catch (e) { if (!dead) { setErr(String((e as Error).message).split('\n').slice(0, 3).join(' ')); setSvg('') } } }, 400); return () => { dead = true; clearTimeout(t) } }, [src, big])
  const apply = () => { try { const p = parseMermaid(src); load(placed(p), p.edges, { replace: true }); dirty.current = false; patch(d => { delete d.mermaidSource }); say(p.warnings.length ? `Imported with ${p.warnings.length} note(s): ${p.warnings[0]}` : 'Diagram updated from code') } catch (e) { patch(d => { d.mermaidSource = src }); say((e as Error).message) } }
  return <><div className="head"><h3>Mermaid code</h3><button className="primary" onClick={apply}>Apply to canvas</button></div>
    <textarea spellCheck={false} wrap="off" value={src} onChange={e => { dirty.current = true; setSrc(e.target.value) }} aria-label="Mermaid source" />
    {big ? <div className="issue">Live preview and syntax check are off for very large code (over 20,000 characters) to keep the app fast. Apply still works.</div> : err ? <div className="issue error">{err}</div> : <div className="issue info">Syntax OK. {dirty.current ? 'Press Apply to update the canvas.' : 'Canvas edits update this code live.'}</div>}
    <div className="row" style={{ justifyContent: 'flex-start' }}>{dirty.current && <button onClick={() => { dirty.current = false; setSrc(gen) }}>Reset from canvas</button>}<button onClick={() => navigator.clipboard.writeText(src).then(() => say('Copied'))}>Copy</button></div>
    {svg && <div className="log" style={{ maxHeight: 260, background: 'var(--surface)' }} dangerouslySetInnerHTML={{ __html: svg }} />}</>
}
export function RunPanel() {
  const { doc } = useStore(), setHl = useUi(s => s.setHl), [inputs, setInputs] = useState(''), [res, setRes] = useState<SimResult | null>(null), [at, setAt] = useState(-1), timer = useRef<ReturnType<typeof setInterval>>(undefined)
  const [bps, setBps] = useState<Set<string>>(new Set())
  const parse = (): Vars => { const v: Vars = {}; inputs.split(/[,\n;]/).map(s => s.trim()).filter(Boolean).forEach(p => { const [k, ...r] = p.split('='); const x = r.join('=').trim(); v[k.trim()] = x === 'true' ? true : x === 'false' ? false : x !== '' && !isNaN(+x) ? +x : x }); return v }
  const show = (r: SimResult, i: number) => { setAt(i); const s = r.steps[i]; setHl(s ? { [s.node]: '#10b981' } : {}) }
  const run = (autoplay: boolean) => { clearInterval(timer.current); const r = simulate(doc.nodes, doc.edges, parse(), { breakpoints: bps }); setRes(r); if (!autoplay) { show(r, r.steps.length - 1); return } let i = 0; show(r, 0); timer.current = setInterval(() => { i++; if (i >= r.steps.length) { clearInterval(timer.current); return } show(r, i) }, 500) }
  useEffect(() => () => { clearInterval(timer.current); setHl({}) }, [setHl])
  const cur = res?.steps[at], sel = useStore(s => s.sel)
  return <><h3>Run flowchart</h3><p className="dim">Process "x = x + 1", decision "x &lt; 5", output "print x". Label branches yes and no.</p>
    <label>Starting variables<input placeholder="n=5, name=Ada" value={inputs} onChange={e => setInputs(e.target.value)} /></label>
    <div className="row" style={{ justifyContent: 'flex-start' }}><button className="primary" onClick={() => run(true)}>Play</button><button onClick={() => run(false)}>Run to end</button>
      <button disabled={!res || at <= 0} onClick={() => res && show(res, at - 1)}>Back</button><button disabled={!res || at >= res.steps.length - 1} onClick={() => res && show(res, at + 1)}>Step</button><button onClick={() => { clearInterval(timer.current); setRes(null); setAt(-1); setHl({}) }}>Reset</button></div>
    {sel.length === 1 && doc.nodes.some(n => n.id === sel[0]) && <button onClick={() => setBps(b => { const n = new Set(b); n.has(sel[0]) ? n.delete(sel[0]) : n.add(sel[0]); return n })}>{bps.has(sel[0]) ? 'Remove' : 'Add'} breakpoint on selected</button>}
    {res?.error && <div className="issue error">{res.error}</div>}{res?.status === 'limit' && <div className="issue">Stopped after {res.steps.length} steps. This may be an endless loop.</div>}{res?.status === 'waiting' && <div className="issue info">Paused at a breakpoint.</div>}
    {cur && <><h3>Variables</h3><div className="log">{Object.keys(cur.vars).length ? Object.entries(cur.vars).map(([k, v]) => <div key={k}>{k} = {String(v)}</div>) : 'none'}</div></>}
    {res && <><h3>Log</h3><div className="log">{res.steps.map((s, i) => <div key={i} className={i === at ? 'cur' : ''} onClick={() => show(res, i)}>{i + 1}. {s.note}</div>)}</div>
      <h3>Output</h3><div className="log">{res.steps.filter(s => s.out !== undefined && s.out !== '').map((s, i) => <div key={i}>{s.out}</div>) || ''}</div></>}</>
}
export function ReviewPanel() {
  const { doc, select } = useStore(), issues = useMemo(() => lint(doc.nodes, doc.edges), [doc.nodes, doc.edges])
  return <><h3>Review</h3>{!issues.length && <div className="issue info">No problems found. {doc.nodes.length} objects, {doc.edges.length} connections.</div>}
    {issues.map((i, k) => <div key={k} className={'issue ' + i.level} onClick={() => select(i.nodes)}>{i.msg}</div>)}
    <h3>Statistics</h3><div className="log">Objects {doc.nodes.length}<br />Connections {doc.edges.length}<br />Sketch strokes {doc.strokes.length}<br />Decisions {doc.nodes.filter(n => n.kind === 'decision').length}</div></>
}
export function AiPanel() {
  const { load, say } = useStore(), [text, setText] = useState(''), [res, setRes] = useState<{ n: number; assumptions: string[] } | null>(null), [cfg, setCfg] = useState<AiConfig | null>(loadAi()), [busy, setBusy] = useState(false), [show, setShow] = useState(false)
  const place = (g: ReturnType<typeof textToDiagram>) => { const pos = layout(g.nodes, g.edges, 'TB'); load(g.nodes.map(n => ({ ...n, x: pos[n.id].x, y: pos[n.id].y, w: Math.max(n.w, n.text.length * 8 + 40) })), g.edges); setRes({ n: g.nodes.length, assumptions: g.assumptions }) }
  return <><h3>Describe a diagram</h3><textarea style={{ minHeight: 110, fontFamily: 'inherit' }} placeholder={'User enters email, then OTP is sent. If the code is correct, open dashboard, else show error.'} value={text} onChange={e => setText(e.target.value)} />
    <div className="row" style={{ justifyContent: 'flex-start' }}><button className="primary" disabled={!text.trim()} onClick={() => place(textToDiagram(text))}>Build (works offline)</button>
      <button disabled={!cfg || !text.trim() || busy} title={cfg ? '' : 'Add a provider below first'} onClick={async () => { setBusy(true); try { place(await aiGenerate(cfg!, text)) } catch (e) { say((e as Error).message) } setBusy(false) }}>{busy ? 'Thinking…' : 'Build with AI'}</button></div>
    {res && <><div className="issue info">Added {res.n} objects. Nothing was removed. Undo reverts it.</div>{res.assumptions.map((a, i) => <div key={i} className="issue">Assumption: {a}</div>)}</>}
    <button className="ghost" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'} AI provider settings</button>
    {show && <><p className="dim">Optional. Your key stays in this browser and is sent only to the address you enter. Ollama on your own computer needs no key.</p>
      <label>Type<select value={cfg?.kind ?? 'openai'} onChange={e => setCfg({ kind: e.target.value as never, baseUrl: e.target.value === 'ollama' ? 'http://localhost:11434' : 'https://api.openai.com/v1', model: cfg?.model ?? '', apiKey: cfg?.apiKey })}><option value="openai">OpenAI compatible</option><option value="ollama">Ollama</option></select></label>
      <label>Address<input value={cfg?.baseUrl ?? ''} onChange={e => setCfg({ ...(cfg ?? { kind: 'openai', model: '' }), baseUrl: e.target.value })} /></label><label>Model<input value={cfg?.model ?? ''} onChange={e => setCfg({ ...(cfg ?? { kind: 'openai', baseUrl: '' }), model: e.target.value })} /></label>
      <label>API key<input type="password" value={cfg?.apiKey ?? ''} onChange={e => setCfg({ ...(cfg ?? { kind: 'openai', baseUrl: '', model: '' }), apiKey: e.target.value })} /></label>
      <div className="row" style={{ justifyContent: 'flex-start' }}><button onClick={() => { saveAi(cfg); say('Saved') }}>Save</button><button onClick={() => { saveAi(null); setCfg(null) }}>Remove</button></div></>}</>
}
export function VersionsPanel() {
  const { doc, checkpoint, restore } = useStore(), [list, setList] = useState<Version[]>([]), [name, setName] = useState('')
  const refresh = () => listVersions(doc.id).then(setList); useEffect(() => { refresh() }, [doc.id])
  return <><h3>Versions</h3><div className="row" style={{ justifyContent: 'flex-start' }}><input placeholder="Name this checkpoint" value={name} onChange={e => setName(e.target.value)} /><button className="primary" onClick={async () => { await checkpoint(name || 'Checkpoint'); setName(''); refresh() }}>Save</button></div>
    {!list.length && <p className="dim">No checkpoints yet. Save one before a big change.</p>}
    {list.map(v => { const a = new Set(v.doc.nodes.map(n => n.id)), cur = new Set(doc.nodes.map(n => n.id)); const added = doc.nodes.filter(n => !a.has(n.id)).length, removed = v.doc.nodes.filter(n => !cur.has(n.id)).length
      return <div key={v.vid} className="issue info"><b>{v.name}</b><br /><small>{new Date(v.at).toLocaleString()} · now has +{added} −{removed} objects vs this</small><br /><button onClick={() => restore(v.doc)}>Restore</button></div> })}</>
}
export function ExportPanel() {
  const { doc, sel, say } = useStore(), [dark, setDark] = useState(false), [tr, setTr] = useState(false), [scale, setScale] = useState(2), [only, setOnly] = useState(false)
  const svg = () => toSvg(doc, { dark, transparent: tr, only: only ? sel : undefined }), nm = doc.name.replace(/[^\w-]+/g, '_') || 'diagram'
  const run = (f: () => void | Promise<void>) => async () => { try { await f() } catch (e) { say((e as Error).message) } }
  return <><h3>Export</h3><label style={{ flexDirection: 'row', gap: 6 }}><input type="checkbox" checked={dark} onChange={e => setDark(e.target.checked)} />Dark background</label>
    <label style={{ flexDirection: 'row', gap: 6 }}><input type="checkbox" checked={tr} onChange={e => setTr(e.target.checked)} />Transparent background</label>
    <label style={{ flexDirection: 'row', gap: 6 }}><input type="checkbox" checked={only} disabled={!sel.length} onChange={e => setOnly(e.target.checked)} />Selection only</label>
    <label>PNG scale<select value={scale} onChange={e => setScale(+e.target.value)}><option value={1}>1x</option><option value={2}>2x</option><option value={4}>4x (high resolution)</option></select></label>
    <div className="grid2"><button onClick={run(async () => download(nm + '.png', await svgToPng(svg(), scale)))}>PNG</button><button onClick={run(() => download(nm + '.svg', svg(), 'image/svg+xml'))}>SVG</button>
      <button onClick={run(() => printPdf(svg()))}>PDF (print)</button><button onClick={run(() => download(nm + '.meedraw.json', JSON.stringify(doc, null, 1), 'application/json'))}>Project JSON</button>
      <button onClick={run(() => download(nm + '.mmd', toMermaid(doc.nodes, doc.edges)))}>Mermaid</button><button onClick={run(() => download(nm + '.md', toMarkdown(doc)))}>Documentation</button><button onClick={run(() => download(nm + '.csv', toCsv(doc), 'text/csv'))}>CSV edges</button><button onClick={run(() => download(nm + '.dot', toDot(doc.nodes, doc.edges)))}>Graphviz DOT</button></div>
    <h3 style={{ marginTop: 10 }}>Import</h3><p className="dim">Project JSON, Mermaid (.mmd or Markdown), Graphviz (.dot), PlantUML (.puml) or CSV edge list.</p>
    <label className="btnlike">Choose file<input hidden type="file" accept=".json,.mmd,.md,.dot,.gv,.puml,.plantuml,.csv,.txt" onChange={ev => { const input = ev.target, f = input.files?.[0]; run(async () => { if (!f) return; if (f.size > 5e6) throw new Error('File is larger than 5 MB'); const t = await f.text(); if (/\.json$/i.test(f.name)) { const d = validateDoc(JSON.parse(t)); useStore.getState().load(d.nodes, d.edges); say(`Added ${d.nodes.length} objects from the project file`); return } const r = importText(f.name, t); useStore.getState().load(placed(r), r.edges); say(`${r.format}: added ${r.nodes.length} objects, ${r.edges.length} connections${r.warnings.length ? '. ' + r.warnings[0] : ''}`) })().finally(() => { input.value = '' }) }} /></label></>
}
export function Settings() {
  const [p, setP] = useState(getPrefs()), up = (x: Partial<typeof p>) => { setP({ ...p, ...x }); setPrefs(x) }
  return <><h3>Appearance</h3><label>Theme<select value={p.theme} onChange={e => up({ theme: e.target.value as never })}><option value="system">Follow system</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
    <label>Accent colour<input type="color" value={p.accent} onChange={e => up({ accent: e.target.value })} /></label><label>Grid colour<input type="color" value={p.grid || '#c4c8e0'} onChange={e => up({ grid: e.target.value })} /></label>
    <button onClick={() => up({ theme: 'system', accent: '#4f46e5', grid: '' })}>Reset to defaults</button>
    <h3 style={{ marginTop: 14 }}>Privacy</h3><p className="dim">Projects are stored in this browser (IndexedDB), not encrypted, and never uploaded. AI is off unless you add a provider.</p></>
}

export function AgentsPanel() {
  const { doc, patch, say } = useStore(), [props, setProps] = useState<{ agent: string; p: Proposal }[]>([]), [log, setLog] = useState(readLog())
  const run = (id: string) => { const a = AGENTS.find(x => x.id === id)!, out = a.run(doc); logAgent({ agent: a.name, action: 'run', what: `${out.length} proposal(s)`, project: doc.name }); setProps(p => [...p.filter(x => x.agent !== a.name), ...out.map(o => ({ agent: a.name, p: o }))]); setLog(readLog()) }
  const apply = (x: { agent: string; p: Proposal }) => { patch(d => x.p.apply!(d), true); logAgent({ agent: x.agent, action: 'apply', what: x.p.title, project: doc.name }); setProps(l => l.filter(y => y !== x)); setLog(readLog()); say('Applied. Undo brings it back') }
  const dismiss = (x: { agent: string; p: Proposal }) => { logAgent({ agent: x.agent, action: 'dismiss', what: x.p.title, project: doc.name }); setProps(l => l.filter(y => y !== x)); setLog(readLog()) }
  return <><h3>Agents</h3><p className="dim">Agents read your diagram and only suggest. Nothing changes until you press Apply, and every Apply can be undone.</p>
    {AGENTS.map(a => <div key={a.id} className="issue info"><b>{a.name}</b><br /><small>{a.description}</small><br /><button onClick={() => run(a.id)}>Run</button></div>)}
    {props.map(x => <div key={x.p.id} className="issue"><small className="dim">{x.agent}</small><br /><b>{x.p.title}</b><br /><small>{x.p.detail}</small>
      {x.p.output && <textarea readOnly style={{ minHeight: 120 }} value={x.p.output} />}<div className="row" style={{ justifyContent: 'flex-start', marginTop: 4 }}>{x.p.apply && <button className="primary" onClick={() => apply(x)}>Apply</button>}{x.p.output && <button onClick={() => navigator.clipboard.writeText(x.p.output!).then(() => say('Copied'))}>Copy</button>}<button onClick={() => dismiss(x)}>Dismiss</button></div></div>)}
    <h3>Audit log</h3><div className="log">{log.length ? [...log].reverse().slice(0, 30).map((l, i) => <div key={i}>{new Date(l.at).toLocaleTimeString()} {l.agent}: {l.action} {l.what}</div>) : 'Nothing yet'}</div></>
}

const ago = (t: number) => (t ? new Date(t).toLocaleTimeString() : '')
export function SharePanel() {
  const acc = useAccount(), sync = useSync(), { doc, say } = useStore(), [mine, setMine] = useState<Meta[] | null>(null), [people, setPeople] = useState<Perm[]>([]), [email, setEmail] = useState(''), [role, setRole] = useState<'writer' | 'reader'>('writer'), [busy, setBusy] = useState(false)
  const link = sync.link, guard = async (f: () => Promise<unknown>) => { setBusy(true); try { await f() } catch (e) { say((e as Error).message) } setBusy(false) }
  useEffect(() => { if (link && sync.state !== 'needsLink') listPeople(link.fileId).then(setPeople).catch(() => setPeople([])) }, [link?.fileId, sync.state === 'synced']) // eslint-disable-line react-hooks/exhaustive-deps
  if (acc.status !== 'in') return <><h3>Share and sync</h3><p className="dim">Sign in with Google to save this project to your Google Drive, keep it in sync across devices and edit it together with other people. Your files stay in your own Drive.</p><button className="primary" onClick={() => acc.signIn()}>Sign in with Google</button>{acc.error && <div className="issue error">{acc.error}</div>}</>
  const label: Record<string, string> = { off: 'Not on Drive', idle: 'Ready', syncing: sync.msg || 'Syncing…', synced: `Synced ${ago(sync.at)}`, offline: sync.msg, needsLink: sync.msg, error: sync.msg, readonly: sync.msg }
  return <><h3>Share and sync</h3>
    {sync.state === 'needsLink' && <div className="issue"><b>Allow Google Drive once</b><br /><small>MeeBuilds keeps this for all its applications, so you will not be asked again.</small><br /><button className="primary" onClick={() => guard(async () => { if (!(await linkDrive())) say('Could not start the Google Drive permission. Try again.') })}>Allow Google Drive</button></div>}
    {!link ? <><p className="dim">This project is only on this device.</p><button className="primary" disabled={busy} onClick={() => guard(saveToDrive)}>Save to Google Drive</button></>
      : <><div className={'issue ' + (sync.state === 'error' ? 'error' : sync.state === 'synced' ? 'info' : '')}><b>{label[sync.state]}</b>{sync.state === 'synced' && <><br /><small>Saves by itself a moment after every change and checks for other people's changes every 15 seconds.</small></>}</div>
        {sync.note && <div className="issue info">{sync.note}</div>}
        <div className="row" style={{ justifyContent: 'flex-start' }}><button onClick={() => void syncNow()}>Sync now</button><button onClick={unlink}>Stop syncing</button></div>
        {link.canEdit && <><h3>Invite people</h3><label>Email<input type="email" placeholder="name@example.com" value={email} onChange={e => setEmail(e.target.value)} /></label>
          <div className="row" style={{ justifyContent: 'flex-start' }}><select value={role} onChange={e => setRole(e.target.value as never)}><option value="writer">Can edit</option><option value="reader">Can view</option></select><button className="primary" disabled={busy || !email} onClick={() => guard(async () => { await shareWith(link.fileId, email.trim(), role); setEmail(''); setPeople(await listPeople(link.fileId)); say('Invitation sent by Google Drive') })}>Invite</button></div></>}
        <button onClick={() => navigator.clipboard.writeText(shareLink(link.fileId)).then(() => say('Link copied. People you invited open it and sign in.'))}>Copy link</button>
        {people.length > 0 && <><h3>People with access</h3>{people.map(p => <div key={p.id} className="issue info"><b>{p.displayName || p.emailAddress || p.type}</b> <small>{p.role === 'writer' ? 'can edit' : p.role === 'owner' ? 'owner' : 'can ' + (p.role === 'reader' ? 'view' : p.role)}</small>{p.role !== 'owner' && link.canEdit && <button className="ghost" onClick={() => guard(async () => { await unshare(link.fileId, p.id); setPeople(await listPeople(link.fileId)) })}>Remove</button>}</div>)}</>}</>}
    <h3>Open from Google Drive</h3>
    <div className="row" style={{ justifyContent: 'flex-start' }}><button disabled={busy} onClick={() => guard(async () => setMine(await listMine()))}>My MeeDraw files</button><button disabled={busy} onClick={() => guard(async () => { const id = await pickFile(); if (id) await openFromDrive(id) })}>Choose a shared file</button></div>
    {mine && (mine.length ? mine.map(m => <div key={m.id} className="issue info" onClick={() => void openFromDrive(m.id)}><b>{m.name}</b><br /><small>{m.modifiedTime ? new Date(m.modifiedTime).toLocaleString() : ''}</small></div>) : <p className="dim">No MeeDraw files in your Drive yet.</p>)}
    <p className="dim" style={{ fontSize: 12 }}>"{doc.name}" is saved as a .meedraw file in your Drive. MeeDraw can only see files it created or that you pick. Two people editing the same object at once: yours is kept.</p></>
}
