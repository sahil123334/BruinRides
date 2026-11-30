// User Story 9: Request notifications.
// Temporary in-memory store until the PostgreSQL schema is integrated.
// Other stories create notifications through the helpers below instead of
// pushing to the list directly, so the storage can be swapped in one place.

const TYPES = {
  SEAT_REQUEST_SUBMITTED: "seat_request_submitted",
  SEAT_REQUEST_WITHDRAWN: "seat_request_withdrawn",
  SEAT_REQUEST_ACCEPTED: "seat_request_accepted",
  SEAT_REQUEST_DECLINED: "seat_request_declined",
  TRIP_CANCELLED: "trip_cancelled",
};

function createNotificationStore(notifications = []) {
  function add({ userId, type, message, tripId = null }) {
    const nextId = notifications.reduce((highest, item) => Math.max(highest, item.id), 0) + 1;
    const notification = {
      id: nextId,
      user_id: userId,
      type,
      message,
      trip_id: tripId,
      read: false,
      created_at: new Date().toISOString(),
    };
    notifications.push(notification);
    return notification;
  }

  // Newest first.
  function listFor(userId) {
    return notifications
      .filter((item) => item.user_id === userId)
      .sort((a, b) => b.id - a.id);
  }

  function unreadCount(userId) {
    return notifications.filter((item) => item.user_id === userId && !item.read).length;
  }

  // Returns the notification, or null when it doesn't exist or isn't the user's.
  function markRead(userId, id) {
    const notification = notifications.find((item) => item.id === id && item.user_id === userId);
    if (!notification) return null;
    notification.read = true;
    return notification;
  }

  function markAllRead(userId) {
    for (const item of notifications) {
      if (item.user_id === userId) item.read = true;
    }
  }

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
    tripCancelled,
  };
}

module.exports = { createNotificationStore, NOTIFICATION_TYPES: TYPES };
