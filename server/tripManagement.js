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
module.exports = { countAcceptedRiders, capacityError };