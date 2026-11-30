const test = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../app");
const { createNotificationStore, NOTIFICATION_TYPES } = require("../notifications");

const DRIVER = { id: 101, name: "Jordan Lee" };
const RIDER = { id: 201, name: "Riley Rider" };

const trip = {
  id: 7,
  driver_id: DRIVER.id,
  driver_name: DRIVER.name,
  origin: "UCLA",
  destination: "LAX",
  departure_time: "2099-11-25T14:30:00-08:00",
  seats_total: 4,
  seats_available: 2,
  price: 15,
  notes: "",
};

async function startServer(t) {
  const users = { [DRIVER.id]: DRIVER, [RIDER.id]: RIDER };
  const notifications = [];
  const app = createApp({
    trips: [{ ...trip }],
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
  return { call, app, notifications };
}

const unread = async (call, user) =>
  (await (await call("GET", "/api/notifications/unread-count", user)).json()).count;

test("submitting a seat request notifies the driver", async (t) => {
  const { call } = await startServer(t);
  await call("POST", "/api/trips/7/seat-requests", RIDER);

  assert.equal(await unread(call, DRIVER), 1);
  assert.equal(await unread(call, RIDER), 0);
  const [notification] = await (await call("GET", "/api/notifications", DRIVER)).json();
  assert.equal(notification.type, NOTIFICATION_TYPES.SEAT_REQUEST_SUBMITTED);
  assert.equal(notification.trip_id, 7);
  assert.match(notification.message, /Riley Rider requested a seat/);
  assert.equal(notification.read, false);
});

test("withdrawing a request notifies the driver", async (t) => {
  const { call } = await startServer(t);
  const request = await (await call("POST", "/api/trips/7/seat-requests", RIDER)).json();
  await call("DELETE", `/api/seat-requests/${request.id}`, RIDER);
  const list = await (await call("GET", "/api/notifications", DRIVER)).json();
  assert.equal(list[0].type, NOTIFICATION_TYPES.SEAT_REQUEST_WITHDRAWN);
  assert.equal(list.length, 2);
});

test("notifications can be marked read one at a time or all at once", async (t) => {
  const { call } = await startServer(t);
  const request = await (await call("POST", "/api/trips/7/seat-requests", RIDER)).json();
  await call("DELETE", `/api/seat-requests/${request.id}`, RIDER);
  assert.equal(await unread(call, DRIVER), 2);

  const [newest] = await (await call("GET", "/api/notifications", DRIVER)).json();
  const marked = await call("POST", `/api/notifications/${newest.id}/read`, DRIVER);
  assert.equal(marked.status, 200);
  assert.equal((await marked.json()).read, true);
  assert.equal(await unread(call, DRIVER), 1);

  assert.equal((await call("POST", "/api/notifications/read-all", DRIVER)).status, 204);
  assert.equal(await unread(call, DRIVER), 0);
});

test("users cannot read or mark other users' notifications", async (t) => {
  const { call } = await startServer(t);
  await call("POST", "/api/trips/7/seat-requests", RIDER);
  const [notification] = await (await call("GET", "/api/notifications", DRIVER)).json();

  assert.deepEqual(await (await call("GET", "/api/notifications", RIDER)).json(), []);
  assert.equal((await call("POST", `/api/notifications/${notification.id}/read`, RIDER)).status, 404);
  assert.equal(await unread(call, DRIVER), 1);
});

test("notification endpoints require sign in", async (t) => {
  const { call } = await startServer(t);
  assert.equal((await call("GET", "/api/notifications", null)).status, 401);
  assert.equal((await call("GET", "/api/notifications/unread-count", null)).status, 401);
  assert.equal((await call("POST", "/api/notifications/read-all", null)).status, 401);
});

test("accept/decline helper notifies the rider (for User Story 6)", () => {
  const store = createNotificationStore([]);
  const request = { trip_id: 7, rider_id: RIDER.id, rider_name: RIDER.name, status: "accepted" };
  store.seatRequestStatusChanged(trip, request);
  store.seatRequestStatusChanged(trip, { ...request, status: "declined" });

  const [declined, accepted] = store.listFor(RIDER.id);
  assert.equal(accepted.type, NOTIFICATION_TYPES.SEAT_REQUEST_ACCEPTED);
  assert.equal(declined.type, NOTIFICATION_TYPES.SEAT_REQUEST_DECLINED);
  assert.throws(() => store.seatRequestStatusChanged(trip, { ...request, status: "pending" }));
});

test("cancellation helper notifies each pending/accepted rider once (for User Story 7)", () => {
  const store = createNotificationStore([]);
  const seatRequests = [
    { trip_id: 7, rider_id: 201, status: "accepted" },
    { trip_id: 7, rider_id: 202, status: "pending" },
    { trip_id: 7, rider_id: 203, status: "declined" },
    { trip_id: 8, rider_id: 204, status: "accepted" },
  ];
  const sent = store.tripCancelled(trip, seatRequests);
  assert.deepEqual(sent.map((n) => n.user_id).sort(), [201, 202]);
  assert.ok(sent.every((n) => n.type === NOTIFICATION_TYPES.TRIP_CANCELLED));
  assert.equal(store.unreadCount(203), 0);
});

test("the store is exposed on app.locals for other stories' routes", async (t) => {
  const { app, notifications } = await startServer(t);
  app.locals.notify.tripCancelled(trip, [{ trip_id: 7, rider_id: RIDER.id, status: "accepted" }]);
  assert.equal(notifications.length, 1);
});
