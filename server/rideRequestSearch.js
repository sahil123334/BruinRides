const { validateSearch } = require("./tripSearch");

const departureDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Los_Angeles",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function validateRideRequestSearch(query) {
  // Share destination/date validation without applying trip price or seat filters.
  const { errors, filters } = validateSearch({ destination: query.destination, date: query.date });
  return { errors, filters: { destination: filters.destination, date: filters.date } };
}

function searchRideRequests(rideRequests, { destination, date }, now = Date.now()) {
  return rideRequests.filter((request) => {
    // A rider can still find a ride after their earliest departure has passed.
    return new Date(request.latest_departure).getTime() > now &&
      request.destination.toLowerCase().includes(destination.toLowerCase()) &&
      (!date || departureDay.format(new Date(request.earliest_departure)) === date);
  }).sort((a, b) => {
    return new Date(a.earliest_departure) - new Date(b.earliest_departure) || a.id - b.id;
  });
}

module.exports = { validateRideRequestSearch, searchRideRequests };
