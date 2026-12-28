// Google Drive for MeeDraw projects. Tokens come from the MeeBuilds server (on MeeForms): the person allows Drive once for
// all MeeBuilds Applications (drive.file scope only), and this app asks for a fresh one-hour token whenever it needs one.
import { meeFormsUrl, PROJECT_MIME } from './config'
import { idToken } from './account'
import type { Doc } from '../engine/types'
import { validateDoc } from '../engine/storage'

export class DriveError extends Error { constructor(public kind: 'needsLink' | 'signedOut' | 'offline' | 'forbidden' | 'notFound' | 'other', msg: string) { super(msg); this.name = 'DriveError' } }
const API = 'https://www.googleapis.com/drive/v3', UP = 'https://www.googleapis.com/upload/drive/v3'
let cached: { token: string; until: number } | null = null
async function post(path: string, body: Record<string, unknown>) {
  const r = await fetch(`${meeFormsUrl()}/api/meegroup/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'omit' })
  return { ok: r.ok, status: r.status, j: (await r.json().catch(() => ({}))) as { token?: string; expiresIn?: number; needsLink?: boolean; url?: string } }
}
export async function driveToken(force = false): Promise<string> {
  if (!force && cached && cached.until > Date.now() + 60_000) return cached.token
  const t = await idToken(); if (!t) throw new DriveError('signedOut', 'Sign in with Google first.')
  let r; try { r = await post('drive-token', { idToken: t }) } catch { throw new DriveError('offline', "Couldn't reach MeeBuilds. Retrying when you are online.") }
  if (r.ok && r.j.token) { cached = { token: r.j.token, until: Date.now() + Math.min(r.j.expiresIn ?? 3000, 3000) * 1000 }; return r.j.token }
  if (r.status === 409 || r.j.needsLink) throw new DriveError('needsLink', 'Allow Google Drive for MeeBuilds once to save and share projects.')
  if (r.status === 401 || r.status === 403) throw new DriveError('signedOut', 'MeeBuilds did not accept this sign-in. Sign out and in again.')
  throw new DriveError('other', `MeeBuilds could not reach Google Drive (error ${r.status}).`)
}
/** Sends the person to Google's single consent screen; Google returns to this page. Returns false when nothing was needed. */
export async function linkDrive(): Promise<boolean> {
  const t = await idToken(); if (!t) return false
  const ret = location.href.replace(/[#?].*$/, ''), r = await post('drive-link', { idToken: t, ret }).catch(() => null)
  if (!r?.ok || !r.j.url || !/^https:\/\//i.test(r.j.url)) return false
  location.assign(r.j.url); return true
}
async function call(url: string, init: RequestInit = {}, retry = true): Promise<Response> {
  const tok = await driveToken()
  let r: Response; try { r = await fetch(url, { ...init, headers: { ...(init.headers as object), authorization: `Bearer ${tok}` } }) } catch { throw new DriveError('offline', "Couldn't reach Google Drive.") }
  if (r.status === 401 && retry) { cached = null; await driveToken(true); return call(url, init, false) }
  if (r.status === 404) throw new DriveError('notFound', 'That file is not available to this app.')
  if (r.status === 403) throw new DriveError('forbidden', 'Google Drive refused this. You may have view-only access.')
  if (!r.ok) throw new DriveError('other', `Google Drive error ${r.status}.`)
  return r
}
export interface Meta { id: string; name: string; headRevisionId?: string; modifiedTime?: string; canEdit?: boolean; webViewLink?: string; ownedByMe?: boolean; lastModifyingUser?: { displayName?: string; me?: boolean } }
const FIELDS = 'id,name,headRevisionId,modifiedTime,ownedByMe,webViewLink,capabilities(canEdit),lastModifyingUser(displayName,me)'
type Raw = Omit<Meta, 'canEdit'> & { capabilities?: { canEdit?: boolean } }
const meta = (f: Raw): Meta => ({ ...f, canEdit: f.capabilities?.canEdit ?? false })
export const fileName = (d: Doc) => `${d.name.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'Untitled'}.meedraw`
const body = (d: Doc) => JSON.stringify({ ...d, mermaidSource: undefined })

export async function createFile(d: Doc): Promise<Meta> {
  const b = '----md' + Math.random().toString(36).slice(2), md = JSON.stringify({ name: fileName(d), mimeType: PROJECT_MIME, appProperties: { app: 'meedraw' } })
  const r = await call(`${UP}/files?uploadType=multipart&fields=${FIELDS}`, { method: 'POST', headers: { 'content-type': `multipart/related; boundary=${b}` }, body: `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${md}\r\n--${b}\r\nContent-Type: ${PROJECT_MIME}\r\n\r\n${body(d)}\r\n--${b}--` })
  return meta(await r.json())
}
export async function updateFile(id: string, d: Doc): Promise<Meta> {
  const r = await call(`${UP}/files/${id}?uploadType=media&fields=${FIELDS}`, { method: 'PATCH', headers: { 'content-type': PROJECT_MIME }, body: body(d) }); const m = meta(await r.json())
  await call(`${API}/files/${id}?fields=id`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: fileName(d) }) }).catch(() => undefined) // rename is best effort
  return m
}
export async function getMeta(id: string): Promise<Meta> { return meta(await (await call(`${API}/files/${id}?fields=${FIELDS}`)).json()) }
export async function download(id: string): Promise<Doc> {
  const t = await (await call(`${API}/files/${id}?alt=media`)).text(); if (t.length > 20e6) throw new DriveError('other', 'This project file is larger than 20 MB.')
  try { return validateDoc(JSON.parse(t)) } catch (e) { throw new DriveError('other', (e as Error).message) }
}
export async function listMine(): Promise<Meta[]> { const q = encodeURIComponent(`mimeType='${PROJECT_MIME}' and trashed=false`); return ((await (await call(`${API}/files?q=${q}&orderBy=modifiedTime desc&pageSize=50&fields=files(${FIELDS})`)).json()).files as Raw[]).map(meta) }
export interface Perm { id: string; role: string; emailAddress?: string; displayName?: string; type: string }
export async function listPeople(id: string): Promise<Perm[]> { return (await (await call(`${API}/files/${id}/permissions?fields=permissions(id,role,emailAddress,displayName,type)`)).json()).permissions ?? [] }
export async function shareWith(id: string, email: string, role: 'writer' | 'reader') {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new DriveError('other', 'Enter a valid email address.')
  await call(`${API}/files/${id}/permissions?sendNotificationEmail=true`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'user', role, emailAddress: email }) })
}
export async function unshare(id: string, permId: string) { await call(`${API}/files/${id}/permissions/${permId}`, { method: 'DELETE' }) }
export const shareLink = (id: string) => `${location.origin}/?drive=${encodeURIComponent(id)}`

/** Google's own file chooser. Picking a shared file is what grants this app (drive.file) access to it. */
export async function pickFile(fileId?: string): Promise<string | null> {
  const { pickerKey, PROJECT_NUMBER } = await import('./config')
  if (!document.querySelector('script[data-gapi]')) await new Promise<void>((res, rej) => { const s = document.createElement('script'); s.src = 'https://apis.google.com/js/api.js'; s.dataset.gapi = '1'; s.onload = () => res(); s.onerror = () => rej(new DriveError('offline', "Couldn't load Google's file chooser.")); document.head.appendChild(s) })
  const w = window as unknown as { gapi: { load(n: string, o: { callback: () => void }): void }; google: { picker: Record<string, never> } }
  await new Promise<void>(r => w.gapi.load('picker', { callback: r }))
  const P = w.google.picker as unknown as { DocsView: new () => { setMimeTypes(m: string): unknown; setFileIds?(i: string): unknown }; PickerBuilder: new () => { setOAuthToken(t: string): unknown; setAppId(a: string): unknown; setDeveloperKey(k: string): unknown; addView(v: unknown): unknown; setCallback(f: (d: { action: string; docs?: { id: string }[] }) => void): unknown; build(): { setVisible(b: boolean): void } }; Action: { PICKED: string; CANCEL: string } }
  const tok = await driveToken(), view = new P.DocsView(); view.setMimeTypes(PROJECT_MIME + ',application/octet-stream,application/json'); if (fileId) view.setFileIds?.(fileId)
  return new Promise(res => { const b = new P.PickerBuilder() as unknown as { setOAuthToken(t: string): typeof b; setAppId(a: string): typeof b; setDeveloperKey(k: string): typeof b; addView(v: unknown): typeof b; setCallback(f: (d: { action: string; docs?: { id: string }[] }) => void): typeof b; build(): { setVisible(b: boolean): void } }
    b.setOAuthToken(tok).setAppId(PROJECT_NUMBER).setDeveloperKey(pickerKey()).addView(view).setCallback(d => { if (d.action === P.Action.PICKED) res(d.docs?.[0]?.id ?? null); else if (d.action === P.Action.CANCEL) res(null) }).build().setVisible(true) })
}

/** A PNG of the diagram kept in Drive (tagged kind=preview, src=<project file id>) so MeeSlide, MeeDoc and the other MeeBuilds
 *  Applications can insert it and send "Edit" back here. Replaced on every upload. Best effort: the project itself is already saved. */
export async function savePreview(src: string, d: Doc): Promise<void> {
  try {
    const { toSvg, svgToPng } = await import('../engine/exporters'), png = await svgToPng(toSvg(d, { pad: 24 }), 2)
    const q = encodeURIComponent(`appProperties has { key='app' and value='meedraw' } and appProperties has { key='kind' and value='preview' } and appProperties has { key='src' and value='${src.replace(/[^\w-]/g, '')}' } and trashed=false`)
    const old = ((await (await call(`${API}/files?q=${q}&fields=files(id)`)).json()).files?.[0]?.id) as string | undefined
    const md = JSON.stringify({ name: `${d.name || 'Diagram'}.png`, appProperties: { app: 'meedraw', kind: 'preview', src } }), b = '----mp' + Math.random().toString(36).slice(2)
    const form = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${md}\r\n--${b}\r\nContent-Type: image/png\r\n\r\n`, png, `\r\n--${b}--`])
    await call(`${UP}/files${old ? '/' + old : ''}?uploadType=multipart&fields=id`, { method: old ? 'PATCH' : 'POST', headers: { 'content-type': `multipart/related; boundary=${b}` }, body: form })
  } catch { /* retried on the next upload */ }
}
