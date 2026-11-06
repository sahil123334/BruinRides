const express = require("express");
const cors = require("cors");
const trips = require("./stubTrips");

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());

//this is to view trip details part of user story 4
app.get("/api/trips/:id", (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid trip id" });
  }

  const trip = trips.find((t) => t.id === id);
  if (!trip) {
    return res.status(404).json({ error: "Trip not found" });
  }

  res.json(trip);
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});