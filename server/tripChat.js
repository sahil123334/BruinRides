const MAX_MESSAGE_LENGTH = 1000;

function canAccessTripChat(trip, seatRequests, user) {
  if (trip.driver_id === user.id) return true;
  return seatRequests.some((request) =>
    request.trip_id === trip.id &&
    request.rider_id === user.id &&
    request.status === "accepted",
  );
}

function validateChatMessage(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Send the message as a JSON object." };
  }
  if (typeof body.message !== "string") {
    return { error: "Enter a message." };
  }

  const message = body.message.trim();
  if (!message) return { error: "Enter a message." };
  if (message.length > MAX_MESSAGE_LENGTH) {
    return { error: `Messages must be ${MAX_MESSAGE_LENGTH} characters or fewer.` };
  }
  return { message };
}

function listTripChatMessages(chatMessages, tripId) {
  return chatMessages
    .filter((message) => message.trip_id === tripId)
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id - b.id);
}

function createTripChatMessage(chatMessages, trip, user, message) {
  const nextId = chatMessages.reduce((highest, item) => Math.max(highest, item.id), 0) + 1;
  const savedMessage = {
    id: nextId,
    trip_id: trip.id,
    sender_id: user.id,
    sender_name: user.name || "UCLA Student",
    message,
    created_at: new Date().toISOString(),
  };
  chatMessages.push(savedMessage);
  return savedMessage;
}

module.exports = {
  canAccessTripChat,
  validateChatMessage,
  listTripChatMessages,
  createTripChatMessage,
};
