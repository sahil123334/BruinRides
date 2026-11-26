const test = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../app");

function sampleRequest(id, fields = {}) {
  return {
    id,
    rider_id: 42,
    destination: "LAX Terminal 4",
    earliest_departure: "2099-06-02T21:00:00.000Z",
    latest_departure: "2099-06-02T23:00:00.000Z",
    created_at: "2099-06-01T12:00:00.000Z",
    ...fields,
  };
}

async function startServer(t, rideRequests = [], user = null) {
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
  return { url: `http://127.0.0.1:${server.address().port}/api/ride-requests`, trips };
}

async function getRequests(url) {
  const response = await fetch(url);
  assert.equal(response.status, 200);
  return response.json();
}

test("GET /api/ride-requests returns an empty array when no requests exist", async (t) => {
  const { url } = await startServer(t);
  assert.deepEqual(await getRequests(url), []);
});

test("GET /api/ride-requests lets signed-out visitors browse requests with no offers", async (t) => {
  const requests = [sampleRequest(7)];
  const { url, trips } = await startServer(t, requests);
  assert.deepEqual(await getRequests(url), requests);
  assert.deepEqual(trips, []);
});

test("GET /api/ride-requests sorts by earliest departure and ID without changing storage", async (t) => {
  const requests = [
    sampleRequest(9),
    sampleRequest(3),
    sampleRequest(5, { earliest_departure: "2099-06-02T20:00:00.000Z" }),
  ];
  const original = structuredClone(requests);
  const { url } = await startServer(t, requests);
  assert.deepEqual((await getRequests(url)).map((request) => request.id), [5, 3, 9]);
  assert.deepEqual(requests, original);
});

test("GET /api/ride-requests excludes expired windows but keeps windows still open", async (t) => {
  const now = Date.parse("2030-06-02T21:00:00Z");
  t.mock.method(Date, "now", () => now);
  const requests = [
    sampleRequest(1, {
      earliest_departure: "2030-06-02T19:00:00Z", latest_departure: "2030-06-02T20:00:00Z",
    }),
    sampleRequest(2, {
      earliest_departure: "2030-06-02T20:00:00Z", latest_departure: "2030-06-02T21:00:00Z",
    }),
    sampleRequest(3, {
      earliest_departure: "2030-06-02T20:00:00Z", latest_departure: "2030-06-02T22:00:00Z",
    }),
    sampleRequest(4, {
      earliest_departure: "2030-06-02T21:00:00Z", latest_departure: "2030-06-02T23:00:00Z",
    }),
    sampleRequest(5),
  ];
  const { url } = await startServer(t, requests);
  assert.deepEqual((await getRequests(url)).map((request) => request.id), [3, 4, 5]);
});

test("GET /api/ride-requests combines partial destination and Los Angeles start-date filters", async (t) => {
  const requests = [
    sampleRequest(1, {
      earliest_departure: "2099-06-02T06:59:00Z", latest_departure: "2099-06-02T08:00:00Z",
    }),
    sampleRequest(2, {
      earliest_departure: "2099-06-02T07:00:00Z", latest_departure: "2099-06-02T08:00:00Z",
    }),
    sampleRequest(3, { destination: "Union Station" }),
    sampleRequest(4, {
      earliest_departure: "2099-06-03T07:00:00Z", latest_departure: "2099-06-03T08:00:00Z",
    }),
  ];
  const { url } = await startServer(t, requests);
  const matching = await getRequests(`${url}?destination=%20lAx%20&date=2099-06-02`);
  assert.deepEqual(matching.map((request) => request.id), [2]);
  assert.deepEqual((await getRequests(`${url}?date=2099-06-02`)).map((request) => request.id), [2, 3]);
  assert.deepEqual((await getRequests(`${url}?destination=station`)).map((request) => request.id), [3]);
});

test("GET /api/ride-requests uses Los Angeles dates across daylight-saving boundaries", async (t) => {
  const requests = [
    sampleRequest(1, {
      earliest_departure: "2030-11-03T06:59:00Z", latest_departure: "2030-11-03T08:00:00Z",
    }),
    sampleRequest(2, {
      earliest_departure: "2030-11-03T07:00:00Z", latest_departure: "2030-11-03T09:00:00Z",
    }),
    sampleRequest(3, {
      earliest_departure: "2030-11-04T07:59:00Z", latest_departure: "2030-11-04T09:00:00Z",
    }),
    sampleRequest(4, {
      earliest_departure: "2030-11-04T08:00:00Z", latest_departure: "2030-11-04T10:00:00Z",
    }),
  ];
  const { url } = await startServer(t, requests);
  assert.deepEqual((await getRequests(`${url}?date=2030-11-03`)).map((request) => request.id), [2, 3]);
});

test("GET /api/ride-requests returns empty results for valid searches with no matches", async (t) => {
  const { url } = await startServer(t, [sampleRequest(1)]);
  assert.deepEqual(await getRequests(`${url}?destination=Boston`), []);
  assert.deepEqual(await getRequests(`${url}?date=2099-06-04`), []);
  assert.deepEqual(await getRequests(`${url}?destination=LAX&date=2099-06-04`), []);
});

test("GET /api/ride-requests treats empty filters as an unfiltered search", async (t) => {
  const requests = [sampleRequest(1)];
  const { url } = await startServer(t, requests);
  assert.deepEqual(await getRequests(`${url}?destination=&date=`), requests);
});

test("GET /api/ride-requests returns field errors for invalid or repeated search filters", async (t) => {
  const { url } = await startServer(t);
  for (const [query, field] of [
    ["date=invalid", "date"],
    ["date=2099-02-30", "date"],
    ["date=2099-6-2", "date"],
    ["date=2099-06-02&date=2099-06-03", "date"],
    ["destination=LAX&destination=UCLA", "destination"],
    [`destination=${"x".repeat(121)}`, "destination"],
  ]) {
    const response = await fetch(`${url}?${query}`);
    assert.equal(response.status, 400, query);
    const body = await response.json();
    assert.equal(typeof body.errors?.[field], "string", query);
    assert.ok(body.errors[field].length > 0, query);
  }
});

test("GET /api/ride-requests does not apply trip price or seat filters", async (t) => {
  const requests = [sampleRequest(1)];
  const { url } = await startServer(t, requests);
  assert.deepEqual(await getRequests(`${url}?max_price=0&min_seats=7`), requests);
});

test("a newly posted ride request is immediately searchable without any driver offers", async (t) => {
  const { url, trips } = await startServer(t, [], { id: 42, name: "UCLA Rider" });
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      destination: "Union Station",
      earliest_departure: "2099-06-02T21:00:00Z",
      latest_departure: "2099-06-02T23:00:00Z",
    }),
  });
  assert.equal(response.status, 201);
  const created = await response.json();
  assert.deepEqual(await getRequests(`${url}?destination=station&date=2099-06-02`), [created]);
  assert.deepEqual(trips, []);
});

test("GET /api/ride-requests/:id lets a visitor load the request's full time window", async (t) => {
  const requests = [sampleRequest(7)];
  const { url } = await startServer(t, requests);
  assert.deepEqual(await getRequests(`${url}/7`), requests[0]);
});

test("GET /api/ride-requests/:id returns a JSON error for an unknown request", async (t) => {
  const { url } = await startServer(t, [sampleRequest(7)]);
  const response = await fetch(`${url}/999`);
  assert.equal(response.status, 404);
  const body = await response.json();
  assert.equal(typeof body.error, "string");
  assert.ok(body.error.length > 0);
});

test("GET /api/ride-requests/:id rejects invalid IDs with a JSON error", async (t) => {
  const { url } = await startServer(t);
  for (const id of ["abc", "0", "-1", "1.5", "9007199254740992"]) {
    const response = await fetch(`${url}/${id}`);
    assert.equal(response.status, 400, id);
    const body = await response.json();
    assert.equal(typeof body.error, "string", id);
    assert.ok(body.error.length > 0, id);
  }
});
