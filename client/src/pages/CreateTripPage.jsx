import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { formatLosAngelesInput } from '../utils/losAngelesTime.js'
import TripForm from '../components/TripForm.jsx'
import { emptyTripForm } from '../utils/tripValidation.js'

const departureFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', dateStyle: 'medium', timeStyle: 'short',
})

// us2 posting, now built on the shared TripForm (pulled out for us7's edit page)
function PostTripForm({ rideRequest = null }) {
  const navigate = useNavigate()
  const initialValues = rideRequest ? {
    ...emptyTripForm,
    destination: rideRequest.destination,
    departure_time: formatLosAngelesInput(rideRequest.earliest_departure),
  } : emptyTripForm

  async function postTrip(payload) {
    const response = await fetch('/api/trips', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const body = await response.json()
    if (response.status === 400 && body.errors) return { errors: body.errors }
    if (!response.ok) return { error: body.error || 'Unable to post your trip. Please try again.' }
    navigate(`/trips/${body.id}`, { state: { posted: true } })
  }

  return (
    <TripForm
      title="Post a trip"
      intro={rideRequest
        ? 'Choose your exact departure and enter your trip details. Dates and times are in Los Angeles time.'
        : 'Enter your ride details below.'}
      initialValues={initialValues}
      submitLabel="Post trip"
      busyLabel="Posting..."
      losAngelesTime={Boolean(rideRequest)}
      onSubmit={postTrip}
    >
      {rideRequest && (
        <section aria-labelledby="requested-window-title">
          <h2 id="requested-window-title">Requested departure window</h2>
          <p><time dateTime={rideRequest.earliest_departure}>{departureFormat.format(new Date(rideRequest.earliest_departure))}</time>
            {' – '}<time dateTime={rideRequest.latest_departure}>{departureFormat.format(new Date(rideRequest.latest_departure))}</time> (Los Angeles)</p>
        </section>
      )}
    </TripForm>
  )
}

function RideRequestError({ message, onRetry }) {
  return (
    <div className="trip-page">
      <p role="alert">{message}</p>
      <div className="search-actions">
        {onRetry && <button className="primary-button" type="button" onClick={onRetry}>Try again</button>}
        <Link className="secondary-link" to="/trips?view=requests">Browse ride requests</Link>
      </div>
    </div>
  )
}

function OfferTripForm({ id }) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState({ request: null, error: '', retryable: false })

  useEffect(() => {
    const controller = new AbortController()
    fetch(`/api/ride-requests/${id}`, { signal: controller.signal })
      .then(async (response) => {
        if (response.status === 404) throw new Error('Ride request not found.', { cause: 404 })
        if (response.status === 400) throw new Error('Invalid ride request link.', { cause: 400 })
        if (!response.ok) throw new Error('Could not load ride request.')
        return response.json()
      })
      .then((request) => {
        if (!controller.signal.aborted) setResult({ request, error: '', retryable: false })
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        const retryable = error.cause !== 400 && error.cause !== 404
        setResult({ request: null, retryable, error: retryable
          ? 'Could not load ride request. Please try again.' : error.message })
      })
    return () => controller.abort()
  }, [id, attempt])

  function retry() {
    setResult({ request: null, error: '', retryable: false })
    setAttempt((previous) => previous + 1)
  }

  if (result.error) return <RideRequestError message={result.error} onRetry={result.retryable ? retry : undefined} />
  if (!result.request) return <p role="status">Loading ride request...</p>
  return <PostTripForm rideRequest={result.request} />
}

function CreateTripPage() {
  const [searchParams] = useSearchParams()
  const ids = searchParams.getAll('ride_request')
  if (ids.length === 0) return <PostTripForm />

  const id = Number(ids[0])
  if (ids.length !== 1 || !/^[1-9]\d*$/.test(ids[0]) || !Number.isSafeInteger(id)) {
    return <RideRequestError message="Invalid ride request link." />
  }
  // Reset lookup and form state when navigating between different requests.
  return <OfferTripForm key={id} id={id} />
}

export default CreateTripPage