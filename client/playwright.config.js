import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:5174',
    timezoneId: 'America/Los_Angeles',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // DATABASE_URL is blanked so browser tests never write to Supabase; they use
  // DEMO_AUTH and fake the Google login instead.
  webServer: [
    { command: 'node index.js', cwd: '../server', port: 3001, env: { DEMO_AUTH: '1', NODE_ENV: 'test', DATABASE_URL: '' } },
    {
      command: 'npm run dev -- --host 127.0.0.1 --port 5174 --strictPort',
      port: 5174,
      // Placeholder so the sign-in button renders; e2e/login.spec.js fakes Google.
      env: { VITE_GOOGLE_CLIENT_ID: 'e2e-test-client-id' },
    },
  ],
})
