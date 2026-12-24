import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles.css'

const root = document.getElementById('root')
// Amplify Gen 3 can't send frame-ancestors for a static site, so refuse to run inside another page's frame.
if (root && window.top === window.self) createRoot(root).render(<App />)

// Offline support is an enhancement: the app works the same if registration fails.
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {})
