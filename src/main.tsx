import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/app.css'
import { App } from './ui/App'
import { applyPrefs } from './theme'
import { handoff } from './cloud/handoff'
applyPrefs()
handoff()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
