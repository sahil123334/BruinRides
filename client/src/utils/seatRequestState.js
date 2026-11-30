// User Story 5: what the rider's seat-request button should show.
// Returns { label, action, disabled, note } where action is
// "request", "withdraw", or null (nothing to do).
export function seatRequestState({ trip, viewer, myRequest, now = Date.now() }) {
  if (!viewer) {
    return { label: 'Request a Seat', action: null, disabled: true, note: 'Sign in to request a seat.' }
  }
  if (myRequest?.status === 'pending') {
    return { label: 'Withdraw request', action: 'withdraw', disabled: false, note: 'Your request is pending.' }
  }
  if (myRequest?.status === 'accepted') {
    return { label: 'Seat confirmed', action: null, disabled: true, note: 'The driver accepted your request.' }
  }
  if (myRequest?.status === 'declined') {
    return { label: 'Request declined', action: null, disabled: true, note: 'The driver declined your request.' }
  }
  if (trip.status === 'cancelled') {
    return { label: 'Request a Seat', action: null, disabled: true, note: null }
  }
  if (new Date(trip.departure_time).getTime() <= now) {
    return { label: 'Request a Seat', action: null, disabled: true, note: 'This trip has already departed.' }
  }
  if (trip.seats_available <= 0) {
    return { label: 'Request a Seat', action: null, disabled: true, note: null }
  }
  return { label: 'Request a Seat', action: 'request', disabled: false, note: null }
}
