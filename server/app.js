const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");
const stubTrips = require("./stubTrips");
const { validateTrip } = require("./tripValidation");
const { validateSearch, searchTrips } = require("./tripSearch");
const { validateRideRequest } = require("./rideRequestValidation");
const { validateRideRequestSearch, searchRideRequests } = require("./rideRequestSearch");
const { seatRequestBlockReason } = require("./seatRequests");
const { createNotifier } = require("./notifications");
const { countAcceptedRiders, capacityError, manageTripError } = require("./tripManagement");
const { canAccessTripChat, validateChatMessage } = require("./tripChat");
const { createMemoryTripsStore } = require("./tripsStore");
const { createMemoryRideRequestsStore } = require("./rideRequestsStore");
const { createMemorySeatRequestsStore } = require("./seatRequestsStore");
const { createMemoryNotificationsStore } = require("./notificationsStore");
const { createMemoryChatMessagesStore } = require("./chatMessagesStore");
const { createMemoryProfilesStore } = require("./profilesStore");
const { createMemoryRatingsStore } = require("./ratingsStore");
const { createMemoryHiddenTripsStore } = require("./hiddenTripsStore");
const { registerRatingRoutes } = require("./ratingRoutes");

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
  profiles = [],
  ratings = [],
  hiddenTrips = [],
  stores = {},
  currentUser = getCurrentUser,
  auth,
  users,
} = {}) {
  const app = express();
  // Where data is saved. index.js passes Postgres stores; tests pass arrays,
  // which get wrapped in the in-memory stores (same functions, see *Store.js).
  const db = {
    trips: stores.trips || createMemoryTripsStore(trips),
    rideRequests: stores.rideRequests || createMemoryRideRequestsStore(rideRequests),
    seatRequests: stores.seatRequests || createMemorySeatRequestsStore(seatRequests),
    notifications: stores.notifications || createMemoryNotificationsStore(notifications),
    chatMessages: stores.chatMessages || createMemoryChatMessagesStore(chatMessages),
    profiles: stores.profiles || createMemoryProfilesStore(profiles),
    ratings: stores.ratings || createMemoryRatingsStore(ratings),
    hiddenTrips: stores.hiddenTrips || createMemoryHiddenTripsStore(hiddenTrips),
  };
  const transaction = stores.transaction || ((action) => action(null));
  const notify = createNotifier(db.notifications);
  app.locals.notify = notify;
  app.use(cors());
  app.use(express.json({ limit: "16kb" }));
  app.use(cookieParser());


  const SESSION_COOKIE = "bruinrides_session";
  const SESSION_DAYS = 7;
  const cookieOptions = {
    httpOnly: true, // page scripts can't read it, so XSS can't steal the session
    sameSite: "lax", // not sent on cross-site POSTs (basic CSRF protection)
    secure: process.env.NODE_ENV === "production", // HTTPS only once deployed
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
    path: "/",
  };

  // The cookie holds the Google account id, not the users-table row id. A row
  // id means different people in different databases, so an old cookie from a
  // teammate's local users could sign them in as someone else in Supabase.
  async function userFromSession(req) {
    let googleId;
    try {
      ({ googleId } = jwt.verify(req.cookies[SESSION_COOKIE], auth.jwtSecret));
    } catch {
      return null; // missing, expired or tampered
    }
    if (typeof googleId !== "string") return null; // old row-id cookie
    return users.findByGoogleId(googleId);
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
    const user =
      (await users.findByGoogleId(payload.sub)) ||
      (await users.create({
        googleId: payload.sub,
        email: payload.email,
        name: payload.name,
        picture: payload.picture,
      }));
    res.cookie(SESSION_COOKIE, jwt.sign({ googleId: payload.sub }, auth.jwtSecret, { expiresIn: `${SESSION_DAYS}d` }), cookieOptions);
    return res.json({ user });
  });

  app.get("/api/auth/me", async (req, res) => {
    const user = await userFromSession(req);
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
    app.use(async (req, res, next) => {
      const user = await userFromSession(req);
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

  app.post("/api/ride-requests", async (req, res) => {
    const user = currentUser(req);
    if (!user || !Number.isSafeInteger(user.id) || user.id <= 0) {
      return res.status(401).json({ error: "Sign in to post a ride request." });
    }

    const { errors, request: fields } = validateRideRequest(req.body);
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ errors });
    }

    const request = await db.rideRequests.create({ rider_id: user.id, ...fields });
    return res.location(`/api/ride-requests/${request.id}`).status(201).json(request);
  });

  app.get("/api/ride-requests", async (req, res) => {
    const { errors, filters } = validateRideRequestSearch(req.query);
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ errors });
    }
    return res.json(searchRideRequests(await db.rideRequests.list(), filters));
  });

  app.get("/api/ride-requests/:id", async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid ride request id" });
    }

    const request = await db.rideRequests.get(id);
    if (!request) {
      return res.status(404).json({ error: "Ride request not found" });
    }
    return res.json(request);
  });

  app.post("/api/trips", async (req, res) => {
    const user = currentUser(req);
    if (!user || !Number.isSafeInteger(user.id) || user.id <= 0) {
      return res.status(401).json({ error: "Sign in to post a trip." });
    }

    const { errors, trip: fields } = validateTrip(req.body);
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ errors });
    }

    const trip = await db.trips.create({ driver_id: user.id, driver_name: user.name || "UCLA Driver", ...fields });
    return res.location(`/api/trips/${trip.id}`).status(201).json(trip);
  });

  app.get("/api/trips", async (req, res) => {
    const { errors, filters } = validateSearch(req.query);
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ errors });
    }
    return res.json(searchTrips(await db.trips.list(), filters));
  });

  // Existing User Story 4 endpoint; also serves newly created trips.
  app.get("/api/trips/:id", async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid trip id" });
    }

    const trip = await db.trips.get(id);
    if (!trip) {
      return res.status(404).json({ error: "Trip not found" });
    }
    return res.json(trip);
  });

  // Only signed-in viewers can see who has a confirmed seat. Pending and
  // declined requests stay private to the driver and requester.
  app.get("/api/trips/:id/participants", async (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Sign in to see trip participants." });

    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid trip id" });
    const trip = await db.trips.get(id);
    if (!trip) return res.status(404).json({ error: "Trip not found" });

    const requests = await db.seatRequests.listForTrip(id);
    const participants = [
      { id: trip.driver_id, name: trip.driver_name, role: "driver" },
      ...requests
        .filter((request) => request.status === "accepted" && request.rider_id !== trip.driver_id)
        .map((request) => ({ id: request.rider_id, name: request.rider_name, role: "rider" })),
    ];
    return res.json({ participants });
  });

  // ---- User Story 7: My trips dashboard ----

  // the only fields a driver is allowed to edit. id, driver, status and open seats
  // are left out on purpose so the request body can't overwrite them
  const EDITABLE_FIELDS = ["origin", "destination", "departure_time", "seats_total", "price", "notes"];
  app.patch("/api/trips/:id", async (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Sign in to edit a trip." });
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid trip id" });
    const trip = await db.trips.get(id);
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

    const acceptedRiders = countAcceptedRiders(await db.seatRequests.listForTrip(trip.id), trip.id);
    const seatsError = capacityError(fields.seats_total, acceptedRiders);
    if (seatsError) return res.status(400).json({ errors: { seats_total: seatsError } });

    const updated = await db.trips.update(id, { ...fields, seats_available: fields.seats_total - acceptedRiders });
    return res.json(updated);
  });
    // cancel instead of delete so the trip, its requests and its notifications stay around
  // (riders still need to see what happened, and us11 ratings need past trips)
  app.post("/api/trips/:id/cancel", async (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Sign in to cancel a trip." });
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid trip id" });
    const trip = await db.trips.get(id);
    if (!trip) return res.status(404).json({ error: "Trip not found" });

    const blocked = manageTripError(trip, user.id);
    if (blocked) return res.status(blocked.status).json({ error: blocked.error });

    const cancelled = await db.trips.cancel(id);
    // raghav's us9 helper, tells every pending/accepted rider once
    await Promise.all(notify.tripCancelled(cancelled, await db.seatRequests.listForTrip(id)));
    return res.json(cancelled);
  });

  // everything the dashboard needs in one call, so the page doesn't have to
  // fetch each trip's requests separately
  app.get("/api/me/trips", async (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Not signed in." });

    const byDeparture = (a, b) => new Date(a.departure_time) - new Date(b.departure_time) || a.id - b.id;
    const hiddenTripIds = new Set(await db.hiddenTrips.listForUser(user.id));
    const allTrips = await db.trips.list();

    const driving = await Promise.all(
      allTrips
        .filter((trip) => trip.driver_id === user.id && !hiddenTripIds.has(trip.id))
        .sort(byDeparture)
        .map(async (trip) => ({ ...trip, requests: await db.seatRequests.listForTrip(trip.id) })),
    );

    const riding = (await db.seatRequests.listForRider(user.id))
      .map((request) => ({ request, trip: allTrips.find((trip) => trip.id === request.trip_id) }))
      .filter((item) => item.trip && !hiddenTripIds.has(item.trip.id))
      .sort((a, b) => byDeparture(a.trip, b.trip));

    return res.json({ driving, riding });
  });

  // Hide a trip from this user's dashboard without cancelling or deleting it.
  app.delete("/api/me/trips/:id", async (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Sign in to hide a trip." });

    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid trip id" });
    const trip = await db.trips.get(id);
    if (!trip) return res.status(404).json({ error: "Trip not found" });

    const isDriver = trip.driver_id === user.id;
    const request = isDriver ? null : await db.seatRequests.findForRider(id, user.id);
    if (!isDriver && !request) return res.status(404).json({ error: "Trip not found in your trips." });

    await db.hiddenTrips.hide(user.id, id);
    return res.status(204).end();
  });
  // ---- User Story 5: Request a seat ----

  // The signed-in user's request on this trip, or null. Drives the button state.
  app.get("/api/trips/:id/seat-requests/mine", async (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Not signed in." });
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid trip id" });
    if (!(await db.trips.get(id))) return res.status(404).json({ error: "Trip not found" });
    return res.json(await db.seatRequests.findForRider(id, user.id));
  });

  // Driver-only list of requests on their trip (for US6 / US7 to build on).
  app.get("/api/trips/:id/seat-requests", async (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Not signed in." });
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid trip id" });
    const trip = await db.trips.get(id);
    if (!trip) return res.status(404).json({ error: "Trip not found" });
    if (trip.driver_id !== user.id) {
      return res.status(403).json({ error: "Only the driver can see this trip's requests." });
    }
    return res.json(await db.seatRequests.listForTrip(id));
  });

  // Drivers can remove a confirmed rider before departure. The request is
  // deleted, one seat is released, and the rider is notified as one transaction.
  app.delete("/api/trips/:id/seat-requests/:requestId", async (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Sign in to manage trip participants." });

    const tripId = parseId(req.params.id);
    const requestId = parseId(req.params.requestId);
    if (!tripId || !requestId) return res.status(400).json({ error: "Invalid trip or seat request id" });

    const trip = await db.trips.get(tripId);
    if (!trip) return res.status(404).json({ error: "Trip not found" });
    const blocked = manageTripError(trip, user.id);
    if (blocked) return res.status(blocked.status).json({ error: blocked.error });

    const request = await db.seatRequests.get(requestId);
    if (!request || request.trip_id !== tripId) return res.status(404).json({ error: "Seat request not found" });
    if (request.status !== "accepted") {
      return res.status(409).json({ error: "Only a rider with a confirmed seat can be removed." });
    }

    const result = await transaction(async (queryable) => {
      const removed = await db.seatRequests.removeAccepted(requestId, tripId, queryable);
      if (!removed) return null;

      const updatedTrip = await db.trips.returnSeat(tripId, queryable);
      if (!updatedTrip) {
        const error = new Error("The accepted seat could not be released.");
        error.code = "SEAT_RELEASE_FAILED";
        throw error;
      }
      await notify.seatRequestRemoved(
        updatedTrip,
        removed,
        (notification) => db.notifications.add(notification, queryable),
      );
      return { trip: updatedTrip, request: removed };
    });

    if (!result) {
      return res.status(409).json({ error: "This rider no longer has a confirmed seat." });
    }
    return res.json(result);
  });

  app.post("/api/trips/:id/seat-requests", async (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Sign in to request a seat." });
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid trip id" });
    const trip = await db.trips.get(id);
    if (!trip) return res.status(404).json({ error: "Trip not found" });

    const reason = seatRequestBlockReason(trip, user, await db.seatRequests.listForTrip(id));
    if (reason) return res.status(409).json({ error: reason });

    let request;
    try {
      request = await db.seatRequests.create({ trip_id: trip.id, rider_id: user.id, rider_name: user.name || "UCLA Student" });
    } catch (error) {
      // Two clicks at once: the database's one-request-per-rider rule rejected the second.
      if (await db.seatRequests.findForRider(trip.id, user.id)) {
        return res.status(409).json({ error: "You already have a request on this trip." });
      }
      throw error;
    }
    await notify.seatRequested(trip, request);
    return res.location(`/api/seat-requests/${request.id}`).status(201).json(request);
  });

  app.delete("/api/seat-requests/:id", async (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Not signed in." });
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid seat request id" });
    const request = await db.seatRequests.get(id);
    // Someone else's request looks the same as a missing one.
    if (!request || request.rider_id !== user.id) {
      return res.status(404).json({ error: "Seat request not found" });
    }
    if (request.status !== "pending") {
      return res.status(409).json({ error: "Only pending requests can be withdrawn." });
    }

    await db.seatRequests.remove(id);
    const trip = await db.trips.get(request.trip_id);
    if (trip) await notify.seatRequestWithdrawn(trip, request);
    return res.status(204).end();
  });

  // ---- User Story 6: Accept or decline a seat request ----
  app.post("/api/seat-requests/:id/:decision", async (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Sign in to manage seat requests." });

    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid seat request id" });
    if (!["accept", "decline"].includes(req.params.decision)) {
      return res.status(400).json({ error: "Choose accept or decline." });
    }

    const request = await db.seatRequests.get(id);
    if (!request) return res.status(404).json({ error: "Seat request not found" });

    const trip = await db.trips.get(request.trip_id);
    if (!trip) return res.status(404).json({ error: "Trip not found" });

    const blocked = manageTripError(trip, user.id);
    if (blocked) return res.status(blocked.status).json({ error: blocked.error });
    if (request.status !== "pending") {
      return res.status(409).json({ error: "Only pending requests can be accepted or declined." });
    }
    if (req.params.decision === "accept" && trip.seats_available <= 0) {
      return res.status(409).json({ error: "This trip is full." });
    }

    // decide() only changes a pending request and takeSeat() only takes an open
    // seat, so two clicks at once can't accept twice or overbook the trip.
    const decided = await db.seatRequests.decide(id, req.params.decision === "accept" ? "accepted" : "declined");
    if (!decided) {
      return res.status(409).json({ error: "Only pending requests can be accepted or declined." });
    }
    let updatedTrip = trip;
    if (decided.status === "accepted") {
      updatedTrip = await db.trips.takeSeat(trip.id);
      if (!updatedTrip) {
        await db.seatRequests.undecide(id);
        return res.status(409).json({ error: "This trip is full." });
      }
    }
    await notify.seatRequestStatusChanged(updatedTrip, decided);
    return res.json({ trip: updatedTrip, request: decided });
  });

  // ---- User Story 8: Trip group chat ----
  app.get("/api/trips/:id/chat/messages", async (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Sign in to open this trip's chat." });

    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid trip id" });
    const trip = await db.trips.get(id);
    if (!trip) return res.status(404).json({ error: "Trip not found" });
    if (!canAccessTripChat(trip, await db.seatRequests.listForTrip(id), user)) {
      return res.status(403).json({ error: "Only the driver and accepted riders can access this trip's chat." });
    }

    return res.json({ messages: await db.chatMessages.listForTrip(id) });
  });

  app.post("/api/trips/:id/chat/messages", async (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Sign in to send a chat message." });

    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid trip id" });
    const trip = await db.trips.get(id);
    if (!trip) return res.status(404).json({ error: "Trip not found" });
    if (!canAccessTripChat(trip, await db.seatRequests.listForTrip(id), user)) {
      return res.status(403).json({ error: "Only the driver and accepted riders can access this trip's chat." });
    }

    const { error, message } = validateChatMessage(req.body);
    if (error) return res.status(400).json({ error });

    const savedMessage = await transaction(async (queryable) => {
      const saved = await db.chatMessages.create({
        trip_id: trip.id,
        sender_id: user.id,
        sender_name: user.name || "UCLA Student",
        message,
      }, queryable);
      await db.hiddenTrips.unhideOthers(trip.id, user.id, queryable);
      return saved;
    });
    return res.location(`/api/trips/${id}/chat/messages/${savedMessage.id}`)
      .status(201)
      .json(savedMessage);
  });

  // ---- User Story 9: Request notifications ----
  app.get("/api/notifications", async (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Not signed in." });
    return res.json(await notify.listFor(user.id));
  });

  app.get("/api/notifications/unread-count", async (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Not signed in." });
    return res.json({ count: await notify.unreadCount(user.id) });
  });

  app.post("/api/notifications/read-all", async (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Not signed in." });
    await notify.markAllRead(user.id);
    return res.status(204).end();
  });

  app.post("/api/notifications/:id/read", async (req, res) => {
    const user = signedInUser(currentUser, req);
    if (!user) return res.status(401).json({ error: "Not signed in." });
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid notification id" });
    const notification = await notify.markRead(user.id, id);
    if (!notification) return res.status(404).json({ error: "Notification not found" });
    return res.json(notification);
  });
   // ---- User Story 11: Profiles and ratings (routes in ratingRoutes.js) ----
  registerRatingRoutes(app, { db, getUser: (req) => signedInUser(currentUser, req), parseId });
  return app;
}

module.exports = { createApp };
