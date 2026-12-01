import { useAuth } from './AuthContext.jsx'
import GoogleSignInButton from './GoogleSignInButton.jsx'

// Header control: Google sign-in button for guests, name + log out when signed in.
export default function AccountMenu() {
  const { user, loading, logout } = useAuth()

  if (loading) return null

  if (!user) return <GoogleSignInButton />

  // Dev-only demo user: there's no session to log out of.
  if (user.demo) return <span className="account-name">{user.name} (demo)</span>

  return (
    <span className="account-menu">
      {user.picture && (
        <img src={user.picture} alt="" className="avatar" referrerPolicy="no-referrer" />
      )}
      <span className="account-name">{user.name}</span>
      <button type="button" className="link-button" onClick={logout}>
        Log out
      </button>
    </span>
  )
}
