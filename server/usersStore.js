// SQL for the users table. Routes call these functions instead of writing SQL.
const COLUMNS = "id, email, name, picture";

function createUsersStore(pool) {
  async function one(sql, params) {
    const { rows } = await pool.query(sql, params);
    return rows[0] || null;
  }

  return {
    create({ googleId, email, name, picture }) {
      return one(
        `INSERT INTO users (google_id, email, name, picture) VALUES ($1, $2, $3, $4) RETURNING ${COLUMNS}`,
        [googleId, email, name, picture],
      );
    },
    findByGoogleId(googleId) {
      return one(`SELECT ${COLUMNS} FROM users WHERE google_id = $1`, [googleId]);
    },
    findById(id) {
      return one(`SELECT ${COLUMNS} FROM users WHERE id = $1`, [id]);
    },
  };
}

module.exports = { createUsersStore };
