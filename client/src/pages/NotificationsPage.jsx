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
    if (notification.trip_id) {
      navigate(`/trips/${notification.trip_id}`, { state: { fromNotifications: true } })
    }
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

  const unreadCount = items.filter((item) => !item.read).length

  return (
    <section className="detail-card notifications-page" aria-labelledby="notifications-title">
      <div className="notifications-header">
        <div>
          <h1 id="notifications-title">Notifications</h1>
          {items.length > 0 && <p className="notifications-count muted" role="status">{unreadCount} unread</p>}
        </div>
        {unreadCount > 0 && (
          <button type="button" className="secondary-button" onClick={markAllRead}>
            Mark all as read
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <p>No notifications yet. <Link to="/trips">Browse trips</Link></p>
      ) : (
        <ul className="notification-list" aria-label="Notifications">
          {items.map((item) => (
            <li key={item.id} className={item.read ? 'notification' : 'notification unread'}>
              <button type="button" onClick={() => markRead(item)}>
                <span className="notification-content">
                  <span className="notification-message">{item.message}</span>
                  <span className="notification-time">
                    {!item.read && 'Unread · '}
                    {timeFormat.format(new Date(item.created_at))} PT
                  </span>
                </span>
                {item.trip_id && <span className="secondary-link notification-action">View trip</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default NotificationsPage
