const test = require("node:test");
const assert = require("node:assert/strict");
const { countAcceptedRiders, capacityError, manageTripError } = require("../tripManagement");

const requests = [
  { id: 1, trip_id: 5, rider_id: 201, status: "accepted" },
  { id: 2, trip_id: 5, rider_id: 202, status: "accepted" },
  { id: 3, trip_id: 5, rider_id: 203, status: "pending" },
  { id: 4, trip_id: 5, rider_id: 204, status: "declined" },
  { id: 5, trip_id: 9, rider_id: 201, status: "accepted" },
];

test("counts only accepted requests on the given trip", () => {
  assert.equal(countAcceptedRiders(requests, 5), 2);
  assert.equal(countAcceptedRiders(requests, 9), 1);
});

test("counts zero accepted riders on a trip with no requests", () => {
  assert.equal(countAcceptedRiders(requests, 42), 0);
  assert.equal(countAcceptedRiders([], 5), 0);
});

test("allows a capacity at or above the number of accepted riders", () => {
  assert.equal(capacityError(2, 2), null);
  assert.equal(capacityError(7, 2), null);
  assert.equal(capacityError(1, 0), null);
});

test("rejects a capacity below the number of accepted riders", () => {
  assert.equal(
    capacityError(1, 2),
    "You can't lower seats to 1: 2 riders are already accepted.",
  );
  assert.equal(
    capacityError(2, 3),
    "You can't lower seats to 2: 3 riders are already accepted.",
  );
});

// us7 - who can edit/cancel a trip and when
const NOW = Date.parse("2026-12-01T12:00:00Z");
const upcomingTrip = {
  id: 5,
  driver_id: 101,
  departure_time: "2026-12-05T09:00:00Z",
};

test("lets the driver manage their own upcoming trip", () => {
  assert.equal(manageTripError(upcomingTrip, 101, NOW), null);
});

test("blocks anyone who isn't the driver with a 403", () => {
  assert.deepEqual(manageTripError(upcomingTrip, 202, NOW), {
    status: 403,
    error: "Only the driver can change this trip.",
  });
});

test("blocks changes to a cancelled trip with a 409", () => {
  const cancelled = { ...upcomingTrip, status: "cancelled" };
  assert.deepEqual(manageTripError(cancelled, 101, NOW), {
    status: 409,
    error: "This trip was cancelled.",
  });
});

test("blocks changes once the trip has departed, including right at departure", () => {
  const departed = { ...upcomingTrip, departure_time: "2026-12-01T11:00:00Z" };
  const leavingNow = { ...upcomingTrip, departure_time: "2026-12-01T12:00:00Z" };
  const expected = { status: 409, error: "This trip has already departed." };
  assert.deepEqual(manageTripError(departed, 101, NOW), expected);
  assert.deepEqual(manageTripError(leavingNow, 101, NOW), expected);
});

test("checks the driver before anything else", () => {
  const cancelledAndDeparted = {
    ...upcomingTrip,
    status: "cancelled",
    departure_time: "2026-11-01T09:00:00Z",
  };
  assert.equal(manageTripError(cancelledAndDeparted, 202, NOW).status, 403);
});