import { useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'

const departureFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', dateStyle: 'medium', timeStyle: 'short',
})

function TripResults({ query, onRetry }) {
  const [result, setResult] = useState({ trips: null, error: '' })

  useEffect(() => {
    const controller = new AbortController()
    fetch(`/api/trips${query ? `?${query}` : ''}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          if (response.status === 400) {
            const { errors } = await response.json()
            const message = Object.values(errors || {}).join(' ') || 'Check your search filters, then search again.'
            throw new Error(message, { cause: 400 })
          }
          throw new Error('Could not load trips. Please try again.')
        }
        return response.json()
      })
      .then((trips) => {
        if (!controller.signal.aborted) setResult({ trips, error: '' })
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setResult({ trips: null, error: error.cause === 400
            ? error.message : 'Could not load trips. Please try again.' })
        }
      })
    return () => controller.abort()
  }, [query])

  if (result.error) return (
    <div>
      <p role="alert">{result.error}</p>
      <button type="button" className="primary-button" onClick={onRetry}>Try again</button>
    </div>
  )
  if (!result.trips) return <p role="status">Loading trips...</p>
  if (result.trips.length === 0) return <p role="status">No trips found. Try different search filters.</p>

  return (
    <>
      <p role="status">{result.trips.length} {result.trips.length === 1 ? 'trip' : 'trips'} found</p>
      <ul className="trip-list" aria-label="Available trips">
        {result.trips.map((trip) => (
          <li key={trip.id} className="trip-summary">
            <h2><Link to={`/trips/${trip.id}`}>{trip.origin} &rarr; {trip.destination}</Link></h2>
            <p><time dateTime={trip.departure_time}>{departureFormat.format(new Date(trip.departure_time))}</time> (Los Angeles)</p>
            <p>{trip.seats_available} {trip.seats_available === 1 ? 'seat' : 'seats'} available · ${Number(trip.price).toFixed(2)} per seat</p>
            <p>Driver: {trip.driver_name}</p>
          </li>
        ))}
      </ul>
    </>
  )
}

function BrowseTripsPage() {
  const { state } = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const [attempt, setAttempt] = useState(0)
  const query = searchParams.toString()

  function handleSearch(event) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const params = new URLSearchParams()
    for (const field of ['destination', 'date', 'max_price', 'min_seats', 'sort']) {
      const value = values.get(field).trim()
      if (value && !(field === 'sort' && value === 'departure')) params.set(field, value)
    }
    setAttempt((previous) => previous + 1)
    setSearchParams(params)
  }

  return (
    <section aria-labelledby="browse-title">
      <h1 id="browse-title">Find a ride</h1>
      {state?.rideRequestPosted && <p role="status">Ride request posted.</p>}
      <p className="page-intro">Browse upcoming trips with open seats. Dates and times are in Los Angeles time.</p>
      <form key={`form:${query}:${attempt}`} className="search-form" onSubmit={handleSearch}>
        <div className="field-row">
          <div className="field">
            <label htmlFor="destination">Destination</label>
            <input id="destination" name="destination" maxLength={120} placeholder="e.g. LAX"
              defaultValue={searchParams.get('destination') || ''} />
          </div>
          <div className="field">
            <label htmlFor="date">Departure date</label>
            <input id="date" name="date" type="date" defaultValue={searchParams.get('date') || ''} />
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="max_price">Maximum price per seat ($)</label>
            <input id="max_price" name="max_price" type="number" min="0" max="100" step="0.01"
              placeholder="Any price" defaultValue={searchParams.get('max_price') || ''} />
          </div>
          <div className="field">
            <label htmlFor="min_seats">Minimum available seats</label>
            <select id="min_seats" name="min_seats" defaultValue={searchParams.get('min_seats') || ''}>
              <option value="">Any open seats</option>
              {[1, 2, 3, 4, 5, 6, 7].map((seats) => (
                <option key={seats} value={seats}>{seats} {seats === 1 ? 'seat' : 'seats'}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="sort">Sort by</label>
            <select id="sort" name="sort" defaultValue={searchParams.get('sort') || 'departure'}>
              <option value="departure">Earliest departure</option>
              <option value="price_asc">Lowest price</option>
              <option value="price_desc">Highest price</option>
            </select>
          </div>
        </div>
        <div className="search-actions">
          <button className="primary-button" type="submit">Search trips</button>
          <Link className="secondary-link" to="/trips" onClick={() => setAttempt((previous) => previous + 1)}>Clear filters</Link>
        </div>
      </form>
      <TripResults key={`results:${query}:${attempt}`} query={query} onRetry={() => setAttempt((previous) => previous + 1)} />
    </section>
  )
}

export default BrowseTripsPage
