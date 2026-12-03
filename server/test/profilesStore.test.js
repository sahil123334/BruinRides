const test = require("node:test");
const assert = require("node:assert/strict");
const { newDb } = require("pg-mem");
const { createSchema } = require("../db");
const { createProfilesStore, createMemoryProfilesStore } = require("../profilesStore");
// us11 same tests for both versions of the profiles store (postgres via pg-mem, and also memory),
// following the team's pattern in tripsStore.test.js
const STORES = {
  postgres: async () => {
    const { Pool } = newDb().adapters.createPg();
    const pool = new Pool();
    await createSchema(pool);
    return createProfilesStore(pool);
  },
  memory: async () => createMemoryProfilesStore([]),
};
for (const [kind, freshStore] of Object.entries(STORES)) {
  test(`profiles (${kind}): a user with no saved profile gets blank major and year`, async () => {
    const profiles = await freshStore();
    assert.deepEqual(await profiles.get(101), { major: "", year: "" });
  });

  test(`profiles (${kind}): saving a profile returns it and it can be read back`, async () => {
    const profiles = await freshStore();
    const saved = await profiles.save(101, { major: "Computer Science", year: "2nd year" });
    assert.deepEqual(saved, { major: "Computer Science", year: "2nd year" });
    assert.deepEqual(await profiles.get(101), saved);
  });

  test(`profiles (${kind}): saving again replaces the old profile instead of adding a second one`, async () => {
    const profiles = await freshStore();
    await profiles.save(101, { major: "Biology", year: "1st year" });
    await profiles.save(101, { major: "Neuroscience", year: "2nd year" });
    assert.deepEqual(await profiles.get(101), { major: "Neuroscience", year: "2nd year" });
  });

  test(`profiles (${kind}): profiles are kept per user`, async () => {
    const profiles = await freshStore();
    await profiles.save(101, { major: "Math", year: "3rd year" });
    await profiles.save(202, { major: "English", year: "Graduate" });
    assert.deepEqual(await profiles.get(101), { major: "Math", year: "3rd year" });
    assert.deepEqual(await profiles.get(202), { major: "English", year: "Graduate" });
  });
}