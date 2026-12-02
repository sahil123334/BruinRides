import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

// User Story 9: list of the signed-in user's notifications, newest first.
const timeFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  dateStyle: 'medium',
  timeStyle: 'short',
})

const announceChange = () => window.dispatchEvent(new Event('notifications-changed'))

function NotificationsPage() {
  const [state, setState] = useState({ items: null, error: null, signedOut: false })
  const navigate = useNavigate()

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/notifications', { signal: controller.signal })
      .then(async (response) => {
        if (response.status === 401) return setState({ items: null, error: null, signedOut: true })
        if (!response.ok) throw new Error('load failed')
        setState({ items: await response.json(), error: null, signedOut: false })
      })
      .catch((error) => {
        if (error.name === 'AbortError') return
        setState({ items: null, error: 'Could not load notifications.', signedOut: false })
      })
    return () => controller.abort()
  }, [])

  async function markRead(notification) {
    if (!notification.read) {
      const response = await fetch(`/api/notifications/${notification.id}/read`, { method: 'POST' })
      if (response.ok) {
        setState((current) => ({
          ...current,
          items: current.items.map((item) => (item.id === notification.id ? { ...item, read: true } : item)),
        }))
        announceChange()
      }
    }
    if (notification.trip_id) navigate(`/trips/${notification.trip_id}`)
  }

  async function markAllRead() {
    const response = await fetch('/api/notifications/read-all', { method: 'POST' })
    if (response.ok) {
      setState((current) => ({ ...current, items: current.items.map((item) => ({ ...item, read: true })) }))
      announceChange()
    }
  }

  const { items, error, signedOut } = state

  if (signedOut) return <section className="detail-card"><p>Sign in to see your notifications.</p></section>
  if (error) return <section className="detail-card"><p role="alert">{error}</p></section>
  if (!items) return <section className="detail-card"><p role="status">Loading notifications...</p></section>

  const hasUnread = items.some((item) => !item.read)

  return (
    <section className="detail-card">
      <div className="notifications-header">
        <h1>Notifications</h1>
        {hasUnread && (
          <button type="button" className="secondary-button" onClick={markAllRead}>
            Mark all as read
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <p>No notifications yet. <Link to="/trips">Browse trips</Link></p>
      ) : (
        <ul className="notification-list">
          {items.map((item) => (
            <li key={item.id} className={item.read ? 'notification' : 'notification unread'}>
              <button type="button" onClick={() => markRead(item)}>
                <span className="notification-message">{item.message}</span>
                <span className="notification-time">{timeFormat.format(new Date(item.created_at))} PT</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default NotificationsPage
