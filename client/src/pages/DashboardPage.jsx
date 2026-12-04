import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import CancelTripButton from '../components/CancelTripButton.jsx'
import { canManage, countByStatus, drivingStatus, ridingStatus } from '../utils/myTrips.js'

// us6/us7 - manage driven trips and track seat requests from one page
const departureFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', dateStyle: 'medium', timeStyle: 'short',
})
function DrivingTrip({ trip, onCancelled, onDecision, onRemove, onHide, decidingId, hidingTripId }) {
  const pending = trip.requests.filter((request) => request.status === 'pending')
  const acceptedRequests = trip.requests.filter((request) => request.status === 'accepted')
  const accepted = countByStatus(trip.requests, 'accepted')

  return (
    <li className="trip-summary" aria-label={`${trip.origin} → ${trip.destination}`}>
      <h3><Link to={`/trips/${trip.id}`}>{trip.origin} → {trip.destination}</Link></h3>
      <p>
        {departureFormat.format(new Date(trip.departure_time))} PT · <strong>{drivingStatus(trip)}</strong>
      </p>
      <p>{trip.seats_available} of {trip.seats_total} seats open · {accepted} accepted</p>
      {pending.length > 0 ? (
        <div className="pending-requests">
          <p><strong>{pending.length} pending {pending.length === 1 ? 'request' : 'requests'}:</strong></p>
          <ul className="request-list pending-request-list">
            {pending.map((request) => (
              <li key={request.id}>
                {/* us11: check a rider's profile and ratings before accepting */}
                <Link to={`/users/${request.rider_id}`}>{request.rider_name}</Link>
                {canManage(trip) && (
                  <span className="request-actions">
                    <button
                      className="primary-button"
                      type="button"
                      disabled={decidingId !== null || trip.seats_available <= 0}
                      onClick={() => onDecision(request.id, 'accept')}
                    >
                      {decidingId === request.id ? 'Saving...' : 'Accept'}
                    </button>
                    <button
                      className="danger-button"
                      type="button"
                      disabled={decidingId !== null}
                      onClick={() => onDecision(request.id, 'decline')}
                    >
                      {decidingId === request.id ? 'Saving...' : 'Decline'}
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="muted">No pending requests.</p>
      )}
      {acceptedRequests.length > 0 && (
        <div className="accepted-riders">
          <p><strong>Confirmed riders:</strong></p>
          <ul className="request-list accepted-rider-list">
            {acceptedRequests.map((request) => (
              <li key={request.id}>
                <Link to={`/users/${request.rider_id}`}>{request.rider_name}</Link>
                {canManage(trip) && (
                  <span className="request-actions">
                    <button
                      className="danger-button"
                      type="button"
                      disabled={decidingId !== null}
                      onClick={() => onRemove(trip.id, request)}
                    >
                      {decidingId === request.id ? 'Removing...' : 'Remove rider'}
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="trip-actions">
        <Link className="secondary-button" to={`/trips/${trip.id}/chat`}>Open trip chat</Link>
        <button
          className="secondary-button"
          type="button"
          disabled={hidingTripId !== null}
          onClick={() => onHide(trip.id)}
        >
          {hidingTripId === trip.id ? 'Hiding...' : 'Hide trip'}
        </button>
        {canManage(trip) && (
          <>
            <Link className="primary-button" to={`/trips/${trip.id}/edit`}>Edit</Link>
            <CancelTripButton tripId={trip.id} onCancelled={onCancelled} />
          </>
        )}
      </div>
    </li>
  )
}

function RidingTrip({ request, trip, onHide, hidingTripId }) {
  return (
    <li className="trip-summary" aria-label={`${trip.origin} → ${trip.destination}`}>
      <h3><Link to={`/trips/${trip.id}`}>{trip.origin} → {trip.destination}</Link></h3>
      <p>{departureFormat.format(new Date(trip.departure_time))} PT · Driver: <Link to={`/users/${trip.driver_id}`}>{trip.driver_name}</Link></p>
      <p>Request: <strong>{ridingStatus(request, trip)}</strong></p>
      <div className="trip-actions">
        {request.status === 'accepted' && (
          <Link className="secondary-button" to={`/trips/${trip.id}/chat`}>Open trip chat</Link>
        )}
        <button
          className="secondary-button"
          type="button"
          disabled={hidingTripId !== null}
          onClick={() => onHide(trip.id)}
        >
          {hidingTripId === trip.id ? 'Hiding...' : 'Hide trip'}
        </button>
      </div>
    </li>
  )
}

function DashboardPage() {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState({ data: null, error: '' })
  const [decidingId, setDecidingId] = useState(null)
  const [hidingTripId, setHidingTripId] = useState(null)
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    let active = true
    let initialLoad = true
    let loading = false
    let controller

    async function refresh() {
      if (document.visibilityState === 'hidden' || loading) return
      loading = true
      controller = new AbortController()
      try {
        const response = await fetch('/api/me/trips', { signal: controller.signal })
        if (response.status === 401) throw new Error('Sign in to see your trips.')
        if (!response.ok) throw new Error('Could not load your trips. Please try again.')
        const data = await response.json()
        if (active) setState({ data, error: '' })
      } catch (error) {
        if (active && error.name !== 'AbortError' && initialLoad) {
          setState({ data: null, error: error.message })
        }
      } finally {
        initialLoad = false
        loading = false
      }
    }

    const refreshWhenVisible = () => {
      if (document.visibilityState !== 'hidden') refresh()
    }
    refresh()
    const timer = setInterval(refresh, 2000)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    window.addEventListener('focus', refreshWhenVisible)
    return () => {
      active = false
      controller?.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
      window.removeEventListener('focus', refreshWhenVisible)
    }
  }, [attempt])

  async function handleDecision(requestId, decision) {
    setDecidingId(requestId)
    setActionError('')
    try {
      const response = await fetch(`/api/seat-requests/${requestId}/${decision}`, { method: 'POST' })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) {
        setActionError(body.error || 'Could not update this request. Please try again.')
        return
      }

      setState((current) => ({
        ...current,
        data: {
          ...current.data,
          driving: current.data.driving.map((trip) => trip.id === body.trip.id
            ? {
                ...trip,
                ...body.trip,
                requests: trip.requests.map((request) => request.id === body.request.id
                  ? body.request
                  : request),
              }
            : trip),
        },
      }))
      window.dispatchEvent(new Event('notifications-changed'))
    } catch {
      setActionError('Could not reach the server. Please try again.')
    } finally {
      setDecidingId(null)
    }
  }

  async function handleRemove(tripId, request) {
    const confirmed = window.confirm(
      `Remove ${request.rider_name} from this trip? Their seat will reopen and their trip chat access will end.`,
    )
    if (!confirmed) return

    setDecidingId(request.id)
    setActionError('')
    try {
      const response = await fetch(`/api/trips/${tripId}/seat-requests/${request.id}`, { method: 'DELETE' })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) {
        setActionError(body.error || 'Could not remove this rider. Please try again.')
        return
      }

      setState((current) => ({
        ...current,
        data: {
          ...current.data,
          driving: current.data.driving.map((trip) => trip.id === body.trip.id
            ? {
                ...trip,
                ...body.trip,
                requests: trip.requests.filter((item) => item.id !== body.request.id),
              }
            : trip),
        },
      }))
      window.dispatchEvent(new Event('notifications-changed'))
    } catch {
      setActionError('Could not reach the server. Please try again.')
    } finally {
      setDecidingId(null)
    }
  }

  async function handleHide(tripId) {
    setHidingTripId(tripId)
    setActionError('')
    try {
      const response = await fetch(`/api/me/trips/${tripId}`, { method: 'DELETE' })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) {
        setActionError(body.error || 'Could not hide this trip. Please try again.')
        return
      }

      setState((current) => ({
        ...current,
        data: {
          ...current.data,
          driving: current.data.driving.filter((trip) => trip.id !== tripId),
          riding: current.data.riding.filter((item) => item.trip.id !== tripId),
        },
      }))
    } catch {
      setActionError('Could not reach the server. Please try again.')
    } finally {
      setHidingTripId(null)
    }
  }

  // swap the cancelled trip in place so the page updates w/o refetching
  function handleCancelled(updated) {
    setState((current) => ({
      ...current,
      data: {
        ...current.data,
        driving: current.data.driving.map((trip) =>
          trip.id === updated.id ? { ...trip, ...updated } : trip),
      },
    }))
  }

  if (state.error) {
    return (
      <section className="trip-page my-trips-page">
        <h1>My trips</h1>
        <p role="alert">{state.error}</p>
        <button className="primary-button" type="button" onClick={() => {
          setState({ data: null, error: '' })
          setAttempt((previous) => previous + 1)
        }}>Try again</button>
      </section>
    )
  }

  if (!state.data) return <section className="trip-page my-trips-page"><p role="status">Loading your trips...</p></section>

  const { driving, riding } = state.data
  return (
    <section className="trip-page my-trips-page">
      <h1>My trips</h1>
      <p className="muted my-trips-hint">Hide trips from your list; someone else’s group chat message will bring them back.</p>
      {actionError && <p className="form-error" role="alert">{actionError}</p>}

      <section aria-labelledby="driving-title">
        <h2 id="driving-title">Driving</h2>
        {driving.length === 0 ? (
          <p>You aren't driving any trips yet. <Link to="/trips/new">Post a trip</Link></p>
        ) : (
          <ul className="trip-list" aria-label="Trips you're driving">
            {driving.map((trip) => (
              <DrivingTrip
                key={trip.id}
                trip={trip}
                onCancelled={handleCancelled}
                onDecision={handleDecision}
                onRemove={handleRemove}
                onHide={handleHide}
                decidingId={decidingId}
                hidingTripId={hidingTripId}
              />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="riding-title">
        <h2 id="riding-title">Riding</h2>
        {riding.length === 0 ? (
          <p>You haven't requested any seats yet. <Link to="/trips">Find a ride</Link></p>
        ) : (
          <ul className="trip-list" aria-label="Seats you've requested">
            {riding.map(({ request, trip }) => (
              <RidingTrip
                key={request.id}
                request={request}
                trip={trip}
                onHide={handleHide}
                hidingTripId={hidingTripId}
              />
            ))}
          </ul>
        )}
      </section>
    </section>
  )
}
export default DashboardPage
