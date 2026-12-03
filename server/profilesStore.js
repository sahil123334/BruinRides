// us11 - profile details (major, year). same two versions as the other stores:
// - createProfilesStore(pool): postgres, used by the real server
// - createMemoryProfilesStore(array): used by tests and runs without DATABASE_URL
const BLANK = { major: "", year: "" };

function createProfilesStore(pool) {
  return {
    async get(userId) {
      const { rows } = await pool.query("SELECT major, year FROM profiles WHERE user_id = $1", [userId]);
      return rows[0] || { ...BLANK };
    },
    async save(userId, { major, year }) {
      // insert the first time, update after that (one row per user)
      const { rows } = await pool.query(
        `INSERT INTO profiles (user_id, major, year) VALUES ($1, $2, $3)
         ON CONFLICT (user_id) DO UPDATE SET major = EXCLUDED.major, year = EXCLUDED.year
         RETURNING major, year`,
        [userId, major, year],
      );
      return rows[0];
    },
  };
}

function createMemoryProfilesStore(profiles) {
  const find = (userId) => profiles.find((profile) => profile.user_id === userId);
  return {
    async get(userId) {
      const profile = find(userId);
      return profile ? { major: profile.major, year: profile.year } : { ...BLANK };
    },
    async save(userId, { major, year }) {
      const existing = find(userId);
      if (existing) Object.assign(existing, { major, year });
      else profiles.push({ user_id: userId, major, year });
      return { major, year };
    },
  };
}

module.exports = { createProfilesStore, createMemoryProfilesStore };