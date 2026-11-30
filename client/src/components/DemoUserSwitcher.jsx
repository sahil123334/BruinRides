import { useState } from 'react'

// DEV ONLY, for demoing until User Story 1 (real login) lands.
// With DEMO_AUTH=1 on the server, every request is the "Demo Driver" (id 999).
// Picking a rider here sends X-Demo-User-Id so you can test seat requests and
// notifications from both sides. Remove once real authentication exists.
import { DEMO_USER_KEY as STORAGE_KEY } from '../utils/demoUser.js'

function DemoUserSwitcher() {
  const [value, setValue] = useState(() => {
    try { return localStorage.getItem(STORAGE_KEY) || '' } catch { return '' }
  })

  function change(event) {
    const next = event.target.value
    try {
      if (next) localStorage.setItem(STORAGE_KEY, next)
      else localStorage.removeItem(STORAGE_KEY)
    } catch { /* storage unavailable */ }
    setValue(next)
    window.location.reload()
  }

  return (
    <label className="demo-switcher">
      Demo user:{' '}
      <select value={value} onChange={change}>
        <option value="">Demo Driver (999)</option>
        <option value="201">Demo User 201</option>
        <option value="202">Demo User 202</option>
      </select>
    </label>
  )
}

export default DemoUserSwitcher
