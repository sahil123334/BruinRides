// us7 - status text for the "My trips" dashboard.
// kept out of the page so the rules can be unit tested w/o a browser.

function hasDeparted(trip, now) {
  return new Date(trip.departure_time).getTime() <= now
}

//label for a trip the user is driving
export function drivingStatus(trip, now = Date.now()) {
  if (trip.status === 'cancelled') return 'Cancelled'
  if (hasDeparted(trip, now)) return 'Departed'
  if (trip.seats_available <= 0) return 'Full'
  return 'Upcoming'
}

// only upcoming, non-cancelled trips get edit/cancel buttons (matches the server rule)
export function canManage(trip, now = Date.now()) {
  return trip.status !== 'cancelled' && !hasDeparted(trip, now)
}

//label for a seat the user requested. a cancelled trip wins over the request status
// since the request doesn't matter anymore once the driver cancel
export function ridingStatus(request, trip) {
  if (trip.status === 'cancelled') return 'Trip cancelled'
  if (request.status === 'accepted') return 'Accepted'
  if (request.status === 'declined') return 'Declined'
  return 'Pending'
}

export function countByStatus(requests, status) {
  return requests.filter((request) => request.status === status).length
}