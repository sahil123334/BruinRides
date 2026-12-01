import { useEffect, useRef } from 'react'
import { useAuth } from './AuthContext.jsx'

const GSI_SRC = 'https://accounts.google.com/gsi/client'
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID

// Google's library should only be initialized once per page, even when several
// buttons are on screen (e.g. header + "sign in to post a trip" prompt).
let gsiPromise
let onCredential = () => {}

function loadGoogleSignIn() {
  if (!gsiPromise) {
    gsiPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = GSI_SRC
      script.async = true
      script.onload = () => {
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: (response) => onCredential(response.credential),
          hd: 'g.ucla.edu', // hint Google to show UCLA accounts (server still enforces it)
        })
        resolve()
      }
      script.onerror = () => {
        gsiPromise = null
        reject(new Error('Could not load Google Sign-In'))
      }
      document.head.appendChild(script)
    })
  }
  return gsiPromise
}

// Renders Google's official "Sign in with Google" button.
export default function GoogleSignInButton({ size = 'medium' }) {
  const { loginWithGoogle, setError } = useAuth()
  const buttonRef = useRef(null)

  useEffect(() => {
    if (!CLIENT_ID) {
      setError('VITE_GOOGLE_CLIENT_ID is not set (see client/.env.example)')
      return
    }
    onCredential = loginWithGoogle
    let cancelled = false
    loadGoogleSignIn()
      .then(() => {
        if (cancelled || !buttonRef.current) return
        window.google.accounts.id.renderButton(buttonRef.current, {
          theme: 'outline',
          size,
          text: 'signin_with',
          shape: 'pill',
        })
      })
      .catch((err) => setError(err.message))
    return () => {
      cancelled = true
    }
  }, [loginWithGoogle, setError, size])

  return <div ref={buttonRef} />
}
