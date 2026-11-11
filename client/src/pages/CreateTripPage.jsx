import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { validateTripForm } from '../utils/tripValidation.js'

const initialForm = {
  origin: '',
  destination: '',
  departure_time: '',
  seats_total: '1',
  price: '',
  notes: '',
}

function CreateTripPage() {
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
    const result = validateTripForm(form)
    setErrors(result.errors)
    if (!result.payload) return

    setSubmitting(true)
    setSubmitError('')
    try {
      const response = await fetch('/api/trips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(result.payload),
      })
      const body = await response.json()

      if (!response.ok) {
        if (response.status === 400 && body.errors) {
          setErrors(body.errors)
        } else {
          setSubmitError(body.error || 'Unable to post your trip. Please try again.')
        }
        return
      }

      navigate(`/trips/${body.id}`, { state: { posted: true } })
    } catch {
      setSubmitError('Unable to connect to the server. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="trip-page" aria-labelledby="form-title">
      <h1 id="form-title">Post a trip</h1>
      <p className="page-intro">Enter your ride details below.</p>
      <form onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="origin">Starting point *</label>
          <input id="origin" name="origin" value={form.origin} onChange={handleChange}
            placeholder="e.g. UCLA Centennial Hall" maxLength={121}
            aria-invalid={Boolean(errors.origin)} aria-describedby={errors.origin ? 'origin-error' : undefined} />
          {errors.origin && <small className="field-error" id="origin-error">{errors.origin}</small>}
        </div>
        <div className="field">
          <label htmlFor="destination">Destination *</label>
          <input id="destination" name="destination" value={form.destination} onChange={handleChange}
            placeholder="e.g. LAX Terminal 4" maxLength={121}
            aria-invalid={Boolean(errors.destination)} aria-describedby={errors.destination ? 'destination-error' : undefined} />
          {errors.destination && <small className="field-error" id="destination-error">{errors.destination}</small>}
        </div>
        <div className="field">
          <label htmlFor="departure_time">Departure date and time *</label>
          <input id="departure_time" name="departure_time" type="datetime-local"
            value={form.departure_time} onChange={handleChange}
            aria-invalid={Boolean(errors.departure_time)} aria-describedby={errors.departure_time ? 'departure-error' : undefined} />
          {errors.departure_time && <small className="field-error" id="departure-error">{errors.departure_time}</small>}
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="seats_total">Open seats *</label>
            <input id="seats_total" name="seats_total" type="number" min="1" max="7" step="1"
              value={form.seats_total} onChange={handleChange}
              aria-invalid={Boolean(errors.seats_total)} aria-describedby={errors.seats_total ? 'seats-error' : undefined} />
            {errors.seats_total && <small className="field-error" id="seats-error">{errors.seats_total}</small>}
          </div>
          <div className="field">
            <label htmlFor="price">Price per seat ($) *</label>
            <input id="price" name="price" type="number" min="0" max="100" step="0.01"
              value={form.price} onChange={handleChange} placeholder="e.g. 15"
              aria-invalid={Boolean(errors.price)} aria-describedby={errors.price ? 'price-error' : undefined} />
            {errors.price && <small className="field-error" id="price-error">{errors.price}</small>}
          </div>
        </div>
        <div className="field">
          <label htmlFor="notes">Notes <span className="optional">(optional)</span></label>
          <textarea id="notes" name="notes" rows="4" maxLength={1001}
            value={form.notes} onChange={handleChange}
            placeholder="Luggage space, pickup instructions, or anything riders should know"
            aria-invalid={Boolean(errors.notes)} aria-describedby={errors.notes ? 'notes-error' : undefined} />
          {errors.notes && <small className="field-error" id="notes-error">{errors.notes}</small>}
        </div>
        {submitError && <p className="submit-error" role="alert">{submitError}</p>}
        <button className="primary-button" type="submit" disabled={submitting}>
          {submitting ? 'Posting...' : 'Post trip'}
        </button>
      </form>
    </section>
  )
}

export default CreateTripPage
