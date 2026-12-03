import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import { YEARS, majorAndYear, ratingSummary, starText } from '../utils/profile.js'

// us11 a user's profile: major, year, average rating and past reviews.
// /users/me shows the signed-in user's own profile, with a form to edit major and year.
const reviewDate = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', dateStyle: 'medium' })
function EditProfileForm({ profile, onSaved }) {
  const [form, setForm] = useState({ major: profile.major, year: profile.year })
  const [errors, setErrors] = useState({})
  const [status, setStatus] = useState('')
  const [saving, setSaving] = useState(false)

  function handleChange(event) {
    const { name, value } = event.target
    setForm((previous) => ({ ...previous, [name]: value }))
    setErrors((previous) => ({ ...previous, [name]: undefined }))
    setStatus('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setStatus('')
    try {
      const response = await fetch('/api/me/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const body = await response.json().catch(() => ({}))
      if (response.status === 400 && body.errors) setErrors(body.errors)
      else if (!response.ok) setStatus(body.error || 'Could not save your profile. Please try again.')
      else {
        onSaved(body)
        setStatus('Profile saved.')
      }
    } catch {
      setStatus('Could not reach the server. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="profile-form" onSubmit={handleSubmit} noValidate aria-labelledby="edit-profile-title">
      <h2 id="edit-profile-title">Edit profile</h2>
      <div className="field-row">
        <div className="field">
          <label htmlFor="major">Major <span className="optional">(optional)</span></label>
          <input id="major" name="major" value={form.major} onChange={handleChange} maxLength={81}
            placeholder="e.g. Computer Science" aria-invalid={Boolean(errors.major)}
            aria-describedby={errors.major ? 'major-error' : undefined} />
          {errors.major && <small className="field-error" id="major-error">{errors.major}</small>}
        </div>
        <div className="field">
          <label htmlFor="year">Year <span className="optional">(optional)</span></label>
          <select id="year" name="year" value={form.year} onChange={handleChange}
            aria-invalid={Boolean(errors.year)} aria-describedby={errors.year ? 'year-error' : undefined}>
            <option value="">Not set</option>
            {YEARS.map((year) => <option key={year} value={year}>{year}</option>)}
          </select>
          {errors.year && <small className="field-error" id="year-error">{errors.year}</small>}
        </div>
      </div>
      <button className="primary-button" type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save profile'}</button>
      {status && <p className="profile-status" role="status">{status}</p>}
    </form>
  )
}
function Review({ review }) {
  return (
    <li className="review">
      <p className="review-stars" aria-label={`${review.stars} out of 5 stars`}>{starText(review.stars)}</p>
      {review.comment && <p className="review-comment">“{review.comment}”</p>}
      <p className="review-meta">
        <Link to={`/users/${review.rater_id}`}>{review.rater_name}</Link>
        {review.trip && (
          <> · <Link to={`/trips/${review.trip.id}`}>{review.trip.origin} → {review.trip.destination}</Link></>
        )}
        {' · '}{reviewDate.format(new Date(review.created_at))}
      </p>
    </li>
  )
}
function ProfilePage() {
  const { id: idParam } = useParams()
  const { user } = useAuth()
  const id = idParam === 'me' ? user?.id : Number(idParam)
  const [state, setState] = useState({ id: null, profile: null, error: '' })

  useEffect(() => {
    if (!id) return undefined
    const controller = new AbortController()
    fetch(`/api/users/${id}/profile`, { signal: controller.signal })
      .then(async (response) => {
        if (response.status === 404 || response.status === 400) throw new Error('We couldn\'t find that profile.')
        if (!response.ok) throw new Error('Could not load this profile. Please try again.')
        return response.json()
      })
      .then((profile) => setState({ id, profile, error: '' }))
      .catch((error) => {
        if (error.name !== 'AbortError') setState({ id, profile: null, error: error.message })
      })
    return () => controller.abort()
  }, [id])

  const { profile, error } = state.id === id ? state : { profile: null, error: '' }
  const isMe = Boolean(user) && user.id === id

  if (error) {
    return (
      <section className="trip-page">
        <p role="alert">{error}</p>
        <Link className="secondary-link" to="/trips">Find a ride</Link>
      </section>
    )
  }
  if (!profile) return <section className="trip-page"><p role="status">Loading profile...</p></section>
  return (
    <section className="trip-page profile-page" aria-labelledby="profile-name">
      <h1 id="profile-name">{profile.name}{isMe && ' (you)'}</h1>
      <p className="page-intro">{majorAndYear(profile) || (isMe ? 'Add your major and year below.' : 'No major or year added yet.')}</p>
      <p className="rating-summary">{ratingSummary(profile.average_rating, profile.rating_count)}</p>

      {isMe && (
        <EditProfileForm
          profile={profile}
          onSaved={(saved) => setState((current) => ({ ...current, profile: { ...current.profile, ...saved } }))}
        />
      )}

      <section aria-labelledby="reviews-title">
        <h2 id="reviews-title">Reviews</h2>
        {profile.reviews.length === 0 ? (
          <p className="muted">No reviews yet.</p>
        ) : (
          <ul className="review-list" aria-label="Reviews">
            {profile.reviews.map((review) => <Review key={review.id} review={review} />)}
          </ul>
        )}
      </section>
    </section>
  )
}
export default ProfilePage