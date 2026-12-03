import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

// us11 "Rate your trip" on a completed trip's page. only shows up for people who rode,
// once the trip has departed (the server decides; this just asks it).
function RatePersonForm({ tripId, person, onRated }) {
  const [stars, setStars] = useState('')
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const fieldId = `rate-${person.id}`

  async function handleSubmit(event) {
    event.preventDefault()
    if (!stars) {
      setError('Choose 1 to 5 stars.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const response = await fetch(`/api/trips/${tripId}/ratings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ratee_id: person.id, stars: Number(stars), comment }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) {
        setError(body.error || Object.values(body.errors || {})[0] || 'Could not save your rating. Please try again.')
        return
      }
      onRated(person.id)
    } catch {
      setError('Could not reach the server. Please try again.')
    } finally {
      setSaving(false)
    }
  }
  return (
    <form className="rate-form" onSubmit={handleSubmit} noValidate aria-label={`Rate ${person.name}`}>
      <div className="field-row">
        <div className="field">
          <label htmlFor={`${fieldId}-stars`}>Stars</label>
          <select id={`${fieldId}-stars`} value={stars} onChange={(event) => { setStars(event.target.value); setError('') }}>
            <option value="">Choose...</option>
            {[5, 4, 3, 2, 1].map((value) => (
              <option key={value} value={value}>{value} {value === 1 ? 'star' : 'stars'}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${fieldId}-comment`}>Comment <span className="optional">(optional)</span></label>
          <input id={`${fieldId}-comment`} value={comment} maxLength={500} onChange={(event) => setComment(event.target.value)} />
        </div>
      </div>
      {error && <p className="submit-error" role="alert">{error}</p>}
      <button className="primary-button" type="submit" disabled={saving}>{saving ? 'Saving...' : 'Submit rating'}</button>
    </form>
  )
}
function RateTripSection({ tripId }) {
  const [state, setState] = useState({ tripId: null, data: null })

  useEffect(() => {
    const controller = new AbortController()
    fetch(`/api/trips/${tripId}/ratings/mine`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => setState({ tripId, data }))
      .catch(() => {})
    return () => controller.abort()
  }, [tripId])

  const data = state.tripId === tripId ? state.data : null
  if (!data?.can_rate) return null

  function markRated(personId) {
    setState((current) => ({
      ...current,
      data: {
        ...current.data,
        people: current.data.people.map((person) => (person.id === personId ? { ...person, rated: true } : person)),
      },
    }))
  }
  return (
    <section className="rate-trip" aria-labelledby="rate-trip-title">
      <h2 id="rate-trip-title">Rate your trip</h2>
      <p className="muted">Ratings show on each person&apos;s profile and help other Bruins decide who to ride with.</p>
      <ul className="rate-list">
        {data.people.map((person) => (
          <li key={person.id} aria-label={person.name}>
            <p className="rate-person">
              <Link to={`/users/${person.id}`}>{person.name}</Link>
              <span className="muted"> · {person.role}</span>
            </p>
            {person.rated
              ? <p className="rated-note" role="status">Rated ✓</p>
              : <RatePersonForm tripId={tripId} person={person} onRated={markRated} />}
          </li>
        ))}
      </ul>
    </section>
  )
}
export default RateTripSection