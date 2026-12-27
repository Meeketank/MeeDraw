import type { Doc } from './types'
// Local-first persistence in IndexedDB. Falls back to memory if IndexedDB is unavailable.
const DB = 'meedraw', mem: Record<string, Map<string, unknown>> = { docs: new Map(), versions: new Map() }
let dbp: Promise<IDBDatabase> | null = null
function open(): Promise<IDBDatabase> {
  return (dbp ||= new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('no idb'))
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => { r.result.createObjectStore('docs', { keyPath: 'id' }); r.result.createObjectStore('versions', { keyPath: 'vid' }) }
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error)
  }))
}
async function tx<T>(store: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise((res, rej) => { const r = f(db.transaction(store, mode).objectStore(store)); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) })
}
const keyOf = (store: string, v: { id?: string; vid?: string }) => (store === 'docs' ? v.id : v.vid)!
async function put(store: string, v: object) { try { await tx(store, 'readwrite', s => s.put(v)) } catch { mem[store].set(keyOf(store, v as never), v) } }
async function all<T>(store: string): Promise<T[]> { try { return await tx<T[]>(store, 'readonly', s => s.getAll()) } catch { return [...mem[store].values()] as T[] } }
export const saveDoc = (d: Doc) => put('docs', d)
export const listDocs = async () => (await all<Doc>('docs')).sort((a, b) => b.updated - a.updated)
export const deleteDoc = async (id: string) => { try { await tx('docs', 'readwrite', s => s.delete(id)) } catch { mem.docs.delete(id) } }
export interface Version { vid: string; docId: string; name: string; at: number; doc: Doc; auto: boolean }
export const saveVersion = (v: Version) => put('versions', v)
export const listVersions = async (docId: string) => (await all<Version>('versions')).filter(v => v.docId === docId).sort((a, b) => b.at - a.at)
/** Validate an imported project; throws a readable error. */
export function validateDoc(x: unknown): Doc {
  const d = x as Partial<Doc>
  if (!d || typeof d !== 'object' || !Array.isArray(d.nodes) || !Array.isArray(d.edges)) throw new Error('This file is not a MeeDraw project')
  for (const n of d.nodes) if (typeof n.id !== 'string' || !Number.isFinite(n.x) || !Number.isFinite(n.y)) throw new Error('A node in this file is damaged')
  return { id: d.id || Math.random().toString(36).slice(2, 10), name: String(d.name || 'Imported'), nodes: d.nodes, edges: d.edges, strokes: Array.isArray(d.strokes) ? d.strokes : [], bookmarks: Array.isArray(d.bookmarks) ? d.bookmarks : [], created: d.created ?? Date.now(), updated: Date.now() }
}
export const sanitizeSvgText = (s: string) => s.replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]!))
