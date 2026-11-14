import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'

const departureFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  dateStyle: 'full',
  timeStyle: 'short',
})

async function loadViewer(signal) {
  // A failed or signed-out lookup just means its not driver but doesnt' block page
  try {
    const response = await fetch('/api/me', { signal })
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
    error: null,
  })

  useEffect(() => {
    const controller = new AbortController()

    Promise.all([
      loadTrip(id, controller.signal),
      loadViewer(controller.signal),
    ])
      .then(([trip, viewer]) => {
        setResult({ id, trip, viewer, error: null })
      })
      .catch((requestError) => {
        if (requestError.name === 'AbortError') return

        const error = requestError.notFound
          ? 'Trip not found. It may have been removed or the link is wrong.'
          : 'Could not load this trip. Please try again.'

        setResult({ id, trip: null, viewer: null, error })
      })

    return () => controller.abort()
  }, [id])

  // Ignore results that belong to a previously viewed trip.
  const { trip, viewer, error } =
    result.id === id
      ? result
      : { trip: null, viewer: null, error: null }

  if (error) {
    return (
      <div className="detail-card">
        <p role="alert">{error}</p>
        <Link className="secondary-link" to="/trips">
          Browse trips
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
  return (
    <section className="detail-card">
      <h1>{state?.posted ? 'Trip posted' : 'Trip details'}</h1>

      <p className="trip-route">
        {trip.origin} &rarr; {trip.destination}
      </p>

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
          <dt>Driver</dt>
          <dd>
            {isDriver ? `${trip.driver_name} (you)` : trip.driver_name}
          </dd>
        </div>

        <div>
          <dt>Departure</dt>
          <dd>
            {departureFormat.format(new Date(trip.departure_time))}
          </dd>
        </div>

        <div>
          <dt>Available seats</dt>
          <dd>{seatsText}</dd>
        </div>

        <div>
          <dt>Price per seat</dt>
          <dd>${Number(trip.price).toFixed(2)}</dd>
        </div>

        <div className="wide">
          <dt>Notes</dt>
          <dd>
            {trip.notes ? trip.notes : 'No notes from the driver.'}
          </dd>
        </div>
      </dl>

      {/*
        The code being pushed now for User Story 4 only decides which buttons appear. 
        Their behavior will come later:
        Edit and Cancel belong to User Story 7 (My trips dashboard), and
        Request a Seat belongs to User Story 5 on click will handle those stories
      */}
      <div className="trip-actions">
        {isDriver ? (
          <>
            <button
              type="button"
              className="primary-button"
              disabled={isCancelled}
            >
              Edit
            </button>

            <button
              type="button"
              className="danger-button"
              disabled={isCancelled}
            >
              Cancel
            </button>
          </>
        ) : (
          <button
            type="button"
            className="primary-button"
            disabled={isCancelled || isFull}
          >
            Request a Seat
          </button>
        )}
      </div>

      <div className="search-actions">
        <Link className="secondary-link" to="/trips">
          Browse trips
        </Link>

        <Link className="secondary-link" to="/trips/new">
          Post a trip
        </Link>
      </div>
    </section>
  )
}

export default TripDetailPage
