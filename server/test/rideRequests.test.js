const test = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../app");

const rider = { id: 42, name: "UCLA Rider" };

function validRequest(overrides = {}) {
  return {
    destination: " LAX Terminal 4 ",
    earliest_departure: "2099-06-02T14:00:00-07:00",
    latest_departure: "2099-06-02T16:00:00-07:00",
    ...overrides,
  };
}

async function startServer(t, user = rider) {
  const rideRequests = [];
  const trips = [];
  const app = createApp({ trips, rideRequests, currentUser: () => user });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  return {
    url: `http://127.0.0.1:${server.address().port}/api/ride-requests`,
    rideRequests,
    trips,
  };
}

function postRequest(url, body) {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function assertInvalid(url, payload, fields) {
  const response = await postRequest(url, payload);
  assert.equal(response.status, 400);
  const body = await response.json();
  for (const field of fields) {
    assert.equal(typeof body.errors?.[field], "string", `Missing error for ${field}`);
    assert.ok(body.errors[field].length > 0, `Empty error for ${field}`);
  }
}

test("POST /api/ride-requests creates a rider's request without creating a trip", async (t) => {
  const { url, rideRequests, trips } = await startServer(t);
  const response = await postRequest(url, validRequest());
  assert.equal(response.status, 201);
  const request = await response.json();

  assert.ok(Number.isSafeInteger(request.id) && request.id > 0);
  assert.equal(response.headers.get("location"), `/api/ride-requests/${request.id}`);
  assert.equal(request.rider_id, rider.id);
  assert.equal(request.destination, "LAX Terminal 4");
  assert.equal(request.earliest_departure, "2099-06-02T21:00:00.000Z");
  assert.equal(request.latest_departure, "2099-06-02T23:00:00.000Z");
  assert.ok(Number.isFinite(Date.parse(request.created_at)));
  assert.deepEqual(rideRequests, [request]);
  assert.deepEqual(trips, []);
});

test("POST /api/ride-requests uses the signed-in rider and server-generated metadata", async (t) => {
  const { url, rideRequests } = await startServer(t);
  const response = await postRequest(url, validRequest({
    rider_id: 777,
    id: 999,
    created_at: "2000-01-01T00:00:00.000Z",
  }));
  assert.equal(response.status, 201);
  const request = await response.json();
  assert.equal(request.rider_id, rider.id);
  assert.notEqual(request.id, 999);
  assert.notEqual(request.created_at, "2000-01-01T00:00:00.000Z");
  assert.equal(rideRequests.length, 1);
});

test("POST /api/ride-requests assigns distinct IDs to separate requests", async (t) => {
  const { url, rideRequests } = await startServer(t);
  const firstResponse = await postRequest(url, validRequest());
  assert.equal(firstResponse.status, 201);
  const first = await firstResponse.json();
  const secondResponse = await postRequest(url, validRequest({ destination: "Union Station" }));
  assert.equal(secondResponse.status, 201);
  const second = await secondResponse.json();

  assert.notEqual(first.id, second.id);
  assert.deepEqual(rideRequests.map((request) => request.id), [first.id, second.id]);
});

test("POST /api/ride-requests rejects a signed-out user without storing a request", async (t) => {
  const { url, rideRequests } = await startServer(t, null);
  const response = await postRequest(url, validRequest({ rider_id: rider.id }));
  assert.equal(response.status, 401);
  assert.equal(typeof (await response.json()).error, "string");
  assert.deepEqual(rideRequests, []);
});

test("POST /api/ride-requests reports all missing required fields", async (t) => {
  const { url, rideRequests } = await startServer(t);
  await assertInvalid(url, {}, ["destination", "earliest_departure", "latest_departure"]);
  assert.deepEqual(rideRequests, []);
});

test("POST /api/ride-requests rejects blank, non-text, and oversized destinations", async (t) => {
  const { url, rideRequests } = await startServer(t);
  for (const destination of ["", "   ", null, 123, ["LAX"], "x".repeat(121)]) {
    await assertInvalid(url, validRequest({ destination }), ["destination"]);
  }
  assert.deepEqual(rideRequests, []);
});

test("POST /api/ride-requests accepts a destination at the 120-character limit", async (t) => {
  const { url } = await startServer(t);
  const destination = "x".repeat(120);
  const response = await postRequest(url, validRequest({ destination }));
  assert.equal(response.status, 201);
  assert.equal((await response.json()).destination, destination);
});

test("POST /api/ride-requests requires valid departure timestamps with timezones", async (t) => {
  const { url, rideRequests } = await startServer(t);
  for (const field of ["earliest_departure", "latest_departure"]) {
    for (const value of ["", null, 123, "tomorrow", "2099-06-02", "2099-06-02T14:00:00", "2099-02-30T14:00:00Z"]) {
      await assertInvalid(url, validRequest({ [field]: value }), [field]);
    }
  }
  assert.deepEqual(rideRequests, []);
});

test("POST /api/ride-requests rejects a window that starts in the past", async (t) => {
  const { url, rideRequests } = await startServer(t);
  await assertInvalid(url, validRequest({
    earliest_departure: new Date(Date.now() - 60_000).toISOString(),
  }), ["earliest_departure"]);
  assert.deepEqual(rideRequests, []);
});

test("POST /api/ride-requests rejects equal and reversed departure windows", async (t) => {
  const { url, rideRequests } = await startServer(t);
  for (const latest_departure of ["2099-06-02T14:00:00-07:00", "2099-06-02T13:00:00-07:00"]) {
    await assertInvalid(url, validRequest({ latest_departure }), ["latest_departure"]);
  }
  assert.deepEqual(rideRequests, []);
});

test("POST /api/ride-requests compares window instants across timezone offsets", async (t) => {
  const { url, rideRequests } = await startServer(t);
  // These timestamps represent the same instant, despite different clock times.
  await assertInvalid(url, validRequest({
    latest_departure: "2099-06-02T21:00:00Z",
  }), ["latest_departure"]);
  assert.deepEqual(rideRequests, []);
});
