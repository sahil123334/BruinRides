import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { AuthProvider } from './auth/AuthContext.jsx'
import { installDemoUserHeader } from './utils/demoUser.js'

// Dev-only demo login helper; see components/DemoUserSwitcher.jsx.
if (import.meta.env.DEV) installDemoUserHeader()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>,
)
