const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");
const stubTrips = require("./stubTrips");
const { validateTrip } = require("./tripValidation");
const { validateSearch, searchTrips } = require("./tripSearch");
const { validateRideRequest } = require("./rideRequestValidation");
const { validateRideRequestSearch, searchRideRequests } = require("./rideRequestSearch");
const {
  seatRequestBlockReason,
  findRequest,
  createSeatRequest,
  withdrawSeatRequest,
} = require("./seatRequests");
const { createNotificationStore } = require("./notifications");
const { countAcceptedRiders, capacityError, manageTripError } = require("./tripManagement");
const {
  canAccessTripChat,
  validateChatMessage,
  listTripChatMessages,
  createTripChatMessage,
} = require("./tripChat");

function getCurrentUser(req) {
  // Set from the session cookie by the User Story 1 middleware in createApp.
  if (req.user) return req.user;

  // Opt-in local demo only. Never use this as production authentication.
  if (process.env.NODE_ENV !== "production" && process.env.DEMO_AUTH === "1") {
    // Lets you act as a second demo user (e.g. a rider) by sending the
    // X-Demo-User-Id header. The client's dev-only user switcher sets it.
    const demoId = Number(req.get("X-Demo-User-Id"));
    if (Number.isSafeInteger(demoId) && demoId > 0 && demoId !== 999) {
      return { id: demoId, name: `Demo User ${demoId}` };
    }
    return { id: 999, name: "Demo Driver" };
  }
  return null;
}

function signedInUser(currentUser, req) {
  const user = currentUser(req);
  return user && Number.isSafeInteger(user.id) && user.id > 0 ? user : null;
}

function parseId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function createApp({
  trips = stubTrips,
  rideRequests = [],
  seatRequests = [],
  notifications = [],
  chatMessages = [],
  currentUser = getCurrentUser,
  auth,
} = {}) {
  const app = express();
  const notify = createNotificationStore(notifications);
  // Shared with other stories' routes (US6 accept/decline, US7 cancel).
  app.locals.seatRequests = seatRequests;
  app.locals.chatMessages = chatMessages;
  app.locals.notify = notify;
  app.use(cors());
  app.use(express.json({ limit: "16kb" }));
  app.use(cookieParser());

  // Temporary in-memory users (one store per app) until the PostgreSQL users table exists.
  // Keyed by Google account id ("sub"), which never changes, unlike email.
  const usersByGoogleId = new Map();

  const SESSION_COOKIE = "bruinrides_session";
  const SESSION_DAYS = 7;
  const cookieOptions = {
    httpOnly: true, // page scripts can't read it, so XSS can't steal the session
    sameSite: "lax", // not sent on cross-site POSTs (basic CSRF protection)
    secure: process.env.NODE_ENV === "production", // HTTPS only once deployed
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
    path: "/",
  };

  function userFromSession(req) {
    try {
      const { sub } = jwt.verify(req.cookies[SESSION_COOKIE], auth.jwtSecret);
      return [...usersByGoogleId.values()].find((user) => user.id === sub) || null;
    } catch {
      return null; // missing, expired or tampered
    }
  }

  app.post("/api/auth/google", async (req, res) => {
    const { credential } = req.body;
    if (!credential) {
      return res.status(400).json({ error: "Missing Google credential" });
    }
    let payload;
    try {
      payload = await auth.verifyIdToken(credential);
    } catch {
      return res.status(401).json({ error: "Invalid Google credential" });
    }
    // `hd` is only set for Google Workspace accounts, so a personal account or
    // another organization can't pass by having a @g.ucla.edu-looking email.
    if (
      !payload.email_verified ||
      !payload.email.endsWith("@g.ucla.edu") ||
      payload.hd !== "g.ucla.edu"
    ) {
      return res.status(403).json({ error: "not a valid UCLA email" });
    }
    let user = usersByGoogleId.get(payload.sub);
    if (!user) {
      user = {
        id: usersByGoogleId.size + 1,
        email: payload.email,
        name: payload.name,
        picture: payload.picture,
      };
      usersByGoogleId.set(payload.sub, user);
    }
    res.cookie(SESSION_COOKIE, jwt.sign({ sub: user.id }, auth.jwtSecret, { expiresIn: `${SESSION_DAYS}d` }), cookieOptions);
    return res.json({ user });
  });

  app.get("/api/auth/me", (req, res) => {
    const user = userFromSession(req);
    if (!user) {
      return res.status(401).json({ error: "Please sign in first" });
    }
    return res.json({ user });
  });

  app.post("/api/auth/logout", (req, res) => {
    res.clearCookie(SESSION_COOKIE, cookieOptions);
    return res.status(204).end();
  });

  // Sets req.user for every route below when the session cookie is valid.
  // Guests pass through; each route decides whether it needs a user.
  if (auth) {
    app.use((req, res, next) => {
      const user = userFromSession(req);
      if (user) req.user = user;
      next();
    });
  }

  //this lets client know who is signed in so that the drip detail page (US4) can show
  // edit/cancel to the driver and request seat to everyone else, US1 can keep this route
  // and back with real authentication system
  app.get("/api/me", (req, res) => {
    const user = currentUser(req);
    if (!user || !Number.isSafeInteger(user.id) || user.id <= 0) {
      return res.status(401).json({ error: "Not signed in." });
    }
    return res.json({ id: user.id, name: user.name || "UCLA Student" });
  });

  app.post("/api/ride-requests", (req, res) => {
    const user = currentUser(req);
    if (!user || !Number.isSafeInteger(user.id) || user.id <= 0) {
      return res.status(401).json({ error: "Sign in to post a ride request." });
    }

    const { errors, request: fields } = validateRideRequest(req.body);
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ errors });
    }

    // Temporary storage, separate from trips, until PostgreSQL is integrated.
    const nextId = rideRequests.reduce((highest, request) => Math.max(highest, request.id), 0) + 1;
    const request = {
      id: nextId,
      rider_id: user.id,
      ...fields,
      created_at: new Date().toISOString(),
    };
    rideRequests.push(request);

    return res.location(`/api/ride-requests/${request.id}`).status(201).json(request);
  });

  app.get("/api/ride-requests", (req, res) => {
    const { errors, filters } = validateRideRequestSearch(req.query);
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ errors });
    }
    return res.json(searchRideRequests(rideRequests, filters));
  });

  app.get("/api/ride-requests/:id", (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid ride request id" });
    }

    const request = rideRequests.find((item) => item.id === id);
    if (!request) {
      return res.status(404).json({ error: "Ride request not found" });
    }
    return res.json(request);
  });

  app.post("/api/trips", (req, res) => {
    const user = currentUser(req);
    if (!user || !Number.isSafeInteger(user.id) || user.id <= 0) {
      return res.status(401).json({ error: "Sign in to post a trip." });
    }

    const { errors, trip: fields } = validateTrip(req.body);
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ errors });
    }

    // Temporary storage until the team's PostgreSQL schema is integrated.
    const nextId = Math.max(0, ...trips.map((trip) => trip.id)) + 1;
    const trip = {
      id: nextId,
      driver_id: user.id,
      driver_name: user.name || "UCLA Driver",
      ...fields,
      seats_available: fields.seats_total,
    };
    trips.push(trip);

    return res.location(`/api/trips/${trip.id}`).status(201).json(trip);
  });

  app.get("/api/trips", (req, res) => {
    const { errors, filters } = validateSearch(req.query);
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ errors });
    }
    return res.json(searchTrips(trips, filters));
  });

  // Existing User Story 4 endpoint; also serves newly created trips.
  app.get("/api/trips/:id", (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid trip id" });
    }

    const trip = trips.find((item) => item.id === id);
    if (!trip) {
      return res.status(404).json({ error: "Trip not found" });
    }
    return res.json(trip);
  });
  // ---- User Story 7: My trips dashboard ----

  // the only fields a driver is allowed to edit. id, driver, status and open seats
  // are left out on purpose so the request body can't overwrite them
  const EDITABLE_FIELDS = ["origin", "destination", "departure_time", "seats_total", "price", "notes"];
  app.patch("/api/trips/:id", (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Sign in to edit a trip." });
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid trip id" });
    const trip = trips.find((item) => item.id === id);
    if (!trip) return res.status(404).json({ error: "Trip not found" });

    const blocked = manageTripError(trip, user.id);
    if (blocked) return res.status(blocked.status).json({ error: blocked.error });

    const body = req.body;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return res.status(400).json({ error: "Send the changes as a JSON object." });
    }
    // start from the current trip, apply only the allowed changes, then validate the
    // whole thing w/ the same rules as posting (us2) so an edit can't make a bad trip
    const merged = {};
    for (const field of EDITABLE_FIELDS) {
      merged[field] = field in body ? body[field] : trip[field];
    }
    const { errors, trip: fields } = validateTrip(merged);
    if (Object.keys(errors).length > 0) return res.status(400).json({ errors });

    const acceptedRiders = countAcceptedRiders(seatRequests, trip.id);
    const seatsError = capacityError(fields.seats_total, acceptedRiders);
    if (seatsError) return res.status(400).json({ errors: { seats_total: seatsError } });

    Object.assign(trip, fields, { seats_available: fields.seats_total - acceptedRiders });
    return res.json(trip);
  });
    // cancel instead of delete so the trip, its requests and its notifications stay around
  // (riders still need to see what happened, and us11 ratings need past trips)
  app.post("/api/trips/:id/cancel", (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Sign in to cancel a trip." });
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid trip id" });
    const trip = trips.find((item) => item.id === id);
    if (!trip) return res.status(404).json({ error: "Trip not found" });

    const blocked = manageTripError(trip, user.id);
    if (blocked) return res.status(blocked.status).json({ error: blocked.error });

    trip.status = "cancelled";
    // raghav's us9 helper, tells every pending/accepted rider once
    notify.tripCancelled(trip, seatRequests);
    return res.json(trip);
  });

  // everything the dashboard needs in one call, so the page doesn't have to
  // fetch each trip's requests separately
  app.get("/api/me/trips", (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Not signed in." });

    const byDeparture = (a, b) => new Date(a.departure_time) - new Date(b.departure_time) || a.id - b.id;

    const driving = trips
      .filter((trip) => trip.driver_id === user.id)
      .sort(byDeparture)
      .map((trip) => ({
        ...trip,
        requests: seatRequests.filter((request) => request.trip_id === trip.id),
      }));

    const riding = seatRequests
      .filter((request) => request.rider_id === user.id)
      .map((request) => ({ request, trip: trips.find((trip) => trip.id === request.trip_id) }))
      .filter((item) => item.trip)
      .sort((a, b) => byDeparture(a.trip, b.trip));

    return res.json({ driving, riding });
  });
  // ---- User Story 5: Request a seat ----

  // The signed-in user's request on this trip, or null. Drives the button state.
  app.get("/api/trips/:id/seat-requests/mine", (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Not signed in." });
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid trip id" });
    if (!trips.some((trip) => trip.id === id)) return res.status(404).json({ error: "Trip not found" });
    return res.json(findRequest(seatRequests, id, user.id));
  });

  // Driver-only list of requests on their trip (for US6 / US7 to build on).
  app.get("/api/trips/:id/seat-requests", (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Not signed in." });
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid trip id" });
    const trip = trips.find((item) => item.id === id);
    if (!trip) return res.status(404).json({ error: "Trip not found" });
    if (trip.driver_id !== user.id) {
      return res.status(403).json({ error: "Only the driver can see this trip's requests." });
    }
    return res.json(seatRequests.filter((request) => request.trip_id === id));
  });

  app.post("/api/trips/:id/seat-requests", (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Sign in to request a seat." });
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid trip id" });
    const trip = trips.find((item) => item.id === id);
    if (!trip) return res.status(404).json({ error: "Trip not found" });

    const reason = seatRequestBlockReason(trip, user, seatRequests);
    if (reason) return res.status(409).json({ error: reason });

    const request = createSeatRequest(seatRequests, trip, user);
    notify.seatRequested(trip, request);
    return res.location(`/api/seat-requests/${request.id}`).status(201).json(request);
  });

  app.delete("/api/seat-requests/:id", (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Not signed in." });
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid seat request id" });
    const request = seatRequests.find((item) => item.id === id);
    // Someone else's request looks the same as a missing one.
    if (!request || request.rider_id !== user.id) {
      return res.status(404).json({ error: "Seat request not found" });
    }
    if (request.status !== "pending") {
      return res.status(409).json({ error: "Only pending requests can be withdrawn." });
    }

    withdrawSeatRequest(seatRequests, request);
    const trip = trips.find((item) => item.id === request.trip_id);
    if (trip) notify.seatRequestWithdrawn(trip, request);
    return res.status(204).end();
  });

  // ---- User Story 6: Accept or decline a seat request ----
  app.post("/api/seat-requests/:id/:decision", (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Sign in to manage seat requests." });

    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid seat request id" });
    if (!["accept", "decline"].includes(req.params.decision)) {
      return res.status(400).json({ error: "Choose accept or decline." });
    }

    const request = seatRequests.find((item) => item.id === id);
    if (!request) return res.status(404).json({ error: "Seat request not found" });

    const trip = trips.find((item) => item.id === request.trip_id);
    if (!trip) return res.status(404).json({ error: "Trip not found" });

    const blocked = manageTripError(trip, user.id);
    if (blocked) return res.status(blocked.status).json({ error: blocked.error });
    if (request.status !== "pending") {
      return res.status(409).json({ error: "Only pending requests can be accepted or declined." });
    }
    if (req.params.decision === "accept" && trip.seats_available <= 0) {
      return res.status(409).json({ error: "This trip is full." });
    }

    request.status = req.params.decision === "accept" ? "accepted" : "declined";
    if (request.status === "accepted") trip.seats_available -= 1;
    notify.seatRequestStatusChanged(trip, request);
    return res.json({ trip, request });
  });

  // ---- User Story 8: Trip group chat ----
  app.get("/api/trips/:id/chat/messages", (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Sign in to open this trip's chat." });

    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid trip id" });
    const trip = trips.find((item) => item.id === id);
    if (!trip) return res.status(404).json({ error: "Trip not found" });
    if (!canAccessTripChat(trip, seatRequests, user)) {
      return res.status(403).json({ error: "Only the driver and accepted riders can access this trip's chat." });
    }

    return res.json({ messages: listTripChatMessages(chatMessages, id) });
  });

  app.post("/api/trips/:id/chat/messages", (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Sign in to send a chat message." });

    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid trip id" });
    const trip = trips.find((item) => item.id === id);
    if (!trip) return res.status(404).json({ error: "Trip not found" });
    if (!canAccessTripChat(trip, seatRequests, user)) {
      return res.status(403).json({ error: "Only the driver and accepted riders can access this trip's chat." });
    }

    const { error, message } = validateChatMessage(req.body);
    if (error) return res.status(400).json({ error });

    const savedMessage = createTripChatMessage(chatMessages, trip, user, message);
    return res.location(`/api/trips/${id}/chat/messages/${savedMessage.id}`)
      .status(201)
      .json(savedMessage);
  });

  // ---- User Story 9: Request notifications ----
  app.get("/api/notifications", (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Not signed in." });
    return res.json(notify.listFor(user.id));
  });

  app.get("/api/notifications/unread-count", (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Not signed in." });
    return res.json({ count: notify.unreadCount(user.id) });
  });

  app.post("/api/notifications/read-all", (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Not signed in." });
    notify.markAllRead(user.id);
    return res.status(204).end();
  });

  app.post("/api/notifications/:id/read", (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Not signed in." });
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid notification id" });
    const notification = notify.markRead(user.id, id);
    if (!notification) return res.status(404).json({ error: "Notification not found" });
    return res.json(notification);
  });

  return app;
}

module.exports = { createApp };
