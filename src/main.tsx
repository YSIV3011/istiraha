import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/ibm-plex-sans-arabic/400.css'
import '@fontsource/ibm-plex-sans-arabic/600.css'
import '@fontsource/ibm-plex-sans-arabic/700.css'
import './styles/theme.css'
import './styles/global.css'
import App from './App'
import { registerSW } from 'virtual:pwa-register'
import { listenForPushClicks } from './push/subscribe'

registerSW({ immediate: true })
listenForPushClicks()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
