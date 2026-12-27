export type Theme = 'system' | 'light' | 'dark'
export const getPrefs = () => { try { return { theme: (localStorage.getItem('md.theme') as Theme) || 'system', accent: localStorage.getItem('md.accent') || '#4f46e5', grid: localStorage.getItem('md.grid') || '' } } catch { return { theme: 'system' as Theme, accent: '#4f46e5', grid: '' } } }
export function applyPrefs(p = getPrefs()) {
  const dark = p.theme === 'dark' || (p.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  const r = document.documentElement; r.dataset.theme = dark ? 'dark' : 'light'; r.style.setProperty('--accent', p.accent)
  if (p.grid) r.style.setProperty('--grid', p.grid); else r.style.removeProperty('--grid')
}
export function setPrefs(p: Partial<ReturnType<typeof getPrefs>>) { const c = { ...getPrefs(), ...p }; try { localStorage.setItem('md.theme', c.theme); localStorage.setItem('md.accent', c.accent); localStorage.setItem('md.grid', c.grid) } catch { /* storage blocked */ } applyPrefs(c) }
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => applyPrefs())
