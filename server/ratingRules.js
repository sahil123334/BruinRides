// us11 - rules for profiles and post-trip ratings.
// plain functions w/ no express or database code so they can be unit tested directly.

const YEARS = ["1st year", "2nd year", "3rd year", "4th year", "5th year+", "Graduate"];

// everyone who actually rode: the driver plus riders the driver accepted (us6)
function tripParticipants(trip, seatRequests) {
  const riders = seatRequests
    .filter((request) => request.trip_id === trip.id && request.status === "accepted")
    .map((request) => request.rider_id);
  return [trip.driver_id, ...riders];
}
// can raterId rate rateeId for this trip? null if yes, otherwise { status, error }.
// the outsider check goes first so people who weren't on the trip learn nothing else about it
function ratingBlockReason({ trip, raterId, rateeId, seatRequests, alreadyRated, now = Date.now() }) {
  const people = tripParticipants(trip, seatRequests);
  if (!people.includes(raterId)) {
    return { status: 403, error: "Only people on this trip can leave ratings." };
  }
  if (raterId === rateeId) return { status: 400, error: "You can't rate yourself." };
  if (!people.includes(rateeId)) return { status: 400, error: "That person wasn't on this trip." };
  if (trip.status === "cancelled") return { status: 409, error: "This trip was cancelled." };
  if (new Date(trip.departure_time).getTime() > now) {
    return { status: 409, error: "You can rate this trip after it departs." };
  }
  if (alreadyRated) return { status: 409, error: "You already rated this person for this trip." };
  return null;
}
function validateRating(input) {
  const data = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const errors = {};

  if (!Number.isSafeInteger(data.ratee_id) || data.ratee_id <= 0) {
    errors.ratee_id = "Choose who you're rating.";
  }
  if (!Number.isInteger(data.stars) || data.stars < 1 || data.stars > 5) {
    errors.stars = "Choose 1 to 5 stars.";
  }
  if (data.comment != null && typeof data.comment !== "string") {
    errors.comment = "Comments must be text.";
  }
  const comment = typeof data.comment === "string" ? data.comment.trim() : "";
  if (comment.length > 500) errors.comment = "Keep comments under 500 characters.";

  if (Object.keys(errors).length > 0) return { errors };
  return { errors, rating: { ratee_id: data.ratee_id, stars: data.stars, comment } };
}
function validateProfile(input) {
  const data = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const errors = {};

  if (data.major != null && typeof data.major !== "string") errors.major = "Major must be text.";
  const major = typeof data.major === "string" ? data.major.trim() : "";
  if (major.length > 80) errors.major = "Keep your major under 80 characters.";

  const year = data.year == null ? "" : data.year;
  if (year !== "" && !YEARS.includes(year)) errors.year = "Choose a year from the list.";

  if (Object.keys(errors).length > 0) return { errors };
  return { errors, profile: { major, year } };
}
// one decimal, e.g. 4.3. null when nobody has rated the user yet
function averageRating(ratings) {
  if (ratings.length === 0) return null;
  const total = ratings.reduce((sum, rating) => sum + rating.stars, 0);
  return Math.round((total / ratings.length) * 10) / 10;
}
module.exports = { YEARS, tripParticipants, ratingBlockReason, validateRating, validateProfile, averageRating };