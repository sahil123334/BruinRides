const test = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../app");

const DRIVER = { id: 101, name: "Jordan Lee" };
const RIDER = { id: 201, name: "Riley Rider" };
const OTHER = { id: 202, name: "Other Rider" };

function makeTrip(overrides = {}) {
  return {
    id: 7,
    driver_id: DRIVER.id,
    driver_name: DRIVER.name,
    origin: "UCLA",
    destination: "LAX Terminal 4",
    departure_time: "2099-11-25T14:30:00-08:00",
    seats_total: 4,
    seats_available: 2,
    price: 15,
    notes: "",
    ...overrides,
  };
}

// The user is chosen per request via the X-Test-User header so one server
// can serve the driver and riders in the same test.
async function startServer(t, { trips = [makeTrip()], seatRequests = [], notifications = [] } = {}) {
  const users = { [DRIVER.id]: DRIVER, [RIDER.id]: RIDER, [OTHER.id]: OTHER };
  const app = createApp({
    trips,
    seatRequests,
    notifications,
    currentUser: (req) => users[req.get("X-Test-User")] || null,
  });
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (method, path, user) =>
    fetch(`${base}${path}`, { method, headers: user ? { "X-Test-User": String(user.id) } : {} });
  return { call, seatRequests, notifications };
}

test("a rider can request a seat and gets a pending request", async (t) => {
  const { call, seatRequests } = await startServer(t);
  const response = await call("POST", "/api/trips/7/seat-requests", RIDER);
  assert.equal(response.status, 201);
  const request = await response.json();
  assert.equal(request.status, "pending");
  assert.equal(request.trip_id, 7);
  assert.equal(request.rider_id, RIDER.id);
  assert.equal(response.headers.get("location"), `/api/seat-requests/${request.id}`);
  assert.equal(seatRequests.length, 1);

  const mine = await call("GET", "/api/trips/7/seat-requests/mine", RIDER);
  assert.deepEqual(await mine.json(), request);
});

test("pending requests do not use up seats", async (t) => {
  const trips = [makeTrip()];
  const { call } = await startServer(t, { trips });
  await call("POST", "/api/trips/7/seat-requests", RIDER);
  assert.equal(trips[0].seats_available, 2);
});

test("requesting a seat requires sign in", async (t) => {
  const { call } = await startServer(t);
  const response = await call("POST", "/api/trips/7/seat-requests", null);
  assert.equal(response.status, 401);
});

test("the driver cannot request a seat on their own trip", async (t) => {
  const { call } = await startServer(t);
  const response = await call("POST", "/api/trips/7/seat-requests", DRIVER);
  assert.equal(response.status, 409);
  assert.match((await response.json()).error, /own trip/);
});

test("a rider cannot request twice on the same trip", async (t) => {
  const { call, seatRequests } = await startServer(t);
  await call("POST", "/api/trips/7/seat-requests", RIDER);
  const second = await call("POST", "/api/trips/7/seat-requests", RIDER);
  assert.equal(second.status, 409);
  assert.match((await second.json()).error, /already have a request/);
  assert.equal(seatRequests.length, 1);
});

test("full, cancelled, and departed trips block requests", async (t) => {
  const { call } = await startServer(t, {
    trips: [
      makeTrip({ id: 1, seats_available: 0 }),
      makeTrip({ id: 2, status: "cancelled" }),
      makeTrip({ id: 3, departure_time: "2000-01-01T10:00:00-08:00" }),
    ],
  });
  for (const [id, pattern] of [[1, /full/], [2, /cancelled/], [3, /departed/]]) {
    const response = await call("POST", `/api/trips/${id}/seat-requests`, RIDER);
    assert.equal(response.status, 409);
    assert.match((await response.json()).error, pattern);
  }
});

test("unknown or invalid trips return 404 / 400", async (t) => {
  const { call } = await startServer(t);
  assert.equal((await call("POST", "/api/trips/999/seat-requests", RIDER)).status, 404);
  assert.equal((await call("POST", "/api/trips/abc/seat-requests", RIDER)).status, 400);
});

test("a rider can withdraw a pending request and then request again", async (t) => {
  const { call, seatRequests } = await startServer(t);
  const created = await (await call("POST", "/api/trips/7/seat-requests", RIDER)).json();

  const withdrawn = await call("DELETE", `/api/seat-requests/${created.id}`, RIDER);
  assert.equal(withdrawn.status, 204);
  assert.equal(seatRequests.length, 0);

  const mine = await call("GET", "/api/trips/7/seat-requests/mine", RIDER);
  assert.equal(await mine.json(), null);

  const again = await call("POST", "/api/trips/7/seat-requests", RIDER);
  assert.equal(again.status, 201);
});

test("only the requester can withdraw, and only while pending", async (t) => {
  const seatRequests = [
    { id: 1, trip_id: 7, rider_id: RIDER.id, rider_name: RIDER.name, status: "pending", created_at: "" },
    { id: 2, trip_id: 7, rider_id: OTHER.id, rider_name: OTHER.name, status: "accepted", created_at: "" },
  ];
  const { call } = await startServer(t, { seatRequests });
  assert.equal((await call("DELETE", "/api/seat-requests/1", OTHER)).status, 404);
  assert.equal((await call("DELETE", "/api/seat-requests/2", OTHER)).status, 409);
  assert.equal(seatRequests.length, 2);
});

test("only the driver can list a trip's requests", async (t) => {
  const { call } = await startServer(t);
  await call("POST", "/api/trips/7/seat-requests", RIDER);
  assert.equal((await call("GET", "/api/trips/7/seat-requests", RIDER)).status, 403);
  const list = await (await call("GET", "/api/trips/7/seat-requests", DRIVER)).json();
  assert.equal(list.length, 1);
  assert.equal(list[0].rider_name, RIDER.name);
});
