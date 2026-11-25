import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import TripForm from '../components/TripForm.jsx'
import { tripToFormValues } from '../utils/tripValidation.js'

// us7 - driver edits their trip using the same form as posting (us2)
function EditTripPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [state, setState] = useState({ trip: null, error: '' })
  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      fetch(`/api/trips/${id}`, { signal: controller.signal }),
      fetch('/api/me', { signal: controller.signal }),
    ])
      .then(async ([tripResponse, meResponse]) => {
        if (!tripResponse.ok) throw new Error('Trip not found.')
        const trip = await tripResponse.json()
        const me = meResponse.ok ? await meResponse.json() : null
        // the server checks this again on save, this just avoids showing a form that can't work
        if (!me || me.id !== trip.driver_id) throw new Error('Only the driver can edit this trip.')
        if (trip.status === 'cancelled') throw new Error('This trip was cancelled.')
        setState({ trip, error: '' })
      })
      .catch((error) => {
        if (error.name !== 'AbortError') {
          setState({ trip: null, error: error.message === 'Failed to fetch' ? 'Could not load this trip.' : error.message })
        }
      })
    return () => controller.abort()
  }, [id])

  async function saveTrip(payload) {
    const response = await fetch(`/api/trips/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const body = await response.json()
    if (response.status === 400 && body.errors) return { errors: body.errors }
    if (!response.ok) return { error: body.error || 'Unable to save your changes. Please try again.' }
    navigate(`/trips/${id}`, { state: { edited: true } })
  }

  if (state.error) {
    return (
      <div className="trip-page">
        <p role="alert">{state.error}</p>
        <Link className="secondary-link" to={`/trips/${id}`}>Back to trip</Link>
      </div>
    )
  }
  if (!state.trip) return <div className="trip-page"><p role="status">Loading trip...</p></div>
  return (
    <TripForm
      title="Edit trip"
      intro="Update your trip details. Dates and times are in Los Angeles time."
      initialValues={tripToFormValues(state.trip)}
      submitLabel="Save changes"
      busyLabel="Saving..."
      losAngelesTime
      onSubmit={saveTrip}
    >
      <p><Link className="secondary-link" to={`/trips/${id}`}>Back to trip</Link></p>
    </TripForm>
  )
}
export default EditTripPage