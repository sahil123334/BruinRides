import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { seatRequestState } from '../utils/seatRequestState.js'
import { canManage } from '../utils/myTrips.js'
import CancelTripButton from '../components/CancelTripButton.jsx'
import RateTripSection from '../components/RateTripSection.jsx'

const departureFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  dateStyle: 'full',
  timeStyle: 'short',
})

async function loadViewer(signal) {
  // A failed or signed-out lookup just means the viewer isn't the driver.
  try {
    const response = await fetch('/api/me', { signal })
    return response.ok ? await response.json() : null
  } catch (error) {
    if (error.name === 'AbortError') throw error
    return null
  }
}

async function loadMyRequest(id, signal) {
  // Signed out or a failed lookup just means "no request yet".
  try {
    const response = await fetch(`/api/trips/${id}/seat-requests/mine`, { signal })
    return response.ok ? await response.json() : null
  } catch (error) {
    if (error.name === 'AbortError') throw error
    return null
  }
}

async function loadTrip(id, signal) {
  const response = await fetch(`/api/trips/${id}`, { signal })

  if (response.status === 404 || response.status === 400) {
    const notFound = new Error('Trip not found.')
    notFound.notFound = true
    throw notFound
  }

  if (!response.ok) throw new Error('Could not load this trip.')
  return response.json()
}

function TripDetailPage() {
  const { id } = useParams()
  const { state } = useLocation()
  const [result, setResult] = useState({
    id: null,
    trip: null,
    viewer: null,
    myRequest: null,
    error: null,
  })
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState(null)
  const tripId = result.trip?.id
  const tripDriverId = result.trip?.driver_id
  const viewerId = result.viewer?.id
  const requestStatus = result.myRequest?.status

  useEffect(() => {
    const controller = new AbortController()

    Promise.all([
      loadTrip(id, controller.signal),
      loadViewer(controller.signal),
      loadMyRequest(id, controller.signal),
    ])
      .then(([trip, viewer, myRequest]) => {
        setResult({ id, trip, viewer, myRequest, error: null })
        setActionError(null)
      })
      .catch((requestError) => {
        if (requestError.name === 'AbortError') return

        const error = requestError.notFound
          ? 'Trip not found. It may have been removed or the link is wrong.'
          : 'Could not load this trip. Please try again.'

        setResult({ id, trip: null, viewer: null, myRequest: null, error })
      })

    return () => controller.abort()
  }, [id])

  // Keep an open rider view current while a driver responds from My trips.
  useEffect(() => {
    if (
      result.id !== id ||
      tripId === undefined ||
      viewerId === undefined ||
      viewerId === tripDriverId ||
      requestStatus !== 'pending'
    ) return undefined

    let active = true
    let inFlight = false
    let controller

    async function refreshRequestStatus() {
      if (document.visibilityState === 'hidden' || inFlight) return
      inFlight = true
      controller = new AbortController()
      try {
        const [tripResponse, requestResponse] = await Promise.all([
          fetch(`/api/trips/${id}`, { signal: controller.signal }),
          fetch(`/api/trips/${id}/seat-requests/mine`, { signal: controller.signal }),
        ])
        if (!tripResponse.ok || !requestResponse.ok) return
        const [nextTrip, nextRequest] = await Promise.all([
          tripResponse.json(),
          requestResponse.json(),
        ])
        if (active) {
          setResult((current) => current.id === id
            ? { ...current, trip: nextTrip, myRequest: nextRequest }
            : current)
        }
      } catch (error) {
        if (error.name !== 'AbortError') return
      } finally {
        inFlight = false
      }
    }

    const refreshWhenVisible = () => {
      if (document.visibilityState !== 'hidden') refreshRequestStatus()
    }
    const timer = setInterval(refreshRequestStatus, 2000)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    window.addEventListener('focus', refreshWhenVisible)
    return () => {
      active = false
      controller?.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
      window.removeEventListener('focus', refreshWhenVisible)
    }
  }, [id, result.id, tripId, tripDriverId, viewerId, requestStatus])

  // Ignore results that belong to a previously viewed trip.
  const { trip, viewer, myRequest, error } =
    result.id === id
      ? result
      : { trip: null, viewer: null, myRequest: null, error: null }

  // User Story 5: request a seat, or withdraw a pending request.
  async function handleSeatAction(action) {
    setBusy(true)
    setActionError(null)
    try {
      const response =
        action === 'request'
          ? await fetch(`/api/trips/${id}/seat-requests`, { method: 'POST' })
          : await fetch(`/api/seat-requests/${myRequest.id}`, { method: 'DELETE' })

      if (!response.ok) {
        const body = await response.json().catch(() => ({}))
        setActionError(body.error || 'Something went wrong. Please try again.')
        return
      }
      const nextRequest = action === 'request' ? await response.json() : null
      setResult((current) => ({ ...current, myRequest: nextRequest }))
    } catch {
      setActionError('Could not reach the server. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const resultsSearch = state?.resultsSearch
  const backTo = state?.fromNotifications
    ? '/notifications'
    : { pathname: '/trips', search: resultsSearch }
  const backLabel = state?.fromNotifications
    ? 'Back to notifications'
    : typeof resultsSearch === 'string'
      ? 'Back to results'
      : 'Browse trips'

  if (error) {
    return (
      <div className="detail-card">
        <p role="alert">{error}</p>
        <Link className="secondary-link" to={backTo}>
          {backLabel}
        </Link>
      </div>
    )
  }

  if (!trip) {
    return (
      <div className="detail-card">
        <p role="status">Loading trip...</p>
      </div>
    )
  }

  const isDriver = viewer !== null && viewer.id === trip.driver_id
  const isCancelled = trip.status === 'cancelled'
  const isFull = trip.seats_available <= 0
  const seatsText = trip.seats_total
    ? `${trip.seats_available} of ${trip.seats_total}`
    : String(trip.seats_available)
  const confirmation = state?.posted
    ? 'Trip posted'
    : state?.edited
      ? 'Trip updated'
      : null
  const route = `${trip.origin} → ${trip.destination}`
  const canManageTrip = isDriver && canManage(trip)

  return (
    <section className="detail-card trip-detail-page">
      <div className="trip-detail-summary">
        <Link className="trip-detail-back" to={backTo}>
          <span aria-hidden="true">←</span>
          {backLabel}
        </Link>

        {confirmation ? (
          <>
            <h1>{confirmation}</h1>
            <h2 className="trip-route">{route}</h2>
          </>
        ) : (
          <h1>{route}</h1>
        )}

        {isCancelled && (
          <p className="trip-badge" role="note">
            This trip was cancelled.
          </p>
        )}

        {!isCancelled && isFull && (
          <p className="trip-badge" role="note">
            This trip is full.
          </p>
        )}

        <dl className="trip-facts">
          <div>
            <dt>Departure</dt>
            <dd>{departureFormat.format(new Date(trip.departure_time))} PT</dd>
          </div>
          <div>
            <dt>Available seats</dt>
            <dd>{seatsText}</dd>
          </div>
          <div>
            <dt>Price per seat</dt>
            <dd>${Number(trip.price).toFixed(2)}</dd>
          </div>
          <div>
            <dt>Driver</dt>
            <dd>
              <Link className="secondary-link" to={`/users/${trip.driver_id}`}>
                {isDriver ? `${trip.driver_name} (you)` : trip.driver_name}
              </Link>
            </dd>
          </div>
          {trip.notes && (
            <div className="trip-detail-notes">
              <dt>Notes</dt>
              <dd>{trip.notes}</dd>
            </div>
          )}
        </dl>

        <div className="trip-actions">
          {canManageTrip && (
            <Link className="primary-button" to={`/trips/${trip.id}/edit`}>
              Edit
            </Link>
          )}
          {!isDriver && (
            <SeatRequestButton
              state={seatRequestState({ trip, viewer, myRequest })}
              busy={busy}
              onAction={handleSeatAction}
            />
          )}
          {(isDriver || myRequest?.status === 'accepted') && (
            <Link className="secondary-button" to={`/trips/${trip.id}/chat`}>
              Open trip chat
            </Link>
          )}
          {canManageTrip && (
            <CancelTripButton
              tripId={trip.id}
              onCancelled={(updated) =>
                setResult((current) => ({ ...current, trip: updated }))
              }
            />
          )}
        </div>

        {actionError && (
          <p className="form-error" role="alert">
            {actionError}
          </p>
        )}
      </div>

      {viewer && <RateTripSection tripId={trip.id} />}
    </section>
  )
}

function SeatRequestButton({ state, busy, onAction }) {
  return (
    <>
      <button
        type="button"
        className={state.action === 'withdraw' ? 'danger-button' : 'primary-button'}
        disabled={state.disabled || busy}
        onClick={() => onAction(state.action)}
      >
        {busy ? 'Saving...' : state.label}
      </button>
      {state.note && (
        <p className="seat-request-note" role="status">
          {state.note}
        </p>
      )}
    </>
  )
}

export default TripDetailPage