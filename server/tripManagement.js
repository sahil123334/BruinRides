// us7 - rules for drivers managing their own trips
// no express stuff in here so we can unit test it directly

// how many riders the driver already accepted on this trip
function countAcceptedRiders(seatRequests, tripId) {
  return seatRequests.filter(
    (request) => request.trip_id === tripId && request.status === "accepted",
  ).length;
}

// returns an err msg if new seat count < accepted riders, otherwise null
function capacityError(seatsTotal, acceptedRiders) {
  if (seatsTotal >= acceptedRiders) return null;
  return `You can't lower seats to ${seatsTotal}: ${acceptedRiders} riders are already accepted.`;
}
//can  user edit/cancel the trip rn? null if yes, otherwise { status, error }
// driver check goes first so non-drivers never learn anything about the trip's state
function manageTripError(trip, userId, now = Date.now()) {
  if (trip.driver_id !== userId) {
    return { status: 403, error: "Only the driver can change this trip." };
  }
  if (trip.status === "cancelled") {
    return { status: 409, error: "This trip was cancelled." };
  }
  if (new Date(trip.departure_time).getTime() <= now) {
    return { status: 409, error: "This trip has already departed." };
  }
  return null;
}

module.exports = { countAcceptedRiders, capacityError, manageTripError };