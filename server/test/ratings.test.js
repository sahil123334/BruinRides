const test = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../app");
// us11 profile and rating routes. uses the in-memory stores, like the other api tests
const DRIVER = { id: 101, name: "Jordan Lee" };
const RIDER = { id: 201, name: "Alex Kim" };
const RIDER_2 = { id: 202, name: "Sam Park" };
const OUTSIDER = { id: 303, name: "Pat Lin" };
const inDays = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

function makeTrips() {
  const base = { driver_id: 101, driver_name: "Jordan Lee", origin: "UCLA", seats_total: 3, seats_available: 1, price: 15, notes: "" };
  return [
    { ...base, id: 1, destination: "LAX", departure_time: inDays(-2) }, // completed
    { ...base, id: 2, destination: "Union Station", departure_time: inDays(3) }, // upcoming
    { ...base, id: 3, destination: "Irvine", departure_time: inDays(-1), status: "cancelled" },
  ];
}

function makeRequests() {
  const accepted = (id, trip_id, rider) => ({ id, trip_id, rider_id: rider.id, rider_name: rider.name, status: "accepted" });
  return [
    accepted(1, 1, RIDER),
    accepted(2, 1, RIDER_2),
    { id: 3, trip_id: 1, rider_id: 303, rider_name: "Pat Lin", status: "declined" },
    accepted(4, 2, RIDER),
    accepted(5, 3, RIDER),
  ];
}
// one server per test; `as(user)` gives helpers that make requests as that user
async function startServer(t) {
  let viewer = null;
  const app = createApp({ trips: makeTrips(), seatRequests: makeRequests(), currentUser: () => viewer });
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}`;
  const send = (method, path, body) => fetch(`${url}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return {
    as(user) {
      viewer = user;
      return {
        get: (path) => send("GET", path),
        patch: (path, body) => send("PATCH", path, body),
        post: (path, body) => send("POST", path, body),
      };
    },
  };
}

test("a profile shows name, blank major and year, and no rating before anyone rates", async (t) => {
  const server = await startServer(t);
  const response = await server.as(RIDER).get("/api/users/101/profile");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    id: 101, name: "Jordan Lee", major: "", year: "", average_rating: null, rating_count: 0, reviews: [],
  });
});

test("you can edit your own major and year and see them on your profile", async (t) => {
  const server = await startServer(t);
  const me = server.as(RIDER);
  const saved = await me.patch("/api/me/profile", { major: " Neuroscience ", year: "2nd year" });
  assert.equal(saved.status, 200);
  assert.deepEqual(await saved.json(), { major: "Neuroscience", year: "2nd year" });

  const profile = await (await me.get("/api/users/201/profile")).json();
  assert.equal(profile.name, "Alex Kim");
  assert.equal(profile.major, "Neuroscience");
  assert.equal(profile.year, "2nd year");
});

test("profile edits are validated", async (t) => {
  const server = await startServer(t);
  const response = await server.as(RIDER).patch("/api/me/profile", { major: "m".repeat(81), year: "7th year" });
  assert.equal(response.status, 400);
  assert.deepEqual(Object.keys((await response.json()).errors).sort(), ["major", "year"]);
});

test("profiles need sign in, a valid id and a user the app knows about", async (t) => {
  const server = await startServer(t);
  assert.equal((await server.as(null).get("/api/users/101/profile")).status, 401);
  assert.equal((await server.as(null).patch("/api/me/profile", { major: "x" })).status, 401);
  assert.equal((await server.as(RIDER).get("/api/users/abc/profile")).status, 400);
  assert.equal((await server.as(RIDER).get("/api/users/4242/profile")).status, 404);
});

test("after a completed trip, a rider sees everyone else who rode and can rate them", async (t) => {
  const server = await startServer(t);
  const response = await server.as(RIDER).get("/api/trips/1/ratings/mine");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    can_rate: true,
    people: [
      { id: 101, name: "Jordan Lee", role: "driver", rated: false },
      { id: 202, name: "Sam Park", role: "rider", rated: false },
    ],
  });
});

test("a rating shows up on the profile with the average, the comment and the trip", async (t) => {
  const server = await startServer(t);
  const created = await server.as(RIDER).post("/api/trips/1/ratings", { ratee_id: 101, stars: 5, comment: " on time! " });
  assert.equal(created.status, 201);
  const rating = await created.json();
  assert.equal(rating.stars, 5);
  assert.equal(rating.comment, "on time!");
  assert.equal(rating.rater_name, "Alex Kim");

  await server.as(RIDER_2).post("/api/trips/1/ratings", { ratee_id: 101, stars: 4 });

  const profile = await (await server.as(OUTSIDER).get("/api/users/101/profile")).json();
  assert.equal(profile.average_rating, 4.5);
  assert.equal(profile.rating_count, 2);
  assert.deepEqual(profile.reviews.map((review) => [review.rater_name, review.stars, review.comment]), [
    ["Sam Park", 4, ""],
    ["Alex Kim", 5, "on time!"],
  ]);
  assert.deepEqual(profile.reviews[0].trip, {
    id: 1, origin: "UCLA", destination: "LAX", departure_time: profile.reviews[0].trip.departure_time,
  });
});

test("the list of people marks who you already rated", async (t) => {
  const server = await startServer(t);
  const driver = server.as(DRIVER);
  await driver.post("/api/trips/1/ratings", { ratee_id: 201, stars: 5 });
  const { people } = await (await driver.get("/api/trips/1/ratings/mine")).json();
  assert.deepEqual(people.map((person) => [person.id, person.rated]), [[201, true], [202, false]]);
});

test("you can't rate the same person twice for the same trip", async (t) => {
  const server = await startServer(t);
  const rider = server.as(RIDER);
  await rider.post("/api/trips/1/ratings", { ratee_id: 101, stars: 5 });
  const again = await rider.post("/api/trips/1/ratings", { ratee_id: 101, stars: 1 });
  assert.equal(again.status, 409);
  assert.deepEqual(await again.json(), { error: "You already rated this person for this trip." });
});

test("people who weren't on the trip can't rate, and can't be rated", async (t) => {
  const server = await startServer(t);
  const outsider = await server.as(OUTSIDER).post("/api/trips/1/ratings", { ratee_id: 101, stars: 1 });
  assert.equal(outsider.status, 403);

  const notOnTrip = await server.as(RIDER).post("/api/trips/1/ratings", { ratee_id: 303, stars: 1 });
  assert.equal(notOnTrip.status, 400);

  const self = await server.as(RIDER).post("/api/trips/1/ratings", { ratee_id: 201, stars: 5 });
  assert.equal(self.status, 400);

  const { can_rate, people } = await (await server.as(OUTSIDER).get("/api/trips/1/ratings/mine")).json();
  assert.equal(can_rate, false);
  assert.deepEqual(people, []);
});

test("upcoming and cancelled trips can't be rated yet", async (t) => {
  const server = await startServer(t);
  const rider = server.as(RIDER);
  const upcoming = await rider.post("/api/trips/2/ratings", { ratee_id: 101, stars: 5 });
  assert.equal(upcoming.status, 409);
  const cancelled = await rider.post("/api/trips/3/ratings", { ratee_id: 101, stars: 5 });
  assert.equal(cancelled.status, 409);

  assert.deepEqual(await (await rider.get("/api/trips/2/ratings/mine")).json(), {
    can_rate: false, reason: "You can rate this trip after it departs.", people: [],
  });
});

test("rating requests are validated and need sign in and a real trip", async (t) => {
  const server = await startServer(t);
  const bad = await server.as(RIDER).post("/api/trips/1/ratings", { ratee_id: 101, stars: 9 });
  assert.equal(bad.status, 400);
  assert.ok((await bad.json()).errors.stars);

  assert.equal((await server.as(null).post("/api/trips/1/ratings", { ratee_id: 101, stars: 5 })).status, 401);
  assert.equal((await server.as(null).get("/api/trips/1/ratings/mine")).status, 401);
  assert.equal((await server.as(RIDER).post("/api/trips/999/ratings", { ratee_id: 101, stars: 5 })).status, 404);
  assert.equal((await server.as(RIDER).get("/api/trips/abc/ratings/mine")).status, 400);
});