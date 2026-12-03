// us11 profile and rating routes. kept in their own file so app.js only needs one line
// to add them, which keeps merge conflicts with teammates' routes small.
const { tripParticipants, ratingBlockReason, validateRating, validateProfile, averageRating } = require("./ratingRules");

function registerRatingRoutes(app, { db, getUser, parseId }) {
  // there's no users-by-id lookup for demo users, so names come from trips they drove
  // or seats they requested (the same names everyone already sees on trip pages)
  async function nameOf(userId) {
    const trips = await db.trips.list();
    const driven = trips.find((trip) => trip.driver_id === userId);
    if (driven) return driven.driver_name;
    const [request] = await db.seatRequests.listForRider(userId);
    return request ? request.rider_name : null;
  }
  async function loadTrip(req, res) {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid trip id" });
      return null;
    }
    const trip = await db.trips.get(id);
    if (!trip) res.status(404).json({ error: "Trip not found" });
    return trip;
  }

  app.get("/api/users/:id/profile", async (req, res) => {
    const viewer = getUser(req);
    if (!viewer) return res.status(401).json({ error: "Sign in to see profiles." });
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid user id" });

    const name = id === viewer.id ? viewer.name : await nameOf(id);
    const profile = await db.profiles.get(id);
    const ratings = await db.ratings.listFor(id);
    if (!name && ratings.length === 0) return res.status(404).json({ error: "User not found" });
    // attach each of the review's trip so the page can say which ride it was about
    const reviews = await Promise.all(ratings.map(async (rating) => {
      const trip = await db.trips.get(rating.trip_id);
      return {
        id: rating.id,
        stars: rating.stars,
        comment: rating.comment,
        rater_id: rating.rater_id,
        rater_name: rating.rater_name,
        created_at: rating.created_at,
        trip: trip
          ? { id: trip.id, origin: trip.origin, destination: trip.destination, departure_time: trip.departure_time }
          : null,
      };
    }));

    return res.json({
      id,
      name: name || "UCLA Student",
      major: profile.major,
      year: profile.year,
      average_rating: averageRating(ratings),
      rating_count: ratings.length,
      reviews,
    });
  });

  app.patch("/api/me/profile", async (req, res) => {
    const user = getUser(req);
    if (!user) return res.status(401).json({ error: "Sign in to edit your profile." });
    const { errors, profile } = validateProfile(req.body);
    if (Object.keys(errors).length > 0) return res.status(400).json({ errors });
    return res.json(await db.profiles.save(user.id, profile));
  });

  // who the signed-in user can still rate on this trip. the trip page uses it to show the form
  app.get("/api/trips/:id/ratings/mine", async (req, res) => {
    const user = getUser(req);
    if (!user) return res.status(401).json({ error: "Not signed in." });
    const trip = await loadTrip(req, res);
    if (!trip) return undefined;

    const requests = await db.seatRequests.listForTrip(trip.id);
    const others = tripParticipants(trip, requests).filter((id) => id !== user.id);
    // check against anyone else on the trip: the trip-level rules (on the trip, departed,
    // not cancelled) are the same for every person
    const blocked = ratingBlockReason({
      trip, raterId: user.id, rateeId: others[0] ?? -1, seatRequests: requests, alreadyRated: false,
    });
    if (blocked || others.length === 0) {
      return res.json({ can_rate: false, reason: blocked ? blocked.error : "Nobody else rode on this trip.", people: [] });
    }

    const rated = await db.ratings.ratedBy(trip.id, user.id);
    const people = others.map((id) => {
      const request = requests.find((item) => item.rider_id === id);
      return {
        id,
        name: id === trip.driver_id ? trip.driver_name : request.rider_name,
        role: id === trip.driver_id ? "driver" : "rider",
        rated: rated.includes(id),
      };
    });
    return res.json({ can_rate: true, people });
  });

  app.post("/api/trips/:id/ratings", async (req, res) => {
    const user = getUser(req);
    if (!user) return res.status(401).json({ error: "Sign in to leave a rating." });
    const trip = await loadTrip(req, res);
    if (!trip) return undefined;

    const { errors, rating } = validateRating(req.body);
    if (Object.keys(errors).length > 0) return res.status(400).json({ errors });

    const requests = await db.seatRequests.listForTrip(trip.id);
    const alreadyRated = (await db.ratings.ratedBy(trip.id, user.id)).includes(rating.ratee_id);
    const blocked = ratingBlockReason({
      trip, raterId: user.id, rateeId: rating.ratee_id, seatRequests: requests, alreadyRated,
    });
    if (blocked) return res.status(blocked.status).json({ error: blocked.error });

    const saved = await db.ratings.create({
      trip_id: trip.id,
      rater_id: user.id,
      rater_name: user.name || "UCLA Student",
      ...rating,
    });
    //null is a duplicate slipped in between the check above and the insert
    if (!saved) return res.status(409).json({ error: "You already rated this person for this trip." });
    return res.status(201).json(saved);
  });
}
module.exports = { registerRatingRoutes };