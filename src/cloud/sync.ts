// Keeps the open project and its Google Drive file in step, like MeeBI: saves by itself, notices other people's saves,
// merges both sides object by object (see engine/merge.ts) and retries by itself after being offline.
import { create } from 'zustand'
import { useStore } from '../store'
import { useAccount } from './account'
import { createFile, updateFile, getMeta, download, savePreview, DriveError, type Meta } from './drive'
import { mergeDocs, sameContent } from '../engine/merge'
import { saveDoc } from '../engine/storage'
import type { Doc } from '../engine/types'

interface Link { fileId: string; rev?: string; canEdit: boolean; base: Doc | null }
export type SyncState = 'off' | 'idle' | 'syncing' | 'synced' | 'offline' | 'needsLink' | 'error' | 'readonly'
interface Sync { state: SyncState; msg: string; at: number; link: Link | null; people: string; note: string }
const KEY = (id: string) => 'md.drive.' + id
export const useSync = create<Sync>(() => ({ state: 'off', msg: '', at: 0, link: null, people: '', note: '' }))
const set = (p: Partial<Sync>) => useSync.setState(p)
function saveLink(docId: string, l: Link | null) { try { if (l) localStorage.setItem(KEY(docId), JSON.stringify(l)); else localStorage.removeItem(KEY(docId)) } catch { try { if (l) localStorage.setItem(KEY(docId), JSON.stringify({ ...l, base: null })) } catch { /* storage full: next sync merges two-way */ } } }
export const readLink = (docId: string): Link | null => { try { return JSON.parse(localStorage.getItem(KEY(docId)) || 'null') } catch { return null } }

let busy = false, again = false, timer: ReturnType<typeof setTimeout> | undefined, poll: ReturnType<typeof setInterval> | undefined, backoff = 0
const doc = () => useStore.getState().doc
function fail(e: unknown) {
  const k = e instanceof DriveError ? e.kind : 'other'
  if (k === 'offline') { backoff = Math.min(60000, (backoff || 4000) * 2); set({ state: 'offline', msg: "Offline. Your changes are safe here and will sync when you are back." }); clearTimeout(timer); timer = setTimeout(() => void syncNow(), backoff) }
  else if (k === 'needsLink') set({ state: 'needsLink', msg: (e as Error).message })
  else if (k === 'signedOut') set({ state: 'off', msg: (e as Error).message })
  else set({ state: 'error', msg: (e as Error).message || 'Sync failed.' })
}
/** One round: look at Drive, merge what others did, upload what we did. Safe to call any time. */
export async function syncNow(): Promise<void> {
  const link = useSync.getState().link; if (!link || useAccount.getState().status !== 'in') return
  if (busy) { again = true; return } busy = true; set({ state: 'syncing', msg: 'Syncing…' })
  try {
    let local = doc(), base = link.base, rev = link.rev, m: Meta = await getMeta(link.fileId), incoming = 0, conflicts = 0
    const who = m.lastModifyingUser && !m.lastModifyingUser.me ? m.lastModifyingUser.displayName : ''
    if (m.headRevisionId !== rev) { const remote = await download(link.fileId), r = mergeDocs(base, local, remote); incoming = r.incoming; conflicts = r.conflicts; if (!sameContent(r.doc, local)) { useStore.getState().adopt(r.doc); local = doc() } base = remote; rev = m.headRevisionId }
    const needUpload = !base || !sameContent(local, base)
    if (needUpload && m.canEdit) { m = await updateFile(link.fileId, local); void savePreview(link.fileId, local); base = structuredClone(local); rev = m.headRevisionId }
    const next: Link = { fileId: link.fileId, rev, canEdit: !!m.canEdit, base }; saveLink(local.id, next); backoff = 0
    set({ link: next, state: m.canEdit ? 'synced' : 'readonly', at: Date.now(), msg: m.canEdit ? '' : 'View only. Your edits stay on this device.', note: incoming ? `Merged ${incoming} change${incoming > 1 ? 's' : ''} from ${who || 'someone else'}${conflicts ? `. ${conflicts} object${conflicts > 1 ? 's were' : ' was'} edited by both of you, yours were kept` : ''}.` : '' })
  } catch (e) { fail(e) } finally { busy = false; if (again) { again = false; void syncNow() } }
}
export function start(): void {
  const stopStore = useStore.subscribe((s, p) => { if (s.doc !== p.doc && useSync.getState().link && s.doc.id === p.doc.id) { clearTimeout(timer); timer = setTimeout(() => void syncNow(), 2500) } })
  const kick = () => { if (!document.hidden) void syncNow() }
  document.addEventListener('visibilitychange', kick); addEventListener('online', kick); clearInterval(poll); poll = setInterval(kick, 15000)
  void stopStore
}
/** Make the open project follow its saved Drive link (called when a project opens). */
export function attach(d: Doc) { const l = readLink(d.id); set({ link: l, state: l ? 'idle' : 'off', msg: '', note: '' }); if (l) void syncNow() }
export async function saveToDrive() {
  set({ state: 'syncing', msg: 'Saving to Google Drive…' }); const d = doc()
  try { const m = await createFile(d); void savePreview(m.id, d); const l: Link = { fileId: m.id, rev: m.headRevisionId, canEdit: true, base: structuredClone(d) }; saveLink(d.id, l); set({ link: l, state: 'synced', at: Date.now(), msg: '' }) } catch (e) { fail(e) }
}
export function unlink() { const d = doc(); saveLink(d.id, null); set({ link: null, state: 'off', msg: '', note: '' }) }
/** Open a Drive project as a new local copy that stays linked to the Drive file. */
export async function openFromDrive(fileId: string): Promise<boolean> {
  try {
    const [m, remote] = await Promise.all([getMeta(fileId), download(fileId)]), existing = readLinkByFile(fileId), d: Doc = { ...remote, id: existing ?? remote.id }
    await saveDoc(d); saveLink(d.id, { fileId, rev: m.headRevisionId, canEdit: !!m.canEdit, base: structuredClone(remote) }); useStore.getState().open(d); attach(d); return true
  } catch (e) { fail(e); useStore.getState().say((e as Error).message); return false }
}
function readLinkByFile(fileId: string): string | null { try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (k.startsWith('md.drive.') && JSON.parse(localStorage.getItem(k) || '{}').fileId === fileId) return k.slice(9) } } catch { /* ignore */ } return null }
