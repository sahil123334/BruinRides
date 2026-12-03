const test = require("node:test");
const assert = require("node:assert/strict");
const {
  tripParticipants,
  ratingBlockReason,
  validateRating,
  validateProfile,
  averageRating,
} = require("../ratingRules");

// us11 - who can rate who, and what a valid rating / profile looks like
const NOW = Date.parse("2026-12-10T12:00:00Z");
const trip = { id: 5, driver_id: 101, departure_time: "2026-12-05T09:00:00Z" };
const requests = [
  { id: 1, trip_id: 5, rider_id: 201, status: "accepted" },
  { id: 2, trip_id: 5, rider_id: 202, status: "accepted" },
  { id: 3, trip_id: 5, rider_id: 203, status: "pending" },
  { id: 4, trip_id: 5, rider_id: 204, status: "declined" },
  { id: 5, trip_id: 9, rider_id: 205, status: "accepted" },
];
const check = (overrides) => ratingBlockReason({
  trip, raterId: 201, rateeId: 101, seatRequests: requests, alreadyRated: false, now: NOW, ...overrides,
});

test("participants are the driver plus accepted riders on that trip", () => {
  assert.deepEqual(tripParticipants(trip, requests), [101, 201, 202]);
});

test("a rider and driver who completed the trip can rate each other", () => {
  assert.equal(check({}), null);
  assert.equal(check({ raterId: 101, rateeId: 201 }), null);
});

test("two accepted riders on the same completed trip can rate each other", () => {
  assert.equal(check({ raterId: 201, rateeId: 202 }), null);
});

test("people who weren't on the trip can't rate or be rated", () => {
  assert.deepEqual(check({ raterId: 203 }), { status: 403, error: "Only people on this trip can leave ratings." });
  assert.deepEqual(check({ raterId: 204 }), { status: 403, error: "Only people on this trip can leave ratings." });
  assert.deepEqual(check({ rateeId: 205 }), { status: 400, error: "That person wasn't on this trip." });
});

test("you can't rate yourself", () => {
  assert.deepEqual(check({ rateeId: 201 }), { status: 400, error: "You can't rate yourself." });
});

test("ratings open only after departure, including right at departure", () => {
  const upcoming = { ...trip, departure_time: "2026-12-11T09:00:00Z" };
  assert.deepEqual(check({ trip: upcoming }), { status: 409, error: "You can rate this trip after it departs." });
  assert.equal(check({ trip: { ...trip, departure_time: "2026-12-10T12:00:00Z" } }), null);
});

test("cancelled trips can't be rated", () => {
  assert.deepEqual(check({ trip: { ...trip, status: "cancelled" } }), { status: 409, error: "This trip was cancelled." });
});

test("you can only rate the same person once per trip", () => {
  assert.deepEqual(check({ alreadyRated: true }), { status: 409, error: "You already rated this person for this trip." });
});

test("outsiders get 403 before anything about the trip's state", () => {
  const cancelledUpcoming = { ...trip, status: "cancelled", departure_time: "2026-12-11T09:00:00Z" };
  assert.equal(check({ trip: cancelledUpcoming, raterId: 999 }).status, 403);
});

test("a rating needs a person and 1-5 whole stars; the comment is optional and trimmed", () => {
  assert.deepEqual(validateRating({ ratee_id: 101, stars: 5, comment: "  smooth ride  " }), {
    errors: {}, rating: { ratee_id: 101, stars: 5, comment: "smooth ride" },
  });
  assert.deepEqual(validateRating({ ratee_id: 101, stars: 1 }).rating, { ratee_id: 101, stars: 1, comment: "" });

  const bad = validateRating({ ratee_id: "x", stars: 6, comment: "y".repeat(501) });
  assert.deepEqual(Object.keys(bad.errors).sort(), ["comment", "ratee_id", "stars"]);
  assert.equal(bad.rating, undefined);
  assert.ok(validateRating({ ratee_id: 101, stars: 0 }).errors.stars);
  assert.ok(validateRating({ ratee_id: 101, stars: 4.5 }).errors.stars);
  assert.ok(validateRating(null).errors.ratee_id);
});

test("a profile takes an optional major and a year from the list", () => {
  assert.deepEqual(validateProfile({ major: "  Computer Science ", year: "2nd year" }), {
    errors: {}, profile: { major: "Computer Science", year: "2nd year" },
  });
  assert.deepEqual(validateProfile({}).profile, { major: "", year: "" });

  const bad = validateProfile({ major: "m".repeat(81), year: "7th year" });
  assert.deepEqual(Object.keys(bad.errors).sort(), ["major", "year"]);
  assert.equal(bad.profile, undefined);
});

test("average rating rounds to one decimal and is null with no ratings", () => {
  assert.equal(averageRating([{ stars: 5 }, { stars: 4 }, { stars: 4 }]), 4.3);
  assert.equal(averageRating([{ stars: 3 }]), 3);
  assert.equal(averageRating([]), null);
});