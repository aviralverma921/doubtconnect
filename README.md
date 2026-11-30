# DoubtConnect: Learn Together. Solve Together. Grow Together.

Peer doubt resolution platform for **INT335 Design Thinking** (problem P23: *Peer Doubt Resolution Outside the Classroom*).

## Run it

```bash
npm install
npm start          # http://localhost:3000
```

Needs Node 18+. Open the site, choose **Try the demo**, and use the role switcher in the sidebar.

## What's in the box

- **Server** (`server.js`, Express): serves the app and stores shared state in `data/state.json` through `GET/PUT /api/state`. Includes input validation, a body-size limit, rate limiting and security headers (CSP, nosniff, frame deny).
- **App** (`public/index.html`): the full interface. It syncs through the server every 4 seconds, so a student on one device and a helper on another see the same data.

### Features
- **Student:** ask a doubt (anonymous option), keyword topic tagging, ranked helper matches, request or cancel help, chat, resolve and rate, DoubtBot, My doubts with filters, Saved, Search, Flashcards, Focus timer with 7-day chart, Study planner, Leaderboard, Profile, Notifications (pausable).
- **Helper:** availability toggle, incoming requests (accept or decline), sessions, points, levels, ratings.
- **Admin:** totals, doubts-by-subject chart, helper verification, unanswered doubts, privacy note.

### Matching formula
`score = 40% topic skill + 20% language + 15% availability + 15% rating + 10% reply speed`

### Demo workflow (all 13 steps work)
1. Continue as Demo Student → Ask a doubt: *"I don't understand binary search in C++."*
2. See tags (DSA / Binary Search / C++ / Beginner) and ranked helpers; request the top one.
3. Switch to **Aarav Mehta (demo)** → Accept → chat.
4. Switch back to the student → Mark as resolved → rate. Aarav gets +20 points.

## API
| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | liveness check |
| GET | `/api/state` | `{ v, state }`, the current shared state and version |
| PUT | `/api/state` | replace state (validated); returns `{ v }` |

## Tests
```bash
npm test           # API smoke tests (7 checks)
npm run test:e2e   # full demo workflow in a simulated browser (17 checks)
```
Manual checklist: layout on a phone-width window, dark mode, anonymous post hides the name from the helper view, a second rating attempt is blocked, pausing notifications stops new ones.

## Deploy
Any Node host works (Render, Railway, Fly.io). Build command `npm install`, start command `npm start`. Set `PORT` if the host requires it, and mount a persistent disk at `DATA_DIR` so `state.json` survives restarts.

## Honest limitations
This is a working demo build, not the full production architecture in the original brief.
- **No real accounts or passwords.** Roles are chosen on the login screen, and all clients share one state blob. Do not put real student data in it.
- **Topic tagging and DoubtBot are rule-based**, not an LLM (8 topics). Both are labelled that way in the UI.
- **Not built:** file uploads, group discussions, WebSockets (it polls every 4s), the research CSV import and the full admin pages.
- Sample people and doubts are fictional **demo data**.

## Next steps toward production
React + TypeScript frontend, PostgreSQL (schema from the brief), real auth with hashed passwords, RLS or role checks on every route, LLM integration with the current classifier as fallback, WebSocket chat.
