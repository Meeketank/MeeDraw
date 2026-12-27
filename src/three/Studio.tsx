import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { useStore } from '../store'
import { depths } from '../engine/layout'
import type { DNode, Kind } from '../engine/types'

const COL: Partial<Record<Kind, number>> = { start: 0x10b981, end: 0xef6a5b, decision: 0xf59e0b, database: 0x06b6d4, service: 0x6366f1, queue: 0x8b5cf6, io: 0x14b8a6, actor: 0xec4899, cloud: 0x38bdf8, note: 0xfde68a }
function label(text: string) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d')!
  g.fillStyle = 'rgba(15,16,32,.82)'; g.beginPath(); g.roundRect(4, 4, 504, 120, 24); g.fill(); g.fillStyle = '#fff'; g.font = '600 44px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.fillText(text.length > 22 ? text.slice(0, 21) + '…' : text, 256, 66)
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false })); s.scale.set(1.8, 0.45, 1); s.renderOrder = 10; return s
}
function geoFor(n: DNode) {
  switch (n.kind) {
    case 'database': return new THREE.CylinderGeometry(0.55, 0.55, 0.7, 28)
    case 'decision': return new THREE.OctahedronGeometry(0.7)
    case 'start': case 'end': return new THREE.SphereGeometry(0.5, 24, 16)
    case 'cloud': return new THREE.IcosahedronGeometry(0.6, 1)
    case 'actor': return new THREE.ConeGeometry(0.5, 1, 20)
    default: return new THREE.BoxGeometry(1.2, 0.6, 0.8)
  }
}
export function Studio({ focus }: { focus: string | null }) {
  const host = useRef<HTMLDivElement>(null), api = useRef<{ shot: () => void; glb: () => void; view: (v: string) => void; save: () => void; goto: (i: number) => void; ortho: (b: boolean) => void; importGlb: (f: File) => void } | null>(null)
  const doc = useStore(s => s.doc), [explode, setExplode] = useState(1), [style, setStyle] = useState<'solid' | 'wire' | 'glass'>('solid'), [hover, setHover] = useState<string | null>(null)
  const exRef = useRef(explode); exRef.current = explode
  const [fps, setFps] = useState(0)
  useEffect(() => {
    const el = host.current!, scene = new THREE.Scene(), W = () => el.clientWidth || 800, H = () => el.clientHeight || 600
    const dark = document.documentElement.dataset.theme !== 'light'
    scene.background = new THREE.Color(dark ? 0x12131f : 0xeef0f7)
    const persp = new THREE.PerspectiveCamera(50, W() / H(), 0.1, 500), ortho = new THREE.OrthographicCamera(-8, 8, 6, -6, 0.1, 500); let cam: THREE.Camera = persp
    persp.position.set(7, 7, 9)
    const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.setSize(W(), H()); r.shadowMap.enabled = true; el.appendChild(r.domElement)
    const ctl = new OrbitControls(persp, r.domElement); ctl.enableDamping = true
    scene.add(new THREE.HemisphereLight(0xffffff, 0x404060, 1.1)); const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(6, 12, 8); sun.castShadow = true; scene.add(sun)
    const grid = new THREE.GridHelper(40, 40, dark ? 0x4f46e5 : 0x8b8fe0, dark ? 0x2a2b45 : 0xc9cbe4); scene.add(grid); scene.add(new THREE.AxesHelper(2))
    const dep = depths(doc.nodes, doc.edges), maxD = Math.max(0, ...Object.values(dep))
    const sx = 140, pos = new Map<string, THREE.Vector3>(), meshes: THREE.Mesh[] = [], group = new THREE.Group(); scene.add(group)
    const cx = doc.nodes.length ? doc.nodes.reduce((a, n) => a + n.x + n.w / 2, 0) / doc.nodes.length : 0, cy = doc.nodes.length ? doc.nodes.reduce((a, n) => a + n.y + n.h / 2, 0) / doc.nodes.length : 0
    const mats: THREE.MeshStandardMaterial[] = []
    doc.nodes.forEach(n => {
      const m = new THREE.MeshStandardMaterial({ color: COL[n.kind] ?? 0x4f46e5, roughness: 0.45, metalness: 0.1 }); mats.push(m)
      const mesh = new THREE.Mesh(geoFor(n), m); mesh.castShadow = true; mesh.userData = { id: n.id, depth: dep[n.id], text: n.text }
      mesh.position.set((n.x + n.w / 2 - cx) / sx * 2, 0, (n.y + n.h / 2 - cy) / sx * 2); mesh.userData.baseY = 0; pos.set(n.id, mesh.position); group.add(mesh); meshes.push(mesh)
      const l = label(n.text); l.position.set(0, 0.95, 0); mesh.add(l)
      mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 })))
    })
    const lines: { a: THREE.Mesh; b: THREE.Mesh; line: THREE.Line; cone: THREE.Mesh }[] = []
    doc.edges.forEach(e => { const a = meshes.find(m => m.userData.id === e.from), b = meshes.find(m => m.userData.id === e.to); if (!a || !b) return
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a.position, b.position]), new THREE.LineBasicMaterial({ color: dark ? 0xa5b4fc : 0x4f46e5 })); const cone = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.3, 10), new THREE.MeshBasicMaterial({ color: dark ? 0xa5b4fc : 0x4f46e5 })); scene.add(line, cone); lines.push({ a, b, line, cone }) })
    const applyY = () => { meshes.forEach(m => { m.position.y = m.userData.depth * exRef.current * 1.4 * (maxD ? 1 : 0) - (maxD * exRef.current * 0.7) + 0.6 })
      lines.forEach(({ a, b, line, cone }) => { line.geometry.setFromPoints([a.position, b.position]); const d = b.position.clone().sub(a.position), len = d.length(); if (len < 0.01) return; const end = b.position.clone().sub(d.clone().normalize().multiplyScalar(0.75)); cone.position.copy(end); cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()) }) }
    const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(); let hov: THREE.Mesh | null = null
    const onMove = (e: PointerEvent) => { const b = r.domElement.getBoundingClientRect(); mouse.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); ray.setFromCamera(mouse, cam); const h = ray.intersectObjects(meshes, false)[0]?.object as THREE.Mesh | undefined
      if (hov && hov !== h) (hov.material as THREE.MeshStandardMaterial).emissive.setHex(0); if (h) (h.material as THREE.MeshStandardMaterial).emissive.setHex(0x333366); hov = h ?? null; setHover(h ? h.userData.text : null) }
    const onClick = () => { if (hov) useStore.getState().select([hov.userData.id]) }
    r.domElement.addEventListener('pointermove', onMove); r.domElement.addEventListener('click', onClick)
    let raf = 0, frames = 0, t0 = performance.now(); const tick = () => { raf = requestAnimationFrame(tick); applyY(); ctl.update(); r.render(scene, cam); frames++; const t = performance.now(); if (t - t0 > 1000) { setFps(Math.round((frames * 1000) / (t - t0))); frames = 0; t0 = t } }; tick()
    const rs = () => { r.setSize(W(), H()); persp.aspect = W() / H(); persp.updateProjectionMatrix(); const a = W() / H(); ortho.left = -6 * a; ortho.right = 6 * a; ortho.updateProjectionMatrix() }; const ro = new ResizeObserver(rs); ro.observe(el)
    const rad = Math.max(5, ...meshes.map(m => Math.hypot(m.position.x, m.position.z))) * 1.15 + 3, D = rad * 1.6
    const VIEWS: Record<string, [number, number, number]> = { front: [0, 2, D], top: [0, D, 0.01], side: [D, 2, 0], iso: [D * 0.6, D * 0.6, D * 0.6], reset: [D * 0.5, D * 0.55, D * 0.7] }
    persp.position.set(...(VIEWS.reset)); persp.far = 2000; persp.updateProjectionMatrix()
    const setView = (v: string) => { const q = VIEWS[v]; if (!q) return; cam.position.set(...q); ctl.target.set(0, 0, 0); ctl.update() }
    api.current = {
      shot: () => { r.render(scene, cam); const a = document.createElement('a'); a.href = r.domElement.toDataURL('image/png'); a.download = doc.name + '-3d.png'; a.click() },
      glb: () => { new GLTFExporter().parse(group, res => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([res as ArrayBuffer], { type: 'model/gltf-binary' })); a.download = doc.name + '.glb'; a.click() }, e => useStore.getState().say('GLB export failed: ' + (e as unknown as Error).message), { binary: true }) },
      view: setView, ortho: o => { if (o) { ortho.position.copy(persp.position); ortho.zoom = 1; ortho.lookAt(ctl.target); cam = ortho; ctl.object = ortho as never } else { cam = persp; ctl.object = persp } rs() },
      save: () => { const s = useStore.getState(); s.patch(d => { d.bookmarks.push({ name: 'View ' + (d.bookmarks.length + 1), cam: { pos: persp.position.toArray() as [number, number, number], target: ctl.target.toArray() as [number, number, number] } }) }, true); s.say('Camera bookmark saved') },
      goto: i => { const b = useStore.getState().doc.bookmarks[i]; if (b) { persp.position.fromArray(b.cam.pos); ctl.target.fromArray(b.cam.target); ctl.update() } },
      importGlb: f => { f.arrayBuffer().then(buf => new GLTFLoader().parse(buf, '', g => { g.scene.position.set(-6, 0, -6); scene.add(g.scene); useStore.getState().say('Model imported (view only, not saved in the project)') }, err => useStore.getState().say('Could not read model: ' + (err as unknown as Error).message))) },
    }
    ;(api.current as unknown as { style: (s: string) => void }).style = (s: string) => mats.forEach(m => { m.wireframe = s === 'wire'; m.transparent = s === 'glass'; m.opacity = s === 'glass' ? 0.45 : 1; m.needsUpdate = true })
    return () => { cancelAnimationFrame(raf); ro.disconnect(); r.domElement.removeEventListener('pointermove', onMove); r.domElement.removeEventListener('click', onClick)
      scene.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mt = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mt) ? mt : mt ? [mt] : []).forEach(x => { (x as THREE.SpriteMaterial).map?.dispose(); x.dispose() }) }); ctl.dispose(); r.dispose(); r.domElement.remove(); api.current = null }
  }, [doc.nodes, doc.edges, doc.name])
  useEffect(() => { (api.current as unknown as { style?: (s: string) => void } | null)?.style?.(style) }, [style, doc.nodes])
  void focus
  return <div className="studio"><div ref={host} className="gl" />
    <div className="studio-bar">
      {['iso', 'front', 'top', 'side', 'reset'].map(v => <button key={v} onClick={() => api.current?.view(v)}>{v === 'iso' ? 'Isometric' : v[0].toUpperCase() + v.slice(1)}</button>)}
      <span className="sep" /><button onClick={() => api.current?.ortho(true)}>Ortho</button><button onClick={() => api.current?.ortho(false)}>Perspective</button>
      <span className="sep" />{(['solid', 'wire', 'glass'] as const).map(s => <button key={s} className={style === s ? 'on' : ''} onClick={() => setStyle(s)}>{s}</button>)}
      <label className="rng">Exploded<input type="range" min={0} max={2} step={0.05} value={explode} onChange={e => setExplode(+e.target.value)} /></label>
      <span className="sep" /><button onClick={() => api.current?.save()}>Save view</button>
      {doc.bookmarks.map((b, i) => <button key={i} onClick={() => api.current?.goto(i)}>{b.name}</button>)}
      <span className="sep" /><button onClick={() => api.current?.shot()}>Screenshot</button><button onClick={() => api.current?.glb()}>Export GLB</button>
      <label className="btnlike">Import GLB<input type="file" accept=".glb,.gltf" hidden onChange={e => { const f = e.target.files?.[0]; if (f) api.current?.importGlb(f); e.target.value = '' }} /></label>
    </div>
    <div className="studio-info">{hover ? <b>{hover}</b> : 'Drag to orbit, right drag to pan, wheel to zoom. Height shows depth in the flow.'} <span className="dim">{fps} fps</span></div>
  </div>
}
