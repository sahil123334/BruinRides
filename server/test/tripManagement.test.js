const test = require("node:test");
const assert = require("node:assert/strict");
const { countAcceptedRiders, capacityError } = require("../tripManagement");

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