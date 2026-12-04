// User Story 9: Request notifications.
// Other stories create notifications through the helpers below instead of
// saving rows directly, so the wording lives in one place.
const { createMemoryNotificationsStore } = require("./notificationsStore");

const TYPES = {
  SEAT_REQUEST_SUBMITTED: "seat_request_submitted",
  SEAT_REQUEST_WITHDRAWN: "seat_request_withdrawn",
  SEAT_REQUEST_ACCEPTED: "seat_request_accepted",
  SEAT_REQUEST_DECLINED: "seat_request_declined",
  SEAT_REQUEST_REMOVED: "seat_request_removed",
  TRIP_CANCELLED: "trip_cancelled",
};

// Builds the notification messages and saves them through `store`
// (notificationsStore.js: Postgres in the real server, memory in tests).
// With the Postgres store every function returns a Promise; callers await them.
function createNotifier(store) {
  const { add, listFor, unreadCount, markRead, markAllRead } = store;

  const route = (trip) => `${trip.origin} → ${trip.destination}`;

  // A rider asked for a seat: tell the driver.
  function seatRequested(trip, request) {
    return add({
      userId: trip.driver_id,
      type: TYPES.SEAT_REQUEST_SUBMITTED,
      message: `${request.rider_name} requested a seat on ${route(trip)}.`,
      tripId: trip.id,
    });
  }

  // A rider withdrew a pending request: tell the driver.
  function seatRequestWithdrawn(trip, request) {
    return add({
      userId: trip.driver_id,
      type: TYPES.SEAT_REQUEST_WITHDRAWN,
      message: `${request.rider_name} withdrew their seat request on ${route(trip)}.`,
      tripId: trip.id,
    });
  }

  // For User Story 6: call after the driver accepts or declines a request.
  function seatRequestStatusChanged(trip, request) {
    if (request.status !== "accepted" && request.status !== "declined") {
      throw new Error(`Unsupported seat request status: ${request.status}`);
    }
    const accepted = request.status === "accepted";
    return add({
      userId: request.rider_id,
      type: accepted ? TYPES.SEAT_REQUEST_ACCEPTED : TYPES.SEAT_REQUEST_DECLINED,
      message: `Your seat request on ${route(trip)} was ${request.status}.`,
      tripId: trip.id,
    });
  }

  function seatRequestRemoved(trip, request, addNotification = add) {
    return addNotification({
      userId: request.rider_id,
      type: TYPES.SEAT_REQUEST_REMOVED,
      message: `Your confirmed seat on ${route(trip)} was removed by the driver.`,
      tripId: trip.id,
    });
  }

  // For User Story 7: call after the driver cancels a trip. Notifies every
  // rider with a pending or accepted request, once each.
  function tripCancelled(trip, seatRequests) {
    const riderIds = new Set(
      seatRequests
        .filter((request) => request.trip_id === trip.id)
        .filter((request) => request.status === "pending" || request.status === "accepted")
        .map((request) => request.rider_id),
    );
    return [...riderIds].map((userId) =>
      add({
        userId,
        type: TYPES.TRIP_CANCELLED,
        message: `Your trip ${route(trip)} was cancelled by the driver.`,
        tripId: trip.id,
      }),
    );
  }

  return {
    listFor,
    unreadCount,
    markRead,
    markAllRead,
    seatRequested,
    seatRequestWithdrawn,
    seatRequestStatusChanged,
    seatRequestRemoved,
    tripCancelled,
  };
}

// The original in-memory version (an array), kept for existing callers and tests.
function createNotificationStore(notifications = []) {
  return createNotifier(createMemoryNotificationsStore(notifications));
}

module.exports = { createNotifier, createNotificationStore, NOTIFICATION_TYPES: TYPES };
