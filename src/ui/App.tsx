import { Component, useEffect, type ReactNode } from 'react'
import { useStore } from '../store'
import { Splash } from './Splash'
import { Home } from './Home'
import { Editor } from './Editor'

class Boundary extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null }
  static getDerivedStateFromError(err: Error) { return { err } }
  render() { return this.state.err ? <div style={{ padding: 30 }}><h2>Something went wrong</h2><p className="dim">{this.state.err.message}</p><p>Your work is saved in this browser. <button onClick={() => location.reload()}>Reload</button></p></div> : this.props.children }
}
export function App() {
  const screen = useStore(s => s.screen), go = useStore(s => s.go)
  useEffect(() => { const t = setTimeout(() => { if (useStore.getState().screen === 'splash') go('home') }, 2300); return () => clearTimeout(t) }, [go])
  return <Boundary>{screen === 'editor' ? <Editor /> : <Home />}{screen === 'splash' && <Splash />}<Toast /></Boundary>
}
function Toast() { const t = useStore(s => s.toast); return t ? <div className="toast" role="status">{t}</div> : null }
