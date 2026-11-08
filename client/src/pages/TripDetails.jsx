import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getTrip } from '../api/client.js'

function formatDeparture(iso) {
  return new Date(iso).toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function TripDetails() {
  const { id } = useParams()
  // Result is tagged with the id it belongs to, so navigating to another trip shows "Loading" again
  const [result, setResult] = useState({ id: null, trip: null, error: null })

  useEffect(() => {
    let ignore = false

    getTrip(id)
      .then((trip) => !ignore && setResult({ id, trip, error: null }))
      .catch((error) => !ignore && setResult({ id, trip: null, error }))

    return () => {
      ignore = true
    }
  }, [id])

  const { trip, error } = result.id === id ? result : { trip: null, error: null }

  if (error) {
    return (
      <section className="card">
        <h1>{error.status === 404 ? 'Trip not found' : 'Something went wrong'}</h1>
        <p className="muted">{error.message}</p>
        <Link to="/">Back to trips</Link>
      </section>
    )
  }

  if (!trip) {
    return <p className="muted">Loading trip…</p>
  }

  const full = trip.seats_available === 0

  return (
    <section className="card trip-details">
      <p className="eyebrow">Trip #{trip.id}</p>
      <h1>
        {trip.origin} → {trip.destination}
      </h1>

      <dl className="details-grid">
        <div>
          <dt>Departs</dt>
          <dd>{formatDeparture(trip.departure_time)}</dd>
        </div>
        <div>
          <dt>Driver</dt>
          <dd>{trip.driver_name}</dd>
        </div>
        <div>
          <dt>Seats</dt>
          <dd>
            {trip.seats_available} of {trip.seats_total} open
          </dd>
        </div>
        <div>
          <dt>Price</dt>
          <dd>${trip.price} per seat</dd>
        </div>
      </dl>

      {trip.notes && (
        <div className="notes">
          <h2>Notes from the driver</h2>
          <p>{trip.notes}</p>
        </div>
      )}

      {/* Seat requests are a separate user story; the button is disabled until that lands */}
      <button type="button" className="button" disabled>
        {full ? 'Trip is full' : 'Request a seat'}
      </button>
    </section>
  )
}

export default TripDetails
