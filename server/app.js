const express = require("express");
const cors = require("cors");
const stubTrips = require("./stubTrips");
const { validateTrip } = require("./tripValidation");
const { validateSearch, searchTrips } = require("./tripSearch");
const { validateRideRequest } = require("./rideRequestValidation");
const { validateRideRequestSearch, searchRideRequests } = require("./rideRequestSearch");

function getCurrentUser(req) {
  // User Story 1 will supply req.user through its authentication middleware.
  if (req.user) return req.user;

  // Opt-in local demo only. Never use this as production authentication.
  if (process.env.NODE_ENV !== "production" && process.env.DEMO_AUTH === "1") {
    return { id: 999, name: "Demo Driver" };
  }
  return null;
}

function createApp({ trips = stubTrips, rideRequests = [], currentUser = getCurrentUser } = {}) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "16kb" }));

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

  return app;
}

module.exports = { createApp };
