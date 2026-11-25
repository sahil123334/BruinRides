import { useState } from 'react'
// us7 - cancel w/ a confirm step so a driver can't cancel by accident.
// used on the trip page and the dashboard. onCancelled gets the updated trip
function CancelTripButton({ tripId, onCancelled }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function cancelTrip() {
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`/api/trips/${tripId}/cancel`, { method: 'POST' })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) {
    setError(body.error || 'Could not cancel this trip. Please try again.')
        return
      }
      setConfirming(false)
      // lets the us9 notification bell refresh right away
      window.dispatchEvent(new Event('notifications-changed'))
      onCancelled(body)
    } catch {
      setError('Could not reach the server. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  if (!confirming) {
    return (
      <button type="button" className="danger-button" onClick={() => setConfirming(true)}>
        Cancel
      </button>
    )
  }
  return (
    <div className="cancel-confirm" role="group" aria-label="Confirm cancellation">
      <p>Cancel this trip? Riders with a pending or accepted request will be notified.</p>
      <div className="trip-actions">
        <button type="button" className="danger-button" onClick={cancelTrip} disabled={busy}>
          {busy ? 'Cancelling...' : 'Yes, cancel trip'}
        </button>
        <button type="button" className="secondary-button" onClick={() => setConfirming(false)} disabled={busy}>
          Keep trip
        </button>
      </div>
      {error && <p className="submit-error" role="alert">{error}</p>}
    </div>
  )
}
export default CancelTripButton