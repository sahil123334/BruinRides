import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'

function TripDetailPage() {
  const { id } = useParams()
  const { state } = useLocation()
  const [trip, setTrip] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()

    fetch(`/api/trips/${id}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Trip not found.')
        return response.json()
      })
      .then(setTrip)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError('Could not load this trip.')
      })

    return () => controller.abort()
  }, [id])

  if (error) {
    return (
      <div className="detail-card">
        <p role="alert">{error}</p>
        <Link to="/trips/new">Post another trip</Link>
      </div>
    )
  }

  if (!trip) return <div className="detail-card"><p>Loading trip...</p></div>

  return (
    <section className="detail-card">
      <h1>{state?.posted ? 'Trip posted' : 'Trip details'}</h1>
      <p>{trip.origin} &rarr; {trip.destination}</p>
      <dl className="trip-facts">
        <div><dt>Driver</dt><dd>{trip.driver_name}</dd></div>
        <div><dt>Departure</dt><dd>{new Date(trip.departure_time).toLocaleString()}</dd></div>
        <div><dt>Open seats</dt><dd>{trip.seats_available}</dd></div>
        <div><dt>Price per seat</dt><dd>${Number(trip.price).toFixed(2)}</dd></div>
        {trip.notes && <div className="wide"><dt>Notes</dt><dd>{trip.notes}</dd></div>}
      </dl>
      <div className="search-actions">
        <Link className="secondary-link" to="/trips">Browse trips</Link>
        <Link className="secondary-link" to="/trips/new">Post another trip</Link>
      </div>
    </section>
  )
}

export default TripDetailPage
