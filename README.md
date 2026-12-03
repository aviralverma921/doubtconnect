# DoubtConnect

## Learn Together. Solve Together. Grow Together

A peer-learning platform that helps students resolve academic doubts, connect with other learners, and access AI-assisted study and campus tools.

[![Live Demo](https://img.shields.io/badge/Live_Demo-DoubtConnect-4F46E5?style=for-the-badge&logo=render&logoColor=white)](https://doubtconnect-pu9e.onrender.com)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.13-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

[Live application](https://doubtconnect-pu9e.onrender.com) · [GitHub repository](https://github.com/aviralverma921/doubtconnect)

---

## Table of contents

- [About](#about)
- [Problem](#problem)
- [Features](#features)
- [Technology](#technology)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Testing](#testing)
- [Security](#security)
- [Screenshots](#screenshots)
- [Demo video](#demo-video)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [Acknowledgements](#acknowledgements)

## About

DoubtConnect is a student-focused peer doubt-resolution and learning platform. It brings academic Q&A, student discovery, direct messaging, AI-assisted study tools, campus notice analysis, quizzes, and learning utilities into one web application.

The project addresses **P23: Peer Doubt Resolution Outside the Classroom**, originally explored as part of an INT335 Design Thinking project.

**Live demo:** [https://doubtconnect-pu9e.onrender.com](https://doubtconnect-pu9e.onrender.com)

Some features depend on external services and their corresponding environment configuration.

## Problem

Students can need academic help after lectures or outside classroom hours. Finding someone who can answer a question, keeping track of campus notices, and accessing useful study tools may involve several disconnected platforms.

DoubtConnect brings peer support and selected study workflows together so students can ask questions, help one another, discover peers, and use learning tools from one place.

## Features

### AI Study Buddy

- Gemini-powered study assistance.
- English and Hinglish response modes.
- Six study modes: hint, concept, step-by-step, example, practice, and exam preparation.
- Smart Doubt Solver and MCQ generation.
- Study support for summaries and flashcards.
- Markdown output with tables, mathematical notation, and highlighted code.

### Campus Intel — Notice2Action

- Analyze pasted notices, PDFs, and images.
- Extract key information, deadlines, and action items.
- Generate structured summaries and checklists.
- Save analyses for the user.

### Community doubt solving

- Post doubts with file or image attachments.
- Answer and edit answers, add comments, and vote on helpful answers.
- Accept answers and resolve doubts.
- Rate answers and report content.
- XP, levels, badges, streaks, and leaderboards.

### Student discovery and messaging

- Institution directory and student discovery.
- Search by name, username, and college, with optional academic filters.
- Search-visibility controls.
- Connection requests.
- One-to-one direct messaging and real-time WebSocket updates.
- Unread-conversation and archive management.

### Quizzes and assessments

- Subject, grade, and difficulty filters.
- Custom quiz creation and AI question generation.
- Timed assessments with automatic submission.
- Post-quiz analytics.

### Brain Gym and learning tools

- Cognitive mini-games and peer challenges.
- Study planner and focus timer.
- Notification centre with filtering, read status, and bulk actions.

### Guided onboarding and landing page

- 11-step onboarding tour.
- Release-aware What's New tour.
- 3D landing-page visual with reduced-motion and WebGL fallback handling.

### Authentication

- Email/password registration and login.
- Password-reset OTP flow through the configured email provider.
- GitHub OAuth and Telegram Login Widget integrations.
- Telegram account linking.

External integrations require their respective provider credentials and configuration.

## Technology

| Area | Technologies |
| --- | --- |
| Frontend | React 19, TypeScript 5.7, Vite 6 |
| Styling and motion | Tailwind CSS v4, Framer Motion |
| Icons and 3D | Lucide React, Three.js |
| Rich content | React Markdown, remark-gfm, remark-math, rehype-katex, KaTeX, highlight.js |
| Backend | Node.js (>=22.13), Express |
| Real-time | WebSocket (`ws`) |
| AI | Google Gemini via `@google/genai` |
| Email | Resend |
| Production database | PostgreSQL (`pg`) |
| Local development/testing database | SQLite (`node:sqlite`) |
| Hosting | Render Web Service and Render PostgreSQL |

## Architecture

```mermaid
flowchart TB
    User[Student] --> Client[React + TypeScript frontend]
    Client -->|HTTP API| Server[Express backend]
    Client <-->|WebSocket| Realtime[WebSocket service]

    Server --> Auth[Authentication and security]
    Server --> Features[Application routes]

    Features --> Doubts[Doubts and community]
    Features --> AI[AI Study Buddy]
    Features --> Campus[Campus Intel]
    Features --> Quizzes[Quizzes]
    Features --> Learning[Learning and gamification]
    Features --> Messaging[Messaging and notifications]

    AI --> Gemini[Google Gemini]
    Campus --> Gemini
    Quizzes --> Gemini
    Auth --> Email[Configured email provider]

    Features --> DB[Database abstraction]
    Realtime --> DB
    DB --> PostgreSQL[(PostgreSQL - production)]
    DB --> SQLite[(SQLite - local development and tests)]
```

The frontend uses HTTP APIs and WebSockets to communicate with the Node.js/Express backend. Backend routes handle application features and use the database abstraction for persistence. AI and email capabilities connect to external providers when configured.

## Getting started

### Prerequisites

- Node.js **22.13 or newer**
- npm
- Git

### 1. Clone the repository

```bash
git clone https://github.com/aviralverma921/doubtconnect.git
cd doubtconnect
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment

Create a local `.env` file using `.env.example` as a starting point.

macOS/Linux:

```bash
cp .env.example .env
```

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Review the [environment variables](#environment-variables) below and add the values required for the integrations you want to run. Do not commit `.env`.

### 4. Build the application

```bash
npm run build
```

The root build script generates release metadata, installs the client dependencies, and builds the frontend.

### 5. Start the server

```bash
npm start
```

Open [http://localhost:3000](http://localhost:3000).

### Frontend development mode

For frontend hot-module replacement, run the backend and Vite development server in separate terminals:

```bash
npm start
```

```bash
npm --prefix client run dev
```

Use the local URL printed by Vite.

## Environment variables

The following variable names were identified in the backend configuration audit. Which ones are needed depends on the environment and features being used.

| Variable | Purpose |
| --- | --- |
| `PORT` | HTTP server port; defaults to `3000` |
| `NODE_ENV` | Runtime environment |
| `APP_URL` | Public application base URL |
| `SESSION_SECRET` | Production session-signing secret; use a strong random value of at least 32 characters |
| `DATABASE_URL` | PostgreSQL connection string for production |
| `PG_SSL` | Optional PostgreSQL SSL configuration |
| `DATA_DIR` | Local data/storage directory; defaults to `./data` |
| `GEMINI_API_KEY` | Google Gemini API access |
| `GEMINI_MODEL` | Optional Gemini model override |
| `RESEND_API_KEY` | Resend API key for password-reset email delivery |
| `EMAIL_FROM` / `RESEND_FROM` | Sender identity for transactional email |
| `RESEND_TEST_SECRET` | Optional secret header for the Resend debug-test endpoint |
| `GITHUB_CLIENT_ID` | GitHub OAuth application client ID |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth application client secret |
| `GITHUB_CALLBACK_URL` | GitHub OAuth callback URL |
| `TELEGRAM_BOT_TOKEN` | Telegram bot token |
| `TELEGRAM_BOT_USERNAME` | Telegram bot username |
| `RENDER` | Render-provided deployment indicator |
| `RENDER_GIT_COMMIT` | Commit identifier supplied by Render |
| `WHATS_NEW_VERSION` | Optional What's New tour version |
| `APP_RELEASE` | Optional local release override |

**Important:** This table documents variable names found during the code audit; it is not a claim that every variable is present in `.env.example` or required for every local run. Never publish actual secret values, database URLs, API keys, OAuth secrets, or bot tokens.

## Testing

Run the automated test suite:

```bash
npm test
```

The project audit reported **145 automated checks** covering authentication, release handling, WebSockets, database workflows, community search and privacy, doubts and reputation, AI Study Buddy, Campus Intel, quizzes, messaging, notifications, and guided tours.

Build the frontend and release metadata:

```bash
npm run build
```

The repository also defines an end-to-end test command:

```bash
npm run test:e2e
```

This runs `node tests/e2e.js`. Run it in your environment and check its result before relying on it.

## Security

The code audit identified these application security measures:

- Password hashing using Node.js `crypto.scryptSync` with salt.
- HTTP-only, HMAC-signed session cookies.
- Release-based session invalidation after deployment.
- HMAC-SHA256 verification for Telegram Login Widget requests.
- Rate limits and lockout protection in authentication-related flows.
- Content Security Policy and other HTTP security headers.
- WebSocket rejection for connections associated with an outdated release.

### Protecting secrets

- Store production secrets in the hosting provider's environment settings.
- Use a strong, unique `SESSION_SECRET` in production.
- Keep `DATABASE_URL`, API keys, OAuth secrets, and bot tokens private.
- Rotate credentials if they may have been exposed.
- Do not commit `.env`, database files, backups, or private user uploads.

## Screenshots

Add genuine screenshots captured from the running application to a folder such as `docs/screenshots/`. Replace this list with image embeds when those files are added.

- Landing page and theme
- Learning dashboard and onboarding tour
- AI Study Buddy
- Campus Intel
- Community doubts and answers
- Quizzes and analytics

No screenshot assets are included in this README yet.

## Demo video

**Demo video:** _Not added yet._

When available, add a public link to a short walkthrough showing real application workflows. Do not use a placeholder or unlisted/private link as though it were a published demo.

## Roadmap

Potential future improvements (not represented as currently implemented features):

- Add a complete gallery of real application screenshots.
- Publish a concise product walkthrough.
- Gather structured feedback from students and educators.
- Continue accessibility and usability testing.
- Expand end-to-end coverage for critical user journeys.
- Continue improving performance and operational documentation.

## Contributing

Bug reports, suggestions, and pull requests are welcome.

1. Fork the repository.
2. Create a focused branch for your change.
3. Keep changes scoped and add tests where appropriate.
4. Run relevant checks:

   ```bash
   npm test
   npm run build
   ```

5. Open a pull request describing the change and the validation performed.

Do not include secrets, private student data, or production database exports in issues or pull requests.

## Acknowledgements

- The open-source communities behind React, TypeScript, Node.js, Express, Vite, PostgreSQL, and the libraries used in this project.
- Google Gemini for the configured AI capabilities.
- Render for application and database hosting.
- The INT335 Design Thinking project context that motivated the peer doubt-resolution problem.

---

**DoubtConnect — Learn Together. Solve Together. Grow Together.**

[Live Demo](https://doubtconnect-pu9e.onrender.com) · [GitHub Repository](https://github.com/aviralverma921/doubtconnect)
