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

function makeRequest(overrides = {}) {
  return {
    id: 1,
    trip_id: 7,
    rider_id: RIDER.id,
    rider_name: RIDER.name,
    status: "pending",
    created_at: "2099-01-01T00:00:00.000Z",
    ...overrides,
  };
}

async function startServer(t, { trips = [makeTrip()], seatRequests = [makeRequest()], notifications = [] } = {}) {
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
  const call = (method, path, user) => fetch(`${base}${path}`, {
    method,
    headers: user ? { "X-Test-User": String(user.id) } : {},
  });
  return { call, trips, seatRequests, notifications };
}

test("the driver accepts a pending request, reserves a seat, and notifies the rider", async (t) => {
  const trips = [makeTrip()];
  const seatRequests = [makeRequest()];
  const notifications = [];
  const { call } = await startServer(t, { trips, seatRequests, notifications });

  const response = await call("POST", "/api/seat-requests/1/accept", DRIVER);

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.request.status, "accepted");
  assert.equal(body.trip.seats_available, 1);
  assert.equal(seatRequests[0].status, "accepted");
  assert.equal(trips[0].seats_available, 1);
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0].user_id, RIDER.id);
  assert.equal(notifications[0].type, "seat_request_accepted");

  const dashboard = await call("GET", "/api/me/trips", RIDER);
  assert.equal((await dashboard.json()).riding[0].request.status, "accepted");
  const detail = await call("GET", "/api/trips/7/seat-requests/mine", RIDER);
  assert.equal((await detail.json()).status, "accepted");
});

test("the driver declines a pending request without reserving a seat and notifies the rider", async (t) => {
  const trips = [makeTrip()];
  const seatRequests = [makeRequest()];
  const notifications = [];
  const { call } = await startServer(t, { trips, seatRequests, notifications });

  const response = await call("POST", "/api/seat-requests/1/decline", DRIVER);

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.request.status, "declined");
  assert.equal(body.trip.seats_available, 2);
  assert.equal(seatRequests[0].status, "declined");
  assert.equal(trips[0].seats_available, 2);
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0].user_id, RIDER.id);
  assert.equal(notifications[0].type, "seat_request_declined");

  const dashboard = await call("GET", "/api/me/trips", RIDER);
  assert.equal((await dashboard.json()).riding[0].request.status, "declined");
});

test("seat request decisions require sign in and a valid request id and decision", async (t) => {
  const { call } = await startServer(t);

  assert.equal((await call("POST", "/api/seat-requests/1/accept", null)).status, 401);
  assert.equal((await call("POST", "/api/seat-requests/nope/accept", DRIVER)).status, 400);
  assert.equal((await call("POST", "/api/seat-requests/1/approve", DRIVER)).status, 400);
});

test("only the trip's driver may decide a request", async (t) => {
  const seatRequests = [makeRequest()];
  const { call } = await startServer(t, { seatRequests });

  assert.equal((await call("POST", "/api/seat-requests/1/accept", OTHER)).status, 403);
  assert.equal(seatRequests[0].status, "pending");
});

test("missing requests and trips return 404", async (t) => {
  const { call } = await startServer(t, {
    seatRequests: [makeRequest({ id: 2, trip_id: 999 })],
  });

  assert.equal((await call("POST", "/api/seat-requests/50/accept", DRIVER)).status, 404);
  assert.equal((await call("POST", "/api/seat-requests/2/accept", DRIVER)).status, 404);
});

test("only pending requests on active upcoming trips may be decided", async (t) => {
  const trips = [
    makeTrip({ id: 7 }),
    makeTrip({ id: 8, status: "cancelled" }),
    makeTrip({ id: 9, departure_time: "2000-01-01T10:00:00-08:00" }),
  ];
  const seatRequests = [
    makeRequest({ id: 1, trip_id: 7, status: "accepted" }),
    makeRequest({ id: 2, trip_id: 8 }),
    makeRequest({ id: 3, trip_id: 9 }),
  ];
  const notifications = [];
  const { call } = await startServer(t, { trips, seatRequests, notifications });

  assert.equal((await call("POST", "/api/seat-requests/1/decline", DRIVER)).status, 409);
  assert.equal((await call("POST", "/api/seat-requests/2/accept", DRIVER)).status, 409);
  assert.equal((await call("POST", "/api/seat-requests/3/accept", DRIVER)).status, 409);
  assert.equal(seatRequests[0].status, "accepted");
  assert.equal(seatRequests[1].status, "pending");
  assert.equal(seatRequests[2].status, "pending");
  assert.equal(notifications.length, 0);
});

test("accepting a request on a full trip is rejected without mutation", async (t) => {
  const trips = [makeTrip({ seats_available: 0 })];
  const seatRequests = [makeRequest()];
  const notifications = [];
  const { call } = await startServer(t, { trips, seatRequests, notifications });

  const response = await call("POST", "/api/seat-requests/1/accept", DRIVER);

  assert.equal(response.status, 409);
  assert.match((await response.json()).error, /full/i);
  assert.equal(seatRequests[0].status, "pending");
  assert.equal(trips[0].seats_available, 0);
  assert.equal(notifications.length, 0);
});
