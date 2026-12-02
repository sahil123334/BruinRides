// The only place that knows how the database is set up. Everything else gets a
// pg Pool (or pg-mem's stand-in in tests) and runs plain SQL through it.
const fs = require("node:fs");
const path = require("node:path");

const SCHEMA = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");

async function createSchema(pool) {
  await pool.query(SCHEMA);
}

module.exports = { createSchema };
