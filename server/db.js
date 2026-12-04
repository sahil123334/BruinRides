// The only place that knows how the database is set up. Everything else gets a
// pg Pool (or pg-mem's stand-in in tests) and runs plain SQL through it.
const fs = require("node:fs");
const path = require("node:path");

const SCHEMA = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");

async function createSchema(pool) {
  await pool.query(SCHEMA);
}

async function withTransaction(pool, action) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await action(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Keep the original error when rollback also fails.
    }
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { createSchema, withTransaction };
