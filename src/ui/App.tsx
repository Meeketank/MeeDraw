import { Component, useEffect, type ReactNode } from 'react'
import { useStore } from '../store'
import { Splash } from './Splash'
import { Home } from './Home'
import { Editor } from './Editor'
import { useAccount } from '../cloud/account'
import { start as startSync, openFromDrive } from '../cloud/sync'
import { pickFile } from '../cloud/drive'

class Boundary extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null }
  static getDerivedStateFromError(err: Error) { return { err } }
  render() { return this.state.err ? <div style={{ padding: 30 }}><h2>Something went wrong</h2><p className="dim">{this.state.err.message}</p><p>Your work is saved in this browser. <button onClick={() => location.reload()}>Reload</button></p></div> : this.props.children }
}
export function App() {
  const screen = useStore(s => s.screen), go = useStore(s => s.go)
  useEffect(() => { const t = setTimeout(() => { if (useStore.getState().screen === 'splash') go('home') }, 2300); return () => clearTimeout(t) }, [go])
  // the browser's own right-click menu never shows, except inside text fields (cut, copy, paste there)
  useEffect(() => { const h = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest('input,textarea,[contenteditable]')) e.preventDefault() }; addEventListener('contextmenu', h); return () => removeEventListener('contextmenu', h) }, [])
  const status = useAccount(s => s.status)
  useEffect(() => { useAccount.getState().start(); startSync() }, [])
  // a link like /?drive=<file id>: open it once signed in; a file shared with you needs Google's chooser once
  useEffect(() => {
    const id = (new URLSearchParams(location.search).get('drive') ?? new URLSearchParams(location.search).get('open')); if (!id || status === 'idle' || status === 'loading') return
    if (status !== 'in') { useStore.getState().say('Sign in with Google to open the shared project.'); return }
    history.replaceState(null, '', location.pathname); void (async () => { if (await openFromDrive(id)) return; try { const p = await pickFile(id); if (p) await openFromDrive(p) } catch (e) { useStore.getState().say((e as Error).message) } })()
  }, [status])
  return <Boundary>{screen === 'editor' ? <Editor /> : <Home />}{screen === 'splash' && <Splash />}<Toast /></Boundary>
}
function Toast() { const t = useStore(s => s.toast); return t ? <div className="toast" role="status">{t}</div> : null }
