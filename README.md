# NEXORA — Connect Beyond Distance

**Live App:** [https://videochatapp.ai.studio/](https://videochatapp.ai.studio/)

**NEXORA** is a real-time WebRTC video communication and meeting platform modernized from the legacy `VideoChatApp` repository into a modular TypeScript full-stack application.

Built with **React 18**, **Vite**, **Tailwind CSS**, **Framer Motion**, **Node.js**, **Express**, **Socket.IO**, and **native `RTCPeerConnection`**, NEXORA supports structured meeting rooms (with optional passcodes, waiting rooms, host controls, screen sharing, and session chat) alongside one-to-one direct peer calling.

---

## Key Features

### Communication & Meeting Rooms
- **Dashboard & Workspace Navigation**: Sidebar + mobile navigation across Dashboard, Meetings, History, and Settings.
- **Instant & Secured Rooms**: Generate unique room links (`xxx-xxx-xxx`) with optional **waiting rooms** and **scrypt-hashed passcodes**.
- **Pre-Join Preparation Lobby**: Live camera preview, real-time Web Audio microphone level meter, device selectors, and graceful listen-only fallback if camera/mic permissions are denied or unavailable.
- **Full-Screen Meeting Interface**:
  - Responsive multi-participant video grid with measured name scrims and active-speaker detection (`AnalyserNode`)
  - Live WebRTC quality telemetry (`RTCPeerConnection.getStats()` RTT, packet loss, bitrate)
  - Microphone toggle, camera toggle, screen sharing (`getDisplayMedia` with `replaceTrack`), fullscreen mode, and Picture-in-Picture (where supported)
  - Host controls: admit/deny waiting guests, lock/unlock room, remove participant, end meeting for all
- **Live Session Chat**: Real-time room-scoped text messaging with sender identity, timestamps, and unread count badge *(session-only in memory; cleared when the meeting ends)*.
- **Direct 1:1 Calling**: Shareable `NX-XXXX-XXXX` Call IDs with explicit signaling states (`ringing`, `accepted`, `rejected`, `cancelled`, `busy`, `timeout`, `ended`), incoming call modal, and clean media teardown without page reloads.

### Engineering & Security
- **Server-Signed Session Tokens**: Ephemeral HMAC-SHA256 tokens (`POST /api/auth/session`) prevent client-forged caller IDs or sender spoofing.
- **Authorized Signaling Relay**: `webrtc:offer`, `webrtc:answer`, and `webrtc:ice-candidate` events are validated and relayed **only** between verified peers of an active call or shared room.
- **Strict Input Validation & Rate Limiting**: Zod schemas on REST and Socket.IO events, Helmet security headers, Express rate limiting, and per-socket sliding-window rate limits.
- **Configurable STUN / TURN**: Loaded from server-side environment variables and served to authenticated clients via `GET /api/ice-config`.

---

## Technology Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18, TypeScript, Vite 6, Tailwind CSS v4, React Router, Framer Motion, Lucide Icons |
| **WebRTC Engine** | Native `RTCPeerConnection`, Polite/Impolite glare handling, Trickle ICE buffering, `getStats()` |
| **Backend** | Node.js 22, Express 4, Socket.IO 4, TypeScript, Helmet, CORS, Express Rate Limit, Zod |
| **Testing** | Vitest, React Testing Library, JSDOM, Supertest, `socket.io-client` |

---

## Architecture Diagram

```mermaid
flowchart TB
  subgraph Client["Client (React 18 + Vite + Native WebRTC)"]
    UI["Dashboard / Pre-Join / Meeting Room / Chat"]
    Ctx["NexoraContext & Socket Client"]
    Engine["PeerEngine (RTCPeerConnection + ICE Buffer + getStats)"]
    Media["useMediaDevices (Camera / Mic / Screen Share)"]
  end

  subgraph Server["Backend (Node.js + Express + Socket.IO)"]
    API["REST API (/api/auth/session, /api/ice-config, /api/rooms)"]
    Auth["HMAC Session Auth + Zod Validation + Rate Limiter"]
    Socket["Socket.IO Signaling Gateway"]
    RoomSvc["RoomService (Waiting Room, Locks, Session Chat)"]
    CallSvc["CallService (1:1 State Machine, Busy & Timeout)"]
    IceSvc["IceService (STUN / TURN Env Config)"]
  end

  Peer["Remote Peer Browser"]

  UI --> Ctx
  UI --> Engine
  Media --> Engine
  Ctx -- "HTTPS + Bearer Token" --> API
  API --> Auth
  API --> IceSvc
  API --> RoomSvc
  Ctx <-- "Authenticated WebSocket (Signaling & Chat)" --> Socket
  Socket --> Auth
  Socket --> RoomSvc
  Socket --> CallSvc
  Engine <-- "Encrypted SRTP Media + ICE (STUN / TURN)" --> Peer
```

---

## Application Screenshots

> **Capture Note**: Headless Chromium / Playwright binaries are not installed in this container environment, so live browser screenshots are not bundled yet. See [`docs/screenshots/README.md`](docs/screenshots/README.md) for the exact Playwright capture checklist and commands to populate `docs/screenshots/` locally.

| View | Planned Path | Status |
|---|---|---|
| Dashboard | `docs/screenshots/dashboard.png` | Pending local browser capture |
| Meeting Interface | `docs/screenshots/meeting-room.png` | Pending local browser capture |
| Incoming Call Modal | `docs/screenshots/incoming-call.png` | Pending local browser capture |
| Live Chat Panel | `docs/screenshots/chat-panel.png` | Pending local browser capture |
| Mobile Layout | `docs/screenshots/mobile-view.png` | Pending local browser capture |

---

## Project Directory Structure

```text
.
├── backend/
│   ├── src/
│   │   ├── config/env.ts                 # Environment & ICE configuration loader
│   │   ├── middleware/security.ts        # Helmet, strict CORS, rate limiting, Bearer auth
│   │   ├── middleware/validation.ts      # Zod schemas for REST & Socket.IO events
│   │   ├── routes/api.ts                 # REST endpoints (/health, /auth, /ice-config, /rooms)
│   │   ├── services/callService.ts       # 1:1 call state machine & authorization
│   │   ├── services/iceService.ts        # STUN/TURN server builder
│   │   ├── services/roomService.ts       # Rooms, waiting room, host actions, session chat
│   │   ├── services/tokenService.ts      # HMAC-SHA256 session tokens & scrypt passcodes
│   │   ├── socket/registerHandlers.ts    # Authenticated Socket.IO signaling handlers
│   │   ├── types/signaling.ts            # Shared backend types
│   │   ├── app.ts                        # Express + Socket.IO factory
│   │   └── server.ts                     # Entry point (Vite dev middleware or static dist)
│   └── tests/
│       └── signaling.integration.test.ts # REST + dual-socket signaling integration tests
├── client/
│   ├── public/                           # Favicon and manifest
│   ├── src/
│   │   ├── components/                   # AppShell, VideoTile, Modals, Chat & People panels
│   │   ├── context/NexoraContext.tsx     # Session, socket, direct call state machine
│   │   ├── hooks/                        # useMediaDevices, useAudioLevel
│   │   ├── pages/                        # Dashboard, Meetings, History, Settings, MeetingRoom
│   │   ├── services/                     # api.ts, storage.ts
│   │   ├── styles/index.css              # Tailwind v4 dark theme tokens
│   │   ├── types/nexora.ts               # Client interfaces
│   │   ├── utils/formatters.ts           # Durations, room code parser, clipboard
│   │   ├── webrtc/PeerEngine.ts          # Native WebRTC engine with glare & ICE handling
│   │   ├── App.tsx                       # Router & global call overlays
│   │   └── main.tsx                      # React 18 entry point
│   ├── index.html
│   └── vite.config.ts
├── docs/screenshots/README.md            # Screenshot capture guide
├── .env.example                          # Documented environment variables
├── package.json                          # Workspace root scripts
├── vitest.config.ts                      # Unified client & backend test config
└── README.md
```

---

## Installation & Development Setup

### Prerequisites
- **Node.js 22+** and **npm**

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` (or configure secrets in your hosting environment):
```bash
cp .env.example .env
```

| Variable | Description | Default |
|---|---|---|
| `PORT` | HTTP and WebSocket port | `3000` |
| `NODE_ENV` | `development` or `production` | `development` |
| `CORS_ORIGIN` | Comma-separated allowed origins (leave empty for same-origin/dev localhost) | `""` |
| `SESSION_SECRET` | HMAC key for session tokens (auto-generated ephemerally in memory if unset) | Ephemeral random 32 bytes |
| `RATE_LIMIT_WINDOW_MS` | API rate-limit window (ms) | `60000` |
| `RATE_LIMIT_MAX` | Max API requests per window per IP | `120` |
| `STUN_URLS` | Comma-separated STUN server URIs | `stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302` |
| `TURN_URL` | Optional TURN/TURNS URI(s) for restrictive NAT traversal | `""` |
| `TURN_USERNAME` | Optional TURN username | `""` |
| `TURN_CREDENTIAL` | Optional TURN credential | `""` |
| `VITE_SOCKET_URL` | Optional explicit Socket.IO URL (defaults to same origin) | `""` |

### 3. Run in Development
```bash
npm run dev
```
Starts the Express + Socket.IO server on `http://0.0.0.0:3000` with Vite middleware.

### 4. Build & Run in Production
```bash
npm run build
npm start
```

### 5. Run Tests & Typechecking
```bash
npm test
npm run lint
```

---

## STUN / TURN & Scaling Architecture

- **Why STUN alone is not enough**: STUN resolves public reflexive IP/port mappings for peers behind standard cone NATs, but symmetric NATs and strict corporate/mobile firewalls block direct peer-to-peer UDP hole punching. Production deployments require a **TURN relay server** (e.g., `coturn` or a managed TURN provider) configured via `TURN_URL`, `TURN_USERNAME`, and `TURN_CREDENTIAL`.
- **1:1 vs. Multi-Participant Scaling**: NEXORA uses direct peer-to-peer WebRTC (`RTCPeerConnection`) for 1:1 calls and small rooms (up to ~4 participants). For larger multi-party rooms, full-mesh peer connections saturate client uplink bandwidth (`O(N²)` streams); migrating the media plane to an **SFU** such as **LiveKit** or **mediasoup** is the recommended architectural next step.

---

## Security Considerations

- **Session Identity**: Clients receive an HMAC-SHA256 signed session token (`POST /api/auth/session`) stored in memory; Socket.IO connections require this token in `handshake.auth.token` and derive `userId` server-side rather than trusting client-supplied IDs.
- **Signaling Authorization**: SDP offers/answers and ICE candidates are relayed only when both endpoints are verified participants of the same active call or room.
- **Room Passcodes**: Optional room passcodes are salted and hashed with `crypto.scryptSync` and compared with `crypto.timingSafeEqual`.
- **Production Checklist**:
  1. Deploy behind HTTPS/TLS (required for `getUserMedia` and `getDisplayMedia` across non-localhost origins).
  2. Set a persistent high-entropy `SESSION_SECRET` and explicit `CORS_ORIGIN`.
  3. Enable strict `Content-Security-Policy` and `X-Frame-Options` if the app does not need to run inside an embedded iframe.
  4. Use ephemeral time-limited TURN REST credentials (coturn `use-auth-secret`) for internet-scale production deployments.

---

## Known Limitations & Roadmap

- **In-Memory Server State**: Active rooms, waiting room queues, and session chat live in server memory and reset on server restart; browser call history is stored locally in `localStorage`.
- **Mesh Topology Limit**: Rooms use peer-to-peer mesh rather than an SFU, best suited for 2–4 participants.
- **Roadmap**: Persistent database backing (PostgreSQL/Redis) for scheduled rooms and chat history, SFU integration (LiveKit/mediasoup) for large rooms, and automated Playwright E2E visual regression suite in CI.

---

## Contributing & License

Contributions are welcome via feature branches and pull requests with accompanying Vitest tests.

Licensed under the **MIT License**.
