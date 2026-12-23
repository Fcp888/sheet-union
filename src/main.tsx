import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles/tokens.css'
import './styles/layout.css'
import './styles/sidebar.css'
import './styles/preview.css'
import './styles/dialogs.css'
import './styles/responsive.css'

createRoot(document.getElementById('root')!).render(<App />)
