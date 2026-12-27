// MeeBuilds account: Google sign-in through the shared Firebase project, plus the shared profile users/{uid}.
// Same behaviour as MeeBI and MeeBG: one sign-in, live profile, ban check, Firebase code loaded only when needed.
import { create } from 'zustand'
import { firebaseConfig } from './config'

export interface ProfileDoc { displayName?: string | null; email?: string | null; phone?: string | null; organization?: string | null; jobTitle?: string | null; updatedBy?: string; banned?: boolean }
export interface User { uid: string; email: string; name: string; picture: string | null }
export const BANNED_MESSAGE = 'Your account has been banned from MeeBuilds due to a violation.'
/** Same test in every MeeBuilds app: banned = true, the name "banned", or an all-zero phone number. */
export function isBannedProfile(p: { banned?: unknown; displayName?: unknown; phone?: unknown } | null | undefined): boolean {
  if (!p) return false
  if (p.banned === true) return true
  if (typeof p.displayName === 'string' && p.displayName.trim().toLowerCase() === 'banned') return true
  if (typeof p.phone === 'string') { const d = p.phone.trim().replace(/^\+\d{1,4}[\s-]+/, '').replace(/\D/g, ''); if (d.length >= 4 && /^0+$/.test(d)) return true }
  return false
}
const ERRORS: Record<string, string> = {
  'auth/popup-blocked': 'Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.',
  'auth/unauthorized-domain': 'This website address is not allowed for MeeBuilds sign-in yet. Add it in Firebase under Authentication, Settings, Authorized domains.',
  'auth/network-request-failed': "Couldn't reach Google. Check your connection and try again.",
  'auth/operation-not-allowed': 'Google sign-in is not turned on in Firebase yet (Authentication, Sign-in method, Google).',
  'auth/internal-error': 'Google sign-in failed. Try again in a moment.',
}
export function signInMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? ''
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return ''
  return ERRORS[code] || (e as Error)?.message || 'Google sign-in failed. Try again.'
}

type FB = { auth: import('firebase/auth').Auth; A: typeof import('firebase/auth'); app: import('firebase/app').FirebaseApp }
let loaded: Promise<FB> | null = null
const load = () => (loaded ??= (async () => {
  const [{ initializeApp, getApps }, A] = await Promise.all([import('firebase/app'), import('firebase/auth')])
  const app = getApps()[0] ?? initializeApp(firebaseConfig()); return { auth: A.getAuth(app), A, app }
})().catch(e => { loaded = null; throw e }))
const store = async () => { const [{ app }, F] = await Promise.all([load(), import('firebase/firestore')]); return { db: F.getFirestore(app), F } }
const toUser = (u: import('firebase/auth').User): User => ({ uid: u.uid, email: u.email ?? '', name: u.displayName ?? '', picture: u.photoURL })
/** A Firebase ID token for whoever is signed in, or null. Used to ask MeeBuilds for a Drive token. */
export async function idToken(): Promise<string | null> { const { auth } = await load(); return auth.currentUser ? auth.currentUser.getIdToken() : null }

interface S {
  status: 'idle' | 'loading' | 'out' | 'in' | 'banned'; user: User | null; profile: ProfileDoc | null; error: string; needsWelcome: boolean
  start: () => void; signIn: () => Promise<void>; signOut: () => Promise<void>; saveProfile: (p: { name: string; phone: string; organization: string; jobTitle: string }) => Promise<void>
}
let stopProfile: (() => void) | null = null, stopAuth: (() => void) | null = null, retry = 0, retryTimer: ReturnType<typeof setTimeout> | undefined
export const useAccount = create<S>((set, get) => {
  const follow = (u: User) => {
    stopProfile?.(); clearTimeout(retryTimer)
    store().then(({ db, F }) => {
      stopProfile = F.onSnapshot(F.doc(db, 'users', u.uid), s => {
        retry = 0; const p = s.exists() ? (s.data() as ProfileDoc) : null
        if (isBannedProfile(p)) { stopProfile?.(); void get().signOut(); set({ status: 'banned', error: BANNED_MESSAGE, user: null, profile: null }); return }
        set({ profile: p, needsWelcome: !p && !localStorage.getItem('md.welcomed') })
      }, () => { // rules or network: never treated as a ban; try again with a growing pause
        stopProfile?.(); retryTimer = setTimeout(() => { if (get().user?.uid === u.uid) follow(u) }, Math.min(30000, 2000 * 2 ** retry++)) })
    }).catch(() => undefined)
  }
  return {
    status: 'idle', user: null, profile: null, error: '', needsWelcome: false,
    start: () => {
      if (get().status !== 'idle') return; set({ status: 'loading' })
      const hint = (() => { try { return JSON.parse(localStorage.getItem('meegroup-hint') || 'null') } catch { return null } })(); if (hint) set({ user: { uid: '', email: '', name: hint.name, picture: hint.picture } })
      load().then(({ auth, A }) => { stopAuth = A.onAuthStateChanged(auth, u => {
        if (!u) { stopProfile?.(); try { localStorage.removeItem('meegroup-hint') } catch { /* storage blocked */ } set(s => ({ status: s.status === 'banned' ? 'banned' : 'out', user: null, profile: null })); return }
        const user = toUser(u); try { localStorage.setItem('meegroup-hint', JSON.stringify({ name: user.name || user.email.split('@')[0], picture: user.picture })) } catch { /* storage blocked */ }
        set({ status: 'in', user, error: '' }); follow(user)
        u.reload().catch((e: { code?: string }) => { if (e?.code === 'auth/user-disabled') set({ status: 'banned', error: BANNED_MESSAGE }); if (['auth/user-not-found', 'auth/user-disabled', 'auth/user-token-expired'].includes(e?.code ?? '')) void A.signOut(auth) })
      }) }).catch(() => set({ status: 'out' }))
      window.addEventListener('online', () => { const u = get().user; if (u?.uid) { retry = 0; follow(u) } })
    },
    signIn: async () => { set({ error: '' }); try { const { auth, A } = await load(); const p = new A.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); await A.signInWithPopup(auth, p) } catch (e) { set({ error: signInMessage(e) }) } },
    signOut: async () => { stopProfile?.(); try { const { auth, A } = await load(); await A.signOut(auth) } catch { /* already out */ } },
    saveProfile: async p => {
      const u = get().user; if (!u?.uid) return; const { db, F } = await store(), { auth, A } = await load()
      await F.setDoc(F.doc(db, 'users', u.uid), { displayName: p.name, email: u.email, phone: p.phone, organization: p.organization, jobTitle: p.jobTitle, updatedBy: 'meedraw', updatedAt: F.serverTimestamp() }, { merge: true })
      if (auth.currentUser && p.name && p.name !== auth.currentUser.displayName) await A.updateProfile(auth.currentUser, { displayName: p.name })
      try { localStorage.setItem('md.welcomed', '1') } catch { /* storage blocked */ } set({ needsWelcome: false })
    },
  }
})
export const accountName = (s: Pick<S, 'user' | 'profile'>) => s.profile?.displayName?.trim() || s.user?.name || s.user?.email.split('@')[0] || ''
void stopAuth
