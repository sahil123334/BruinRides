import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'

const messageTimeFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  dateStyle: 'medium',
  timeStyle: 'short',
})

function ChatMessages({ messages, viewerId }) {
  const list = useRef(null)
  const shouldFollow = useRef(true)
  const [showJump, setShowJump] = useState(false)
  const latestId = messages.at(-1)?.id

  useLayoutEffect(() => {
    if (shouldFollow.current) list.current.scrollTop = list.current.scrollHeight
  }, [latestId, messages.length])

  function handleScroll(event) {
    const { scrollTop, scrollHeight, clientHeight } = event.currentTarget
    shouldFollow.current = scrollHeight - scrollTop - clientHeight <= 32
    setShowJump(!shouldFollow.current)
  }

  function jumpToLatest() {
    shouldFollow.current = true
    list.current.scrollTop = list.current.scrollHeight
    list.current.focus({ preventScroll: true })
    setShowJump(false)
  }

  return (
    <>
      <ol ref={list} className="chat-messages" aria-label="Chat messages" aria-live="polite"
        tabIndex={0} onScroll={handleScroll}>
        {messages.map((item) => {
          const ownMessage = viewerId != null && item.sender_id === viewerId
          return (
            <li className={ownMessage ? 'chat-message chat-message-own' : 'chat-message'} key={item.id}>
              <div className="chat-message-heading">
                <strong>{ownMessage ? 'You' : item.sender_name}</strong>
                <time dateTime={item.created_at}>
                  {messageTimeFormat.format(new Date(item.created_at))} PT
                </time>
              </div>
              <p>{item.message}</p>
            </li>
          )
        })}
      </ol>
      {showJump && (
        <button className="secondary-button chat-jump" type="button" onClick={jumpToLatest}>
          Jump to latest
        </button>
      )}
    </>
  )
}

function TripChatPage() {
  const { id } = useParams()
  const { user } = useAuth()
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
    <section className="trip-page chat-card">
      <Link className="trip-detail-back" to={`/trips/${id}`}>
        <span aria-hidden="true">←</span>
        Back to trip details
      </Link>
      <h1>Trip chat</h1>

      {state.error && <p className="form-error" role="alert">{state.error}</p>}

      {state.messages && (
        <>
          {state.messages.length === 0 ? (
            <p className="muted" role="status">No messages yet.</p>
          ) : (
            <ChatMessages key={id} messages={state.messages} viewerId={user?.id} />
          )}

          <form className="chat-form" onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="chat-message">Message</label>
              <textarea
                id="chat-message"
                value={draft}
                maxLength={1000}
                onChange={(event) => setDraft(event.target.value)}
                rows={2}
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
