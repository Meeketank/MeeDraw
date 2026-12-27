import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { useStore } from '../store'
import { buildScene } from '../engine/spatial'
import type { DNode, Kind } from '../engine/types'

const COL: Partial<Record<Kind, number>> = { start: 0x10b981, end: 0xef6a5b, decision: 0xf59e0b, database: 0x06b6d4, service: 0x6366f1, queue: 0x8b5cf6, io: 0x14b8a6, actor: 0xec4899, cloud: 0x38bdf8, note: 0xfde68a, process: 0x5b6cf0 }
const KIND_WORD: Record<Kind, string> = { start: 'Start', end: 'End', decision: 'Decision', database: 'Database', service: 'Service', queue: 'Queue', io: 'Input / output', actor: 'Person or client', cloud: 'External system', note: 'Note', process: 'Step', text: 'Label' }
function sprite(text: string, w: number, bg: string | null, fg = '#fff', big = false) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d')!
  if (bg) { g.fillStyle = bg; g.beginPath(); g.roundRect(4, 4, 504, 120, 28); g.fill() }
  g.fillStyle = fg; g.font = `${big ? 700 : 600} ${big ? 54 : 46}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'
  const t = text.length > 20 ? text.slice(0, 19) + '…' : text; g.fillText(t, 256, 66)
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false })); sp.scale.set(w, w / 4, 1); sp.renderOrder = 10; return sp
}
function geoFor(n: DNode) {
  switch (n.kind) {
    case 'database': return new THREE.CylinderGeometry(0.7, 0.7, 0.9, 32)
    case 'decision': return new THREE.OctahedronGeometry(0.85)
    case 'start': case 'end': return new THREE.CylinderGeometry(0.7, 0.7, 0.35, 32)
    case 'cloud': return new THREE.IcosahedronGeometry(0.75, 1)
    case 'actor': return new THREE.CapsuleGeometry(0.4, 0.7, 6, 14)
    case 'queue': return new THREE.BoxGeometry(1.8, 0.5, 0.7)
    default: return new THREE.BoxGeometry(1.5, 0.6, 1)
  }
}
type Api = { shot: () => void; glb: () => void; view: (v: string) => void; save: () => void; goto: (i: number) => void; ortho: (b: boolean) => void; importGlb: (f: File) => void; style: (s: string) => void; layers: (v: number) => void }
export function Studio({ focus }: { focus: string | null }) {
  const host = useRef<HTMLDivElement>(null), api = useRef<Api | null>(null)
  const doc = useStore(s => s.doc), selId = useStore(s => s.sel[0])
  const scene3 = useMemo(() => buildScene(doc.nodes, doc.edges), [doc.nodes, doc.edges])
  const [layers, setLayers] = useState(1), [style, setStyle] = useState<'solid' | 'wire' | 'glass'>('solid'), [fps, setFps] = useState(0), [picked, setPicked] = useState<string | null>(focus ?? null)
  const [ortho, setOrtho] = useState(false)
  useEffect(() => { if (selId) setPicked(selId) }, [selId])
  const pickRef = useRef<(id: string | null) => void>(() => {}); pickRef.current = id => { setPicked(id); useStore.getState().select(id ? [id] : []) }
  const focusRef = useRef<string | null>(null); focusRef.current = picked
  useEffect(() => {
    const el = host.current!, scene = new THREE.Scene(), W = () => el.clientWidth || 800, H = () => el.clientHeight || 600
    const dark = document.documentElement.dataset.theme !== 'light'; scene.background = new THREE.Color(dark ? 0x12131f : 0xeef0f7)
    const persp = new THREE.PerspectiveCamera(45, W() / H(), 0.1, 2000), orthoCam = new THREE.OrthographicCamera(-10, 10, 8, -8, 0.1, 2000); let cam: THREE.Camera = persp
    const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.setSize(W(), H()); el.appendChild(r.domElement)
    const ctl = new OrbitControls(persp, r.domElement); ctl.enableDamping = true; ctl.maxPolarAngle = Math.PI * 0.495
    scene.add(new THREE.HemisphereLight(0xffffff, 0x404060, 1.2)); const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(6, 14, 8); scene.add(sun)
    const S = scene3, arch = S.mode === 'architecture', gap = 3
    const floorY = arch ? -0.6 : -0.45
    const gridSize = Math.ceil(Math.max(S.half.x, S.half.z) * 2.2 / 2) * 2
    const grid = new THREE.GridHelper(gridSize, gridSize / 2, dark ? 0x4f46e5 : 0x8b8fe0, dark ? 0x2a2b45 : 0xc9cbe4); grid.position.y = floorY; scene.add(grid)
    // tier plates (architecture): translucent floors with a name, so height has a meaning
    const plates: THREE.Group[] = []
    S.tiers.forEach(t => { const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.BoxGeometry(S.half.x * 2, 0.06, S.half.z * 2), new THREE.MeshStandardMaterial({ color: dark ? 0x3a3d7a : 0xa5b4fc, transparent: true, opacity: 0.22 })); g.add(m)
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: dark ? 0x8b8fe8 : 0x4f46e5 })); g.add(e)
      const lb = sprite(t.name, 3.2, dark ? 'rgba(79,70,229,.85)' : 'rgba(79,70,229,.9)'); lb.position.set(-S.half.x + 1.9, 0.1, S.half.z - 0.3); g.add(lb); g.userData.base = t.y; g.position.y = t.y - 0.5; scene.add(g); plates.push(g) })
    const meshes: THREE.Mesh[] = [], byId = new Map<string, THREE.Mesh>(), mats = new Map<string, THREE.MeshStandardMaterial>()
    doc.nodes.forEach(n => {
      const pl = S.placed.find(p => p.id === n.id)!, m = new THREE.MeshStandardMaterial({ color: COL[n.kind] ?? 0x5b6cf0, roughness: 0.4, metalness: 0.1, transparent: true }); mats.set(n.id, m)
      const mesh = new THREE.Mesh(geoFor(n), m); mesh.userData = { id: n.id, base: pl.y, tier: pl.tier, text: n.text, kind: n.kind }; mesh.position.set(pl.x, pl.y, pl.z); scene.add(mesh); meshes.push(mesh); byId.set(n.id, mesh)
      mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4 })))
      const l = sprite(n.text, 2.6, 'rgba(14,15,30,.85)'); l.position.set(0, 1.25, 0); mesh.add(l)
      if (!arch && !['start', 'end', 'note', 'text'].includes(n.kind)) { const b = sprite(String(pl.step), 0.7, '#4f46e5', '#fff', true); b.position.set(-0.9, 0.7, 0.6); mesh.add(b) }
    })
    const links: { a: THREE.Mesh; b: THREE.Mesh; id: string; line: THREE.Line; cone: THREE.Mesh; lab?: THREE.Sprite; from: string; to: string }[] = []
    const eCol = dark ? 0xa5b4fc : 0x4f46e5
    doc.edges.forEach(e => { const a = byId.get(e.from), b = byId.get(e.to); if (!a || !b) return
      const line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: eCol, transparent: true })), cone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.4, 12), new THREE.MeshBasicMaterial({ color: eCol, transparent: true }))
      const lab = e.label ? sprite(e.label, 1.2, 'rgba(14,15,30,.75)') : undefined; if (lab) scene.add(lab); scene.add(line, cone); links.push({ a, b, id: e.id, line, cone, lab, from: e.from, to: e.to }) })
    let lay = 1; const lift = () => { meshes.forEach(m => { m.position.y = m.userData.base * lay }); plates.forEach(g => { g.position.y = g.userData.base * lay - 0.5 })
      links.forEach(({ a, b, line, cone, lab }) => { const d = b.position.clone().sub(a.position), len = d.length(); if (len < 0.01) return; const dir = d.clone().normalize(), p0 = a.position.clone().add(dir.clone().multiplyScalar(0.85)), p1 = b.position.clone().sub(dir.clone().multiplyScalar(0.95))
        line.geometry.setFromPoints([p0, p1]); cone.position.copy(p1.clone().add(dir.clone().multiplyScalar(0.12))); cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); lab?.position.copy(p0.clone().add(p1).multiplyScalar(0.5)).add(new THREE.Vector3(0, 0.3, 0)) }) }
    // focus: highlight the picked object and everything directly connected; fade the rest
    let lastFocus: string | null | undefined = undefined
    const applyFocus = () => { const f = focusRef.current; if (f === lastFocus) return; lastFocus = f; const near = new Set<string>(f ? [f] : []); if (f) links.forEach(l => { if (l.from === f) near.add(l.to); if (l.to === f) near.add(l.from) })
      mats.forEach((m, id) => { m.opacity = !f || near.has(id) ? 1 : 0.15; m.emissive.setHex(id === f ? 0x444488 : 0) })
      links.forEach(l => { const on = !f || l.from === f || l.to === f; (l.line.material as THREE.LineBasicMaterial).opacity = on ? 1 : 0.1; (l.cone.material as THREE.MeshBasicMaterial).opacity = on ? 1 : 0.1; if (l.lab) l.lab.visible = on }) }
    const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(); let down = [0, 0]
    const hit = (e: PointerEvent) => { const b = r.domElement.getBoundingClientRect(); mouse.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); ray.setFromCamera(mouse, cam); return ray.intersectObjects(meshes, false)[0]?.object as THREE.Mesh | undefined }
    const onDown = (e: PointerEvent) => { down = [e.clientX, e.clientY] }
    const onUp = (e: PointerEvent) => { if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return; const h = hit(e); pickRef.current(h ? h.userData.id : null) }
    r.domElement.addEventListener('pointerdown', onDown); r.domElement.addEventListener('pointerup', onUp)
    // camera framing from the real extents, so nothing is tiny or off screen
    const D = (Math.max(S.half.x, S.half.z, arch ? 4 : 3) * 1.9 + (arch ? 3 : 0)) * Math.max(1, 1.15 / (W() / H())), midY = arch ? (S.tiers.length * gap) / 2 - 1 : 0
    const VIEWS: Record<string, [number, number, number]> = { front: [0, midY + 1, D * 1.1], top: [0, D * 1.5, 0.01], side: [D * 1.1, midY + 1, 0], iso: [D * 0.75, midY + D * 0.6, D * 0.85], reset: [D * 0.75, midY + D * 0.6, D * 0.85] }
    const setView = (v: string) => { const q = VIEWS[v]; if (!q) return; cam.position.set(...q); ctl.target.set(0, midY, 0); if (cam === orthoCam) orthoCam.zoom = 1; ctl.update() }
    setView('iso')
    let raf = 0, frames = 0, t0 = performance.now(), dirty = true; ctl.addEventListener('change', () => (dirty = true))
    const tick = () => { raf = requestAnimationFrame(tick); lift(); applyFocus(); ctl.update(); r.render(scene, cam); frames++; const t = performance.now(); if (t - t0 > 1000) { setFps(Math.round((frames * 1000) / (t - t0))); frames = 0; t0 = t } void dirty }; tick()
    const rs = () => { r.setSize(W(), H()); persp.aspect = W() / H(); persp.updateProjectionMatrix(); const a = W() / H(), v = D * 0.7; orthoCam.left = -v * a; orthoCam.right = v * a; orthoCam.top = v; orthoCam.bottom = -v; orthoCam.updateProjectionMatrix() }; const ro = new ResizeObserver(rs); ro.observe(el); rs()
    api.current = {
      shot: () => { r.render(scene, cam); const a = document.createElement('a'); a.href = r.domElement.toDataURL('image/png'); a.download = doc.name + '-3d.png'; a.click() },
      glb: () => { new GLTFExporter().parse(scene, res => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([res as ArrayBuffer], { type: 'model/gltf-binary' })); a.download = doc.name + '.glb'; a.click() }, e => useStore.getState().say('GLB export failed: ' + (e as unknown as Error).message), { binary: true }) },
      view: setView, layers: v => { lay = v },
      ortho: o => { const p = cam.position.clone(); if (o) { orthoCam.position.copy(p); orthoCam.lookAt(ctl.target); cam = orthoCam; ctl.object = orthoCam as never } else { cam = persp; ctl.object = persp; persp.position.copy(p) } ctl.update() },
      save: () => { const s = useStore.getState(); s.patch(d => { d.bookmarks.push({ name: 'View ' + (d.bookmarks.length + 1), cam: { pos: cam.position.toArray() as [number, number, number], target: ctl.target.toArray() as [number, number, number] } }) }, true); s.say('Camera bookmark saved') },
      goto: i => { const b = useStore.getState().doc.bookmarks[i]; if (b) { cam.position.fromArray(b.cam.pos); ctl.target.fromArray(b.cam.target); ctl.update() } },
      importGlb: f => { f.arrayBuffer().then(buf => new GLTFLoader().parse(buf, '', g => { g.scene.position.set(-S.half.x - 4, 0, 0); scene.add(g.scene); useStore.getState().say('Model imported next to the diagram (view only, not saved in the project)') }, err => useStore.getState().say('Could not read model: ' + (err as unknown as Error).message))) },
      style: s => mats.forEach(m => { m.wireframe = s === 'wire'; m.needsUpdate = true; if (s === 'glass') m.opacity = 0.5 }),
    }
    return () => { cancelAnimationFrame(raf); ro.disconnect(); r.domElement.removeEventListener('pointerdown', onDown); r.domElement.removeEventListener('pointerup', onUp)
      scene.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mt = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mt) ? mt : mt ? [mt] : []).forEach(x => { (x as THREE.SpriteMaterial).map?.dispose(); x.dispose() }) }); ctl.dispose(); r.dispose(); r.domElement.remove(); api.current = null }
  }, [scene3, doc.nodes, doc.edges, doc.name])
  useEffect(() => { api.current?.layers(layers) }, [layers, scene3]); useEffect(() => { api.current?.style(style) }, [style, scene3])
  const node = picked ? doc.nodes.find(n => n.id === picked) : null, byId = new Map(doc.nodes.map(n => [n.id, n.text]))
  const from = node ? doc.edges.filter(e => e.to === node.id).map(e => byId.get(e.from)) : [], to = node ? doc.edges.filter(e => e.from === node.id).map(e => (e.label ? `${e.label}: ` : '') + byId.get(e.to)) : []
  const kinds = [...new Set(doc.nodes.map(n => n.kind))].filter(k => k !== 'text')
  return <div className="studio"><div ref={host} className="gl" />
    <div className="studio-bar">
      {['iso', 'front', 'top', 'side'].map(v => <button key={v} onClick={() => api.current?.view(v)}>{v === 'iso' ? 'Angle' : v[0].toUpperCase() + v.slice(1)}</button>)}
      <button className={ortho ? 'on' : ''} onClick={() => { setOrtho(!ortho); api.current?.ortho(!ortho) }}>Flat view</button>
      {(['solid', 'wire', 'glass'] as const).map(s => <button key={s} className={style === s ? 'on' : ''} onClick={() => setStyle(s)}>{s}</button>)}
      {scene3.mode === 'architecture' && <label className="rng">Layers apart<input type="range" min={0} max={1.8} step={0.05} value={layers} onChange={e => setLayers(+e.target.value)} /></label>}
      <button onClick={() => api.current?.save()}>Save view</button>{doc.bookmarks.map((b, i) => <button key={i} onClick={() => api.current?.goto(i)}>{b.name}</button>)}
      <button onClick={() => api.current?.shot()}>Screenshot</button><button onClick={() => api.current?.glb()}>Export GLB</button>
      <label className="btnlike">Import GLB<input type="file" accept=".glb,.gltf" hidden onChange={e => { const f = e.target.files?.[0]; if (f) api.current?.importGlb(f); e.target.value = '' }} /></label></div>
    <div className="legend"><b>{scene3.mode === 'architecture' ? 'Layered architecture' : 'Flow, step numbers show order'}</b>
      {kinds.map(k => <div key={k}><i style={{ background: '#' + (COL[k] ?? 0x5b6cf0).toString(16).padStart(6, '0') }} />{KIND_WORD[k]}</div>)}
      <small>{scene3.mode === 'architecture' ? 'Height = layer. Users on top, data at the bottom.' : 'Everything sits on one floor. Follow the arrows.'}</small></div>
    <div className="studio-info">{node ? <><b>{node.text}</b> <span className="dim">{KIND_WORD[node.kind]}</span>{from.length > 0 && <div>Comes from: {from.join(', ')}</div>}{to.length > 0 && <div>Leads to: {to.join(', ')}</div>}<small className="dim">Tap empty space to clear</small></> : <>Tap any object to see what it connects to. Drag to turn, pinch or wheel to zoom. <span className="dim">{fps} fps</span></>}</div>
  </div>
}
