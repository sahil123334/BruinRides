import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'

// User Story 9: navbar link with an unread-count badge.
// Polls every 10 seconds and refreshes on navigation or when another
// component fires the "notifications-changed" event.
const POLL_MS = 10_000

function NotificationBell() {
  const [count, setCount] = useState(null)
  const location = useLocation()

  useEffect(() => {
    let cancelled = false

    async function refresh() {
      try {
        const response = await fetch('/api/notifications/unread-count')
        if (cancelled) return
        setCount(response.ok ? (await response.json()).count : null)
      } catch {
        if (!cancelled) setCount(null)
      }
    }

    refresh()
    const timer = setInterval(refresh, POLL_MS)
    window.addEventListener('notifications-changed', refresh)
    return () => {
      cancelled = true
      clearInterval(timer)
      window.removeEventListener('notifications-changed', refresh)
    }
  }, [location.pathname])

  // Signed out: nothing to show.
  if (count === null) return null

  return (
    <Link
      to="/notifications"
      className="notification-link"
      aria-label={count > 0 ? `Notifications, ${count} unread` : 'Notifications'}
    >
      Notifications
      {count > 0 && <span className="unread-badge">{count > 99 ? '99+' : count}</span>}
    </Link>
  )
}

export default NotificationBell
