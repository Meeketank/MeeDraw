// One Firebase project (meeket-in) is shared by every MeeBuilds Application, so a person has one account and one profile everywhere.
// These values identify the project and are public by design; Firebase rules and sign-in protect the data. Override with VITE_*.
type Env = Partial<Record<'VITE_FIREBASE_API_KEY' | 'VITE_FIREBASE_APP_ID' | 'VITE_GOOGLE_API_KEY' | 'VITE_MEEFORMS_URL', string>>
const env = () => import.meta.env as Env
const pick = (v: string | undefined, d: string) => v?.trim() || d
export function firebaseConfig(e: Env = env()) {
  return {
    apiKey: pick(e.VITE_FIREBASE_API_KEY, 'AIzaSyAYeRywXAaFFZSoK5vzqCne5L1n3x6U-E0'), authDomain: 'meeket-in.firebaseapp.com', projectId: 'meeket-in', storageBucket: 'meeket-in.firebasestorage.app', messagingSenderId: '308875272962',
    // MeeDraw has no web app of its own in Firebase yet: set VITE_FIREBASE_APP_ID once one exists. Sign-in works without it being unique.
    appId: pick(e.VITE_FIREBASE_APP_ID, '1:308875272962:web:95f00c42adc7d07384d81b'),
  }
}
export const meeFormsUrl = (e: Env = env()) => pick(e.VITE_MEEFORMS_URL, 'https://meeforms.meeket.in')
/** Google Picker needs a browser API key with the Picker API on; defaults to the Firebase browser key and may need VITE_GOOGLE_API_KEY. */
export const pickerKey = (e: Env = env()) => pick(e.VITE_GOOGLE_API_KEY, firebaseConfig(e).apiKey)
export const PROJECT_NUMBER = '308875272962'
export const PROJECT_MIME = 'application/x-meedraw-project'
export const MEE_APPS = [
  ['MeeBI', 'https://meebi.meeket.in', 'Spreadsheets and analytics'], ['MeeForms', 'https://meeforms.meeket.in', 'Forms, quizzes and surveys'], ['MeeSite', 'https://meesite.meeket.in', 'Website builder'],
  ['MeeCut', 'https://meecut.meeket.in', 'Video editor'], ['MeePDF', 'https://meepdf.meeket.in', 'PDF tools'], ['MeeBG', 'https://meebg.meeket.in', 'Background remover'], ['MeeDwell', 'https://meedwell.meeket.in', 'Home design studio'], ['MeePic', 'https://meepic.meeket.in', 'Photo editor'], ['MeeDoc', 'https://meedoc.meeket.in', 'Documents'], ['MeeSlide', 'https://meeslide.meeket.in', 'Presentations'],
] as const
