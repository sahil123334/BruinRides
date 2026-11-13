const departureDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Los_Angeles",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function validateSearch(query) {
  const errors = {};
  const destination = typeof query.destination === "string" ? query.destination.trim() : "";
  const date = typeof query.date === "string" ? query.date : "";

  if ((query.destination !== undefined && typeof query.destination !== "string") || destination.length > 120) {
    errors.destination = "Enter a destination up to 120 characters.";
  }

  const parsedDate = new Date(`${date}T00:00:00Z`);
  if ((query.date !== undefined && typeof query.date !== "string") ||
      (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsedDate.getTime()) ||
        parsedDate.toISOString().slice(0, 10) !== date))) {
    errors.date = "Enter a valid date in YYYY-MM-DD format.";
  }

  let maxPrice;
  if (query.max_price !== undefined && query.max_price !== "") {
    if (typeof query.max_price !== "string" || !/^\d+(\.\d{1,2})?$/.test(query.max_price) ||
        Number(query.max_price) > 100) {
      errors.max_price = "Enter a maximum price from 0 to 100 with up to 2 decimal places.";
    } else {
      maxPrice = Number(query.max_price);
    }
  }

  let minSeats = 1;
  if (query.min_seats !== undefined && query.min_seats !== "") {
    if (typeof query.min_seats !== "string" || !/^[1-7]$/.test(query.min_seats)) {
      errors.min_seats = "Enter a minimum seat count from 1 to 7.";
    } else {
      minSeats = Number(query.min_seats);
    }
  }

  const sort = query.sort === undefined || query.sort === "" ? "departure" : query.sort;
  if (!["departure", "price_asc", "price_desc"].includes(sort)) {
    errors.sort = "Choose earliest departure, lowest price, or highest price.";
  }

  return { errors, filters: { destination, date, maxPrice, minSeats, sort } };
}

function searchTrips(trips, { destination, date, maxPrice, minSeats = 1, sort = "departure" }, now = Date.now()) {
  return trips.filter((trip) => {
    const departure = new Date(trip.departure_time);
    return departure.getTime() > now && trip.seats_available >= minSeats &&
      trip.status !== "cancelled" &&
      trip.destination.toLowerCase().includes(destination.toLowerCase()) &&
      (!date || departureDay.format(departure) === date) &&
      (maxPrice === undefined || trip.price <= maxPrice);
  }).sort((a, b) => {
    if ((sort === "price_asc" || sort === "price_desc") && a.price !== b.price) {
      return sort === "price_asc" ? a.price - b.price : b.price - a.price;
    }
    return new Date(a.departure_time) - new Date(b.departure_time) || a.id - b.id;
  });
}

module.exports = { validateSearch, searchTrips };
