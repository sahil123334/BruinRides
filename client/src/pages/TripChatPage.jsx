import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'

const messageTimeFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  dateStyle: 'medium',
  timeStyle: 'short',
})

function TripChatPage() {
  const { id } = useParams()
  const [state, setState] = useState({ id: null, messages: null, error: '' })
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)

  useEffect(() => {
    let active = true
    let loading = false
    let controller

    async function refreshMessages() {
      if (document.visibilityState === 'hidden' || loading) return
      loading = true
      controller = new AbortController()
      try {
        const response = await fetch(`/api/trips/${id}/chat/messages`, {
          signal: controller.signal,
        })
        const body = await response.json().catch(() => ({}))
        if (!response.ok) {
          if (active) setState({ id, messages: null, error: body.error || 'Could not load this chat.' })
          return
        }
        if (active) setState({ id, messages: body.messages, error: '' })
      } catch (error) {
        if (active && error.name !== 'AbortError') {
          setState({ id, messages: null, error: 'Could not reach the server. Please try again.' })
        }
      } finally {
        loading = false
      }
    }

    const refreshWhenVisible = () => {
      if (document.visibilityState !== 'hidden') refreshMessages()
    }
    refreshMessages()
    const timer = setInterval(refreshMessages, 1000)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    window.addEventListener('focus', refreshWhenVisible)

    return () => {
      active = false
      controller?.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
      window.removeEventListener('focus', refreshWhenVisible)
    }
  }, [id])

  async function handleSubmit(event) {
    event.preventDefault()
    const message = draft.trim()
    if (!message || sending) return

    setSending(true)
    setState((current) => ({ ...current, error: '' }))
    try {
      const response = await fetch(`/api/trips/${id}/chat/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) {
        setState((current) => ({ ...current, error: body.error || 'Could not send this message.' }))
        return
      }

      setDraft('')
      setState((current) => {
        if (current.id !== id || !current.messages) return current
        if (current.messages.some((item) => item.id === body.id)) return current
        return { ...current, messages: [...current.messages, body] }
      })
    } catch {
      setState((current) => ({ ...current, error: 'Could not reach the server. Please try again.' }))
    } finally {
      setSending(false)
    }
  }

  if (state.id !== id || (state.messages === null && !state.error)) {
    return <section className="trip-page"><p role="status">Loading trip chat...</p></section>
  }

  return (
    <section className="trip-page">
      <h1>Trip chat</h1>
      <p><Link className="secondary-link" to={`/trips/${id}`}>Back to trip details</Link></p>

      {state.error && <p className="form-error" role="alert">{state.error}</p>}

      {state.messages && (
        <>
          {state.messages.length === 0 ? (
            <p className="muted" role="status">No messages yet.</p>
          ) : (
            <ol className="chat-messages" aria-label="Chat messages" aria-live="polite">
              {state.messages.map((item) => (
                <li className="chat-message" key={item.id}>
                  <div className="chat-message-heading">
                    <strong>{item.sender_name}</strong>
                    <time dateTime={item.created_at}>
                      {messageTimeFormat.format(new Date(item.created_at))} PT
                    </time>
                  </div>
                  <p>{item.message}</p>
                </li>
              ))}
            </ol>
          )}

          <form className="chat-form" onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="chat-message">Message</label>
              <textarea
                id="chat-message"
                value={draft}
                maxLength={1000}
                onChange={(event) => setDraft(event.target.value)}
                rows={3}
                required
              />
            </div>
            <button className="primary-button" type="submit" disabled={sending || !draft.trim()}>
              {sending ? 'Sending...' : 'Send'}
            </button>
          </form>
        </>
      )}
    </section>
  )
}

export default TripChatPage
