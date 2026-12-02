const test = require("node:test");
const assert = require("node:assert/strict");
const { newDb } = require("pg-mem");
const { createSchema } = require("../db");
const { createNotificationsStore, createMemoryNotificationsStore } = require("../notificationsStore");
const { createNotifier, NOTIFICATION_TYPES } = require("../notifications");

// Same tests for the Postgres (pg-mem) and in-memory versions, so both behave alike.
// The notification wording stays in notifications.js (createNotifier); these stores only save rows.
async function freshPool() {
  const { Pool } = newDb().adapters.createPg();
  const pool = new Pool();
  await createSchema(pool);
  return pool;
}

const STORES = {
  postgres: async () => createNotificationsStore(await freshPool()),
  memory: async () => createMemoryNotificationsStore([]),
};

const FOR_DRIVER = { userId: 999, type: "seat_request_submitted", message: "Josie requested a seat.", tripId: 1 };
const FOR_RIDER = { userId: 201, type: "seat_request_accepted", message: "Your seat request was accepted.", tripId: 1 };

for (const [kind, freshStore] of Object.entries(STORES)) {
  test(`notifications (${kind}): add saves an unread notification with id 1 and a created_at time`, async () => {
    const notifications = await freshStore();

    const { created_at, ...notification } = await notifications.add(FOR_DRIVER);

    assert.deepEqual(notification, {
      id: 1,
      user_id: 999,
      type: "seat_request_submitted",
      message: "Josie requested a seat.",
      trip_id: 1,
      read: false,
    });
    assert.ok(Math.abs(Date.now() - Date.parse(created_at)) < 10_000);
  });

  test(`notifications (${kind}): a notification without a trip saves trip_id as null`, async () => {
    const notifications = await freshStore();

    const notification = await notifications.add({ ...FOR_DRIVER, tripId: undefined });

    assert.equal(notification.trip_id, null);
  });

  test(`notifications (${kind}): listFor returns only that user's notifications, newest first`, async () => {
    const notifications = await freshStore();
    await notifications.add(FOR_DRIVER);
    await notifications.add(FOR_RIDER);
    await notifications.add({ ...FOR_DRIVER, message: "Second" });

    const list = await notifications.listFor(999);

    assert.deepEqual(list.map((item) => item.id), [3, 1]);
  });

  test(`notifications (${kind}): unreadCount counts only that user's unread notifications`, async () => {
    const notifications = await freshStore();
    await notifications.add(FOR_DRIVER);
    await notifications.add(FOR_DRIVER);
    await notifications.add(FOR_RIDER);

    assert.equal(await notifications.unreadCount(999), 2);
    assert.equal(await notifications.unreadCount(12345), 0);
  });

  test(`notifications (${kind}): markRead marks one of the user's notifications read`, async () => {
    const notifications = await freshStore();
    await notifications.add(FOR_DRIVER);
    await notifications.add(FOR_DRIVER);

    const marked = await notifications.markRead(999, 1);

    assert.equal(marked.read, true);
    assert.equal(await notifications.unreadCount(999), 1);
  });

  test(`notifications (${kind}): markRead returns null for someone else's or an unknown notification`, async () => {
    const notifications = await freshStore();
    await notifications.add(FOR_DRIVER);

    assert.equal(await notifications.markRead(201, 1), null);
    assert.equal(await notifications.markRead(999, 42), null);
    assert.equal(await notifications.unreadCount(999), 1);
  });

  test(`notifications (${kind}): markAllRead marks only that user's notifications read`, async () => {
    const notifications = await freshStore();
    await notifications.add(FOR_DRIVER);
    await notifications.add(FOR_RIDER);

    await notifications.markAllRead(999);

    assert.equal(await notifications.unreadCount(999), 0);
    assert.equal(await notifications.unreadCount(201), 1);
  });

  test(`notifications (${kind}): createNotifier writes its messages through this store`, async () => {
    const notify = createNotifier(await freshStore());
    const trip = { id: 7, driver_id: 999, origin: "UCLA", destination: "LAX" };

    await notify.seatRequested(trip, { rider_name: "Josie Bruin" });

    const [notification] = await notify.listFor(999);
    assert.equal(notification.type, NOTIFICATION_TYPES.SEAT_REQUEST_SUBMITTED);
    assert.equal(notification.message, "Josie Bruin requested a seat on UCLA → LAX.");
  });
}

test("notifications (memory): uses the array it was given, so ids continue after existing ones", async () => {
  const existing = [{ id: 5, user_id: 999, type: "x", message: "old", trip_id: null, read: true, created_at: "2099-01-01T00:00:00.000Z" }];
  const notifications = createMemoryNotificationsStore(existing);

  const notification = await notifications.add(FOR_RIDER);

  assert.equal(notification.id, 6);
  assert.equal(existing.length, 2);
});
