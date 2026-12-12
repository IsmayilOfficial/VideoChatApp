# NEXORA Screenshots Capture Guide

Browser binaries (Chromium / Playwright) are not installed in the container environment, so screenshots were not fabricated.

To capture actual application screenshots locally after starting `npm run dev`:

1. Install Playwright browsers if not already present:
   ```bash
   npx playwright install chromium
   ```
2. Open two browser sessions (e.g., standard window + incognito window) at `http://localhost:3000`:
   - `dashboard.png`: Capture the main NEXORA dashboard at `1440x900`.
   - `incoming-call.png`: Initiate a direct call from Browser A to Browser B's `NX-XXXX-XXXX` ID and capture the incoming call modal on Browser B.
   - `meeting-room.png`: Create a meeting room in Browser A, join with Browser B, and capture the dual-video meeting grid.
   - `chat-panel.png`: Open the **Chat** side panel inside an active meeting room and send sample messages.
   - `mobile-view.png`: Resize viewport to `390x844` and capture the responsive mobile meeting/dashboard view.
