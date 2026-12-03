import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { validateRideRequestForm } from '../utils/rideRequestValidation.js'

const initialForm = { destination: '', earliest_departure: '', latest_departure: '' }

function CreateRideRequestPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState(initialForm)
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  function handleChange(event) {
    const { name, value } = event.target
    setForm((previous) => ({ ...previous, [name]: value }))
    setErrors((previous) => ({ ...previous, [name]: undefined }))
    setSubmitError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return
    const result = validateRideRequestForm(form)
    setErrors(result.errors)
    if (!result.payload) return

    setSubmitting(true)
    setSubmitError('')
    try {
      const response = await fetch('/api/ride-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(result.payload),
      })
      const body = await response.json()
      if (!response.ok) {
        if (response.status === 400 && body.errors) {
          setErrors(body.errors)
        } else {
          setSubmitError(body.error || 'Unable to post your ride request. Please try again.')
        }
        return
      }

      navigate('/trips?view=requests', { state: { postedRequestId: body.id } })
    } catch {
      setSubmitError('Unable to post your ride request. Please check your connection and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="trip-page trip-form-page" aria-labelledby="ride-request-title">
      <h1 id="ride-request-title">Post a ride request</h1>
      <form onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="destination">Destination *</label>
          <input id="destination" name="destination" value={form.destination} onChange={handleChange}
            placeholder="e.g. LAX Terminal 4" maxLength={121}
            aria-invalid={Boolean(errors.destination)} aria-describedby={errors.destination ? 'destination-error' : undefined} />
          {errors.destination && <small className="field-error" id="destination-error">{errors.destination}</small>}
        </div>
        <p className="page-intro" id="departure-time-hint">Enter your departure window in Los Angeles time.</p>
        <div className="field-row">
          {[
            ['earliest_departure', 'Earliest departure'],
            ['latest_departure', 'Latest departure'],
          ].map(([name, label]) => (
            <div className="field" key={name}>
              <label htmlFor={name}>{label} *</label>
              <input id={name} name={name} type="datetime-local" value={form[name]} onChange={handleChange}
                aria-invalid={Boolean(errors[name])}
                aria-describedby={errors[name] ? `departure-time-hint ${name}-error` : 'departure-time-hint'} />
              {errors[name] && <small className="field-error" id={`${name}-error`}>{errors[name]}</small>}
            </div>
          ))}
        </div>
        {submitError && <p className="submit-error" role="alert">{submitError}</p>}
        <button className="primary-button" type="submit" disabled={submitting}>
          {submitting ? 'Posting...' : 'Post ride request'}
        </button>
      </form>
    </section>
  )
}

export default CreateRideRequestPage
