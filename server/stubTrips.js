// temporary fake data for now until its replaced with a postgressql query once schema lands
const trips = [
  {
    id: 1,
    driver_id: 101,
    driver_name: "Jordan Lee",
    origin: "UCLA (De Neve Turnaround)",
    destination: "LAX Terminal 4",
    departure_time: "2026-11-25T14:30:00-08:00",
    seats_total: 4,
    seats_available: 2,
    price: 15,
    notes: "Room for one big suitcase each. Leaving on time!",
  },
  {
    id: 2,
    driver_id: 102,
    driver_name: "Sahil Reddy",
    origin: "UCLA (Hilgard & Westholme)",
    destination: "Union Station",
    departure_time: "2026-11-26T09:00:00-08:00",
    seats_total: 3,
    seats_available: 3,
    price: 10,
    notes: "",
  },
];
module.exports = trips;