import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { Logo, Mark } from './Logo'
import { listDocs, deleteDoc, validateDoc, saveDoc } from '../engine/storage'
import { TEMPLATES, buildTemplate } from '../engine/templates'
import { emptyDoc, type Doc } from '../engine/types'
import { Settings } from './Panels'
import { AccountChip } from './Account'
import { getPrefs, setPrefs } from '../theme'

export function Home() {
  const open = useStore(s => s.open), say = useStore(s => s.say)
  const [docs, setDocs] = useState<Doc[]>([]), [cfg, setCfg] = useState(false), [theme, setTheme] = useState(getPrefs().theme)
  useEffect(() => { listDocs().then(setDocs) }, [])
  const fromTemplate = async (i: number) => { const t = TEMPLATES[i], d = emptyDoc(t.name), b = buildTemplate(t); d.nodes = b.nodes; d.edges = b.edges; await saveDoc(d); open(d) }
  const importFile = async (f: File) => { try { const d = validateDoc(JSON.parse(await f.text())); await saveDoc(d); open(d) } catch (e) { say((e as Error).message) } }
  const cats = [...new Set(TEMPLATES.map(t => t.cat))]
  return <div className="home">
    <nav className="topnav"><Logo /><span className="grow" />
      <button className="ghost" onClick={() => { const n = theme === 'dark' ? 'light' : 'dark'; setTheme(n); setPrefs({ theme: n }) }} aria-label="Toggle theme">{theme === 'dark' ? '☀' : '☾'}</button>
      <button className="ghost" onClick={() => setCfg(true)}>Settings</button><AccountChip /></nav>
    <header className="hero"><Mark size={64} /><h1>Your ideas deserve more than<br />a flat canvas.</h1>
      <p>Think, design, simulate and explore in one visual workspace. Sketch with a pencil and turn it into clean lines, build diagrams, then step into 3D. Free, local first, no account.</p>
      <div className="row"><button className="primary cta" onClick={() => useStore.getState().newDoc()}>Start Creating</button>
        <button className="cta" onClick={() => document.getElementById('feat')?.scrollIntoView({ behavior: 'smooth' })}>Explore Features</button>
        <label className="btnlike cta">Open project file<input hidden type="file" accept=".json,.meedraw" onChange={e => { const f = e.target.files?.[0]; if (f) importFile(f) }} /></label></div></header>
    {docs.length > 0 && <section className="section"><h2>Your projects</h2><div className="cards">{docs.map(d => <div key={d.id} className="card" role="button" tabIndex={0} onClick={() => open(d)} onKeyDown={e => e.key === 'Enter' && open(d)}>
      <span className="tag">{d.nodes.length} objects, {d.strokes.length} strokes</span><b>{d.name}</b><small>Edited {new Date(d.updated).toLocaleString()}</small>
      <div><button className="ghost" onClick={async e => { e.stopPropagation(); if (confirm(`Delete "${d.name}"? This cannot be undone.`)) { await deleteDoc(d.id); setDocs(docs.filter(x => x.id !== d.id)) } }}>Delete</button></div></div>)}</div></section>}
    {cats.map(c => <section key={c} className="section"><h2>{c} templates</h2><div className="cards">{TEMPLATES.map((t, i) => t.cat === c && <button key={t.id} className="card" onClick={() => fromTemplate(i)}><span className="tag">{t.cat}</span><b>{t.name}</b><small>{t.blurb}</small></button>)}</div></section>)}
    <section className="section" id="feat"><h2>What is inside</h2><div className="feat">
      {[['Pencil to clean lines', 'Draw rough shapes or import a photo of a sketch. MeeDraw straightens them into shapes and solid lines. Your original is kept.'], ['2D diagrams', 'Shapes, connectors, auto layout in 8 styles, Make Beautiful, Mermaid code both ways.'], ['3D studio', 'Turn any diagram into an explorable 3D scene with exploded layers. Export GLB or a screenshot.'], ['Run your flowchart', 'Step through decisions and loops with variables, a safe expression engine and execution log.'], ['Review', 'Finds unconnected objects, loops, duplicate labels and decisions with missing branches.'], ['Describe it', 'Write a sentence and get an editable diagram with listed assumptions. Optional AI via your own key or local Ollama.'], ['Local and private', 'Everything is saved in your browser. Export PNG, SVG, PDF, JSON, Mermaid, Markdown, CSV any time.'], ['Versions', 'Checkpoints and one click restore. Every undo step is kept for the session.']].map(([a, b]) => <div key={a}><b>{a}</b><span>{b}</span></div>)}</div></section>
    <section className="section"><h2>FAQ</h2><div className="feat"><div><b>Do I need an account?</b><span>No. Projects live in this browser. Use Export to move them.</span></div><div><b>Does it need AI?</b><span>No. Everything except "describe it with AI" works offline. Without AI, a built in parser handles step lists and if/else sentences.</span></div><div><b>Can several people edit together?</b><span>Not yet. See the README for the planned design.</span></div></div></section>
    <div className="foot">MeeDraw · part of MeeBuilds · Think It. Draw It. Build It. Explore It.</div>
    {cfg && <div className="modal" onClick={() => setCfg(false)}><div className="box" onClick={e => e.stopPropagation()}><Settings /><button onClick={() => setCfg(false)}>Close</button></div></div>}
  </div>
}
