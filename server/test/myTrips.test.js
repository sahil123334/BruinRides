const test = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../app");

// us7 - GET /api/me/trips feeds the "My trips" dashboard
const inDays = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
function makeTrips() {
  return [
    // driven by 101, later departure listed first on purpose
    { id: 1, driver_id: 101, driver_name: "Jordan", origin: "UCLA", destination: "LAX",
      departure_time: inDays(6), seats_total: 4, seats_available: 3, price: 15, notes: "" },
    { id: 2, driver_id: 101, driver_name: "Jordan", origin: "UCLA", destination: "Union Station",
      departure_time: inDays(2), seats_total: 3, seats_available: 3, price: 10, notes: "",
      status: "cancelled" },
    // driven by someone else
    { id: 3, driver_id: 102, driver_name: "Sam", origin: "UCLA", destination: "San Diego",
      departure_time: inDays(4), seats_total: 2, seats_available: 1, price: 25, notes: "" },
    { id: 4, driver_id: 102, driver_name: "Sam", origin: "UCLA", destination: "Irvine",
      departure_time: inDays(1), seats_total: 2, seats_available: 2, price: 8, notes: "" },
  ];
}
function makeRequests() {
  return [
    { id: 1, trip_id: 1, rider_id: 201, rider_name: "A", status: "accepted" },
    { id: 2, trip_id: 1, rider_id: 202, rider_name: "B", status: "pending" },
    { id: 3, trip_id: 3, rider_id: 101, rider_name: "Jordan", status: "accepted" },
    { id: 4, trip_id: 4, rider_id: 101, rider_name: "Jordan", status: "pending" },
    { id: 5, trip_id: 3, rider_id: 202, rider_name: "B", status: "pending" },
  ];
}

async function startServer(t, user) {
  const app = createApp({ trips: makeTrips(), seatRequests: makeRequests(), currentUser: () => user });
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}
test("requires sign in", async (t) => {
  const url = await startServer(t, null);
  assert.equal((await fetch(`${url}/api/me/trips`)).status, 401);
});

test("driving lists the user's own trips, earliest departure first, with their requests", async (t) => {
  const url = await startServer(t, { id: 101, name: "Jordan" });
  const { driving } = await (await fetch(`${url}/api/me/trips`)).json();
  assert.deepEqual(driving.map((trip) => trip.id), [2, 1]);
  assert.equal(driving[1].status, undefined);
  assert.equal(driving[0].status, "cancelled");
  assert.deepEqual(driving[1].requests.map((request) => request.id), [1, 2]);
  assert.deepEqual(driving[0].requests, []);
});

test("riding lists the user's seat requests, each with its trip, earliest departure first", async (t) => {
  const url = await startServer(t, { id: 101, name: "Jordan" });
  const { riding } = await (await fetch(`${url}/api/me/trips`)).json();
  assert.deepEqual(riding.map((item) => item.request.id), [4, 3]);
  assert.equal(riding[0].trip.destination, "Irvine");
  assert.equal(riding[0].request.status, "pending");
  assert.equal(riding[1].trip.destination, "San Diego");
  assert.equal(riding[1].request.status, "accepted");
});

test("riders don't see other riders' requests on a trip they ride", async (t) => {
  const url = await startServer(t, { id: 101, name: "Jordan" });
  const { riding } = await (await fetch(`${url}/api/me/trips`)).json();
  for (const item of riding) assert.equal(item.trip.requests, undefined);
});

test("a user with no trips gets two empty lists", async (t) => {
  const url = await startServer(t, { id: 555, name: "New" });
  assert.deepEqual(await (await fetch(`${url}/api/me/trips`)).json(), { driving: [], riding: [] });
});