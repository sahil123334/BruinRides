// User Story 5: Request a seat.
// Temporary in-memory storage until the PostgreSQL schema is integrated.
// A seat request has: id, trip_id, rider_id, rider_name, status, created_at.
// Status is "pending" here; User Story 6 moves it to "accepted" or "declined".

// Why a user may not request a seat on a trip, or null when they may.
function seatRequestBlockReason(trip, user, seatRequests, now = Date.now()) {
  if (trip.driver_id === user.id) return "You can't request a seat on your own trip.";
  if (trip.status === "cancelled") return "This trip was cancelled.";
  if (new Date(trip.departure_time).getTime() <= now) return "This trip has already departed.";
  if (findRequest(seatRequests, trip.id, user.id)) return "You already have a request on this trip.";
  if (trip.seats_available <= 0) return "This trip is full.";
  return null;
}

function findRequest(seatRequests, tripId, riderId) {
  return seatRequests.find((request) => request.trip_id === tripId && request.rider_id === riderId) || null;
}

function createSeatRequest(seatRequests, trip, user) {
  const nextId = seatRequests.reduce((highest, request) => Math.max(highest, request.id), 0) + 1;
  const request = {
    id: nextId,
    trip_id: trip.id,
    rider_id: user.id,
    rider_name: user.name || "UCLA Student",
    status: "pending",
    created_at: new Date().toISOString(),
  };
  seatRequests.push(request);
  return request;
}

// Removes and returns the request; only pending requests can be withdrawn.
function withdrawSeatRequest(seatRequests, request) {
  const index = seatRequests.indexOf(request);
  if (index !== -1) seatRequests.splice(index, 1);
  return request;
}

module.exports = { seatRequestBlockReason, findRequest, createSeatRequest, withdrawSeatRequest };
