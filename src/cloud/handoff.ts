// MeeBuilds hub hand-off: the hub opens this app with #mgtoken=<Firebase custom token> so the person lands signed in.
// The token leaves the address at once, is used once, then the page reloads signed in.
import { firebaseConfig } from './config'
export function handoff() {
  const m = /[#&]mgtoken=([\w.-]+)/.exec(location.hash); if (!m) return
  const token = m[1]; history.replaceState(null, '', location.pathname + location.search)
  void (async () => { try {
    const [{ initializeApp, getApps }, A] = await Promise.all([import('firebase/app'), import('firebase/auth')])
    const app = getApps()[0] ?? initializeApp(firebaseConfig()), u = (await A.signInWithCustomToken(A.getAuth(app), token)).user
    localStorage.setItem('meegroup-hint', JSON.stringify({ name: u.displayName || u.email?.split('@')[0] || '', picture: u.photoURL })); location.replace(location.pathname + location.search)
  } catch { /* the person can still sign in by hand */ } })()
}
