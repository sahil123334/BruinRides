import { useState } from 'react'
import { emptyTripForm, validateTripForm } from '../utils/tripValidation.js'

// shared form for posting (us2) and editing (us7) a trip.
// the page decides what happens on submit, this just handles fields + errors.
// onSubmit(payload) resolves to nothing on success, or { errors } / { error } to show.

function Field({ name, label, error, children }) {
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      {children}
      {error && <small className="field-error" id={`${name}-error`}>{error}</small>}
    </div>
  )
}

function TripForm({
  title,
  intro,
  initialValues = emptyTripForm,
  submitLabel,
  busyLabel,
  losAngelesTime = false,
  onSubmit,
  children,
}) {
  const [form, setForm] = useState(initialValues)
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  // props every input shares: value, change handler and the aria error wiring
  const inputProps = (name) => ({
    id: name,
    name,
    value: form[name],
    onChange: handleChange,
    'aria-invalid': Boolean(errors[name]),
    'aria-describedby': errors[name] ? `${name}-error` : undefined,
  })

  function handleChange(event) {
    const { name, value } = event.target
    setForm((previous) => ({ ...previous, [name]: value }))
    setErrors((previous) => ({ ...previous, [name]: undefined }))
    setSubmitError('')
  }
  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return
    const result = validateTripForm(form, { losAngelesTime })
    setErrors(result.errors)
    if (!result.payload) return
    setSubmitting(true)
    setSubmitError('')
    try {
      const problem = await onSubmit(result.payload)
      if (problem?.errors) setErrors(problem.errors)
      else if (problem?.error) setSubmitError(problem.error)
    } catch {
      setSubmitError('Unable to connect to the server. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }
  return (
    <section className="trip-page trip-form-page" aria-labelledby="form-title">
      <h1 id="form-title">{title}</h1>
      <p className="page-intro">{intro}</p>
      {children}
      <form onSubmit={handleSubmit} noValidate>
        <div className="field-row">
          <Field name="origin" label="Starting point *" error={errors.origin}>
            <input {...inputProps('origin')} placeholder="e.g. UCLA Centennial Hall" maxLength={121} />
          </Field>
          <Field name="destination" label="Destination *" error={errors.destination}>
            <input {...inputProps('destination')} placeholder="e.g. LAX Terminal 4" maxLength={121} />
          </Field>
        </div>
        <div className="field-row trip-form-departure-row">
          <Field name="departure_time" label="Departure date and time (Pacific Time) *" error={errors.departure_time}>
            <input {...inputProps('departure_time')} type="datetime-local" />
          </Field>
          <Field name="seats_total" label="Open seats *" error={errors.seats_total}>
            <input {...inputProps('seats_total')} type="number" min="1" max="7" step="1" />
          </Field>
          <Field name="price" label="Price per seat ($) *" error={errors.price}>
            <input {...inputProps('price')} type="number" min="0" max="100" step="0.01" placeholder="e.g. 15" />
          </Field>
        </div>
        <Field name="notes" label={<>Notes <span className="optional">(optional)</span></>} error={errors.notes}>
          <textarea {...inputProps('notes')} rows="3" maxLength={1001}
            placeholder="Luggage space, pickup instructions, or anything riders should know" />
        </Field>
        {submitError && <p className="submit-error" role="alert">{submitError}</p>}
        <button className="primary-button" type="submit" disabled={submitting}>
          {submitting ? busyLabel : submitLabel}
        </button>
      </form>
    </section>
  )
}

export default TripForm
