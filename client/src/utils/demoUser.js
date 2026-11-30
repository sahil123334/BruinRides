// DEV ONLY: see components/DemoUserSwitcher.jsx. Remove once User Story 1 lands.
export const DEMO_USER_KEY = 'demoUserId'
const STORAGE_KEY = DEMO_USER_KEY

export function installDemoUserHeader() {
  const originalFetch = window.fetch.bind(window)
  window.fetch = (input, init = {}) => {
    let demoId = null
    try { demoId = localStorage.getItem(STORAGE_KEY) } catch { /* storage unavailable */ }
    if (!demoId) return originalFetch(input, init)
    const headers = new Headers(init.headers || {})
    headers.set('X-Demo-User-Id', demoId)
    return originalFetch(input, { ...init, headers })
  }
}
