import { createContext, useCallback, useContext, useEffect, useState } from 'react'

const AuthContext = createContext(null)

// Holds the logged-in user. The session itself lives in an httpOnly cookie
// the server sets, so we never touch the token in JS.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    fetch('/api/auth/me', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : { user: null }))
      .then(async (data) => {
        if (data.user) return data.user
        // No Google session: the server may still have a dev-only demo user
        // (DEMO_AUTH=1), which teammates' e2e tests and the demo switcher rely on.
        const res = await fetch('/api/me', { credentials: 'include' })
        return res.ok ? { ...(await res.json()), demo: true } : null
      })
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  const loginWithGoogle = useCallback(async (credential) => {
    setError(null)
    try {
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Login failed')
      setUser(data.user)
    } catch (err) {
      setError(err.message)
    }
  }, [])

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
    window.google?.accounts.id.disableAutoSelect()
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider value={{ user, loading, error, setError, loginWithGoogle, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
