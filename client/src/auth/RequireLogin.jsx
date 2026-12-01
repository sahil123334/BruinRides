import { useAuth } from './AuthContext.jsx'
import GoogleSignInButton from './GoogleSignInButton.jsx'

// Wrap any page or action that needs a logged-in user (posting a trip,
// joining a trip, ...). Guests see a sign-in prompt instead; as soon as they
// sign in, the wrapped content appears without a page reload.
export default function RequireLogin({ action = 'continue', children }) {
  const { user, loading } = useAuth()

  if (loading) return <p className="login-prompt">Loading…</p>
  if (user) return children

  return (
    <section className="login-prompt" aria-labelledby="login-prompt-title">
      <h1 id="login-prompt-title">Sign in to {action}</h1>
      <p className="page-intro">
        BruinRides is for UCLA students only. Sign in with your UCLA Google account to {action}.
      </p>
      <GoogleSignInButton size="large" />
    </section>
  )
}
