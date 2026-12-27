import { useEffect, useState } from 'react'
import { useAccount, accountName } from '../cloud/account'
import { MEE_APPS } from '../cloud/config'

export function AccountChip() {
  const a = useAccount(), [open, setOpen] = useState(false)
  useEffect(() => { a.start() }, [])  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (a.needsWelcome) setOpen(true) }, [a.needsWelcome])
  const name = accountName(a), signedIn = !!a.user
  return <>
    {signedIn ? <button className="chip" onClick={() => setOpen(true)} aria-label="Account">{a.user!.picture ? <img src={a.user!.picture} alt="" referrerPolicy="no-referrer" /> : <i>{(name[0] ?? '?').toUpperCase()}</i>}<span className="nm">{name}</span></button>
      : <button className="primary" onClick={() => a.status === 'banned' ? setOpen(true) : a.signIn()} disabled={a.status === 'loading'}>Sign in with Google</button>}
    {a.status === 'banned' && !open && <span className="dim" role="alert" style={{ fontSize: 12 }}>{a.error}</span>}
    {a.error && a.status !== 'banned' && !signedIn && <span className="dim" role="alert" style={{ fontSize: 12, maxWidth: 220 }}>{a.error}</span>}
    {open && <div className="modal" onClick={() => setOpen(false)}><div className="box" onClick={e => e.stopPropagation()}><AccountView close={() => setOpen(false)} /></div></div>}</>
}
function AccountView({ close }: { close: () => void }) {
  const a = useAccount(), [f, setF] = useState({ name: accountName(a), phone: a.profile?.phone ?? '', organization: a.profile?.organization ?? '', jobTitle: a.profile?.jobTitle ?? '' }), [busy, setBusy] = useState(false), [msg, setMsg] = useState('')
  const [editing, setEditing] = useState(false)
  // live: an edit made in another MeeBuilds app shows here, unless this form is being typed in
  useEffect(() => { if (!editing) setF({ name: accountName(a), phone: a.profile?.phone ?? '', organization: a.profile?.organization ?? '', jobTitle: a.profile?.jobTitle ?? '' }) }, [a.profile, a.user, editing]) // eslint-disable-line react-hooks/exhaustive-deps
  if (a.status === 'banned') return <><h3>Account</h3><p role="alert">{a.error}</p><button onClick={close}>Close</button></>
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })
  return <div className="acct">
    <div className="who">{a.user?.picture ? <img src={a.user.picture} alt="" referrerPolicy="no-referrer" /> : <i>{(f.name[0] ?? '?').toUpperCase()}</i>}<div><b>{accountName(a)}</b><div className="dim">{a.user?.email}</div></div></div>
    {a.needsWelcome && <p className="dim">Welcome to MeeBuilds. These details are shared by all your MeeBuilds Applications. Only your name is needed.</p>}
    <form onSubmit={async e => { e.preventDefault(); if (!f.name.trim()) return setMsg('Please enter your name.'); setBusy(true); try { await a.saveProfile({ ...f, name: f.name.trim() }); setMsg('Saved. Your other MeeBuilds Applications show these details too.') } catch { setMsg("Couldn't save. Check your connection and try again.") } setBusy(false) }}
      onFocus={() => setEditing(true)} onBlur={() => setEditing(false)}>
      <label>Name<input value={f.name} onChange={set('name')} /></label><label>Phone<input value={f.phone} onChange={set('phone')} inputMode="tel" /></label>
      <label>Organisation<input value={f.organization} onChange={set('organization')} /></label><label>Role<input value={f.jobTitle} onChange={set('jobTitle')} /></label>
      <div className="row" style={{ justifyContent: 'flex-start', marginTop: 8 }}><button className="primary" disabled={busy}>Save details</button><button type="button" onClick={() => { void a.signOut(); close() }}>Sign out</button>{a.needsWelcome && <button type="button" onClick={() => { try { localStorage.setItem('md.welcomed', '1') } catch { /* blocked */ } close() }}>Not now</button>}<button type="button" className="ghost" onClick={close}>Close</button></div></form>
    {msg && <p className="dim" role="status">{msg}</p>}
    <h3>MeeBuilds Applications</h3><div className="apps">{MEE_APPS.map(([n, u, b]) => <a key={n} href={u} rel="noopener"><b>{n}</b><small>{b}</small></a>)}</div>
    <p className="dim" style={{ fontSize: 12 }}>One account for all of them. Your drawings stay on this device or in your own Google Drive.</p></div>
}
