const test = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../app");

// us7 - POST /api/trips/:id/cancel lets the driver cancel and notifies riders
const DRIVER = { id: 101, name: "Jordan Lee" };
const inDays = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

function makeTrips() {
  return [
    {
      id: 1, driver_id: 101, driver_name: "Jordan Lee",
      origin: "UCLA", destination: "LAX", departure_time: inDays(3),
      seats_total: 4, seats_available: 3, price: 15, notes: "",
    },
    {
      id: 2, driver_id: 101, driver_name: "Jordan Lee",
      origin: "UCLA", destination: "Santa Monica", departure_time: inDays(-1),
      seats_total: 3, seats_available: 3, price: 5, notes: "",
    },
  ];
}

// one accepted, one pending, one declined rider on trip 1
function makeRequests() {
  return [
    { id: 1, trip_id: 1, rider_id: 201, rider_name: "A", status: "accepted" },
    { id: 2, trip_id: 1, rider_id: 202, rider_name: "B", status: "pending" },
    { id: 3, trip_id: 1, rider_id: 203, rider_name: "C", status: "declined" },
  ];
}

async function startServer(t, user) {
  const trips = makeTrips();
  const seatRequests = makeRequests();
  const notifications = [];
  const app = createApp({ trips, seatRequests, notifications, currentUser: () => user });
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}`;
  const cancel = (id) => fetch(`${url}/api/trips/${id}/cancel`, { method: "POST" });
  return { trips, seatRequests, notifications, cancel };
}

test("the driver can cancel their trip", async (t) => {
  const { trips, cancel } = await startServer(t, DRIVER);
  const response = await cancel(1);
  assert.equal(response.status, 200);
  const trip = await response.json();
  assert.equal(trip.status, "cancelled");
  assert.equal(trips[0].status, "cancelled");
});

test("cancelling notifies accepted and pending riders but not declined ones", async (t) => {
  const { notifications, cancel } = await startServer(t, DRIVER);
  await cancel(1);
  const notified = notifications.map((item) => item.user_id).sort();
  assert.deepEqual(notified, [201, 202]);
  for (const item of notifications) {
    assert.equal(item.type, "trip_cancelled");
    assert.equal(item.trip_id, 1);
  }
});

test("cancelling leaves the riders' requests as they were", async (t) => {
  const { seatRequests, cancel } = await startServer(t, DRIVER);
  await cancel(1);
  assert.deepEqual(seatRequests.map((request) => request.status), ["accepted", "pending", "declined"]);
});

test("a cancelled trip can't be cancelled again and nobody is notified twice", async (t) => {
  const { notifications, cancel } = await startServer(t, DRIVER);
  await cancel(1);
  const again = await cancel(1);
  assert.equal(again.status, 409);
  assert.deepEqual(await again.json(), { error: "This trip was cancelled." });
  assert.equal(notifications.length, 2);
});

test("a departed trip can't be cancelled", async (t) => {
  const { trips, cancel } = await startServer(t, DRIVER);
  const response = await cancel(2);
  assert.equal(response.status, 409);
  assert.equal(trips[1].status, undefined);
});

test("only the signed-in driver can cancel", async (t) => {
  const signedOut = await startServer(t, null);
  assert.equal((await signedOut.cancel(1)).status, 401);

  const rider = await startServer(t, { id: 201, name: "A" });
  assert.equal((await rider.cancel(1)).status, 403);
  assert.equal(rider.trips[0].status, undefined);
  assert.equal(rider.notifications.length, 0);
});

test("unknown and invalid trip ids return 404 and 400", async (t) => {
  const { cancel } = await startServer(t, DRIVER);
  assert.equal((await cancel(999)).status, 404);
  assert.equal((await cancel("abc")).status, 400);
});