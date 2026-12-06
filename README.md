# PothSheba — পথসেবা

**Smarter Roads, Safer Bangladesh.**  
*IoT- and AI-Based Road Assistance and Hazard Warning Solution (SE231 Capstone Project)*

---

## Current Project Phase

- **Phase 1 (Completed)**: Bilingual (`বাংলা` default | `English`) frontend shell, Bangladesh-inspired civic design system, 6-role RBAC navigation structure, and SRS (`FR1–FR28`) architecture explorer.
- **Phase 2 (Completed)**: Express REST API entry point (`server.ts`), SQLite relational database schema covering all 12 SRS ERD entities (`node:sqlite`), normalized `ProblemReport` / `AIAnalysisRecord` relationship, environment configuration, schema migration runner, shared server/client validation, and `/api/health` endpoint.
- **Phase 3 (Completed)**: Salted `scrypt` password hashing, signed `HttpOnly` cookie sessions with fixation rotation and logout revocation, Citizen registration (`FR1`), credential login (`FR2`), first-admin bootstrap + Administrator user provisioning across all 6 SRS roles (`FR3`), and server-side RBAC enforcement.
- **Phase 4 (Completed)**: Problem report submission (`problem_reports` + `location_data` + `categories`), interactive Bangladesh coordinate map picker + user-triggered GPS geolocation, secure `multer` supporting evidence upload (`supporting_evidence` metadata in SQLite, files stored in `UPLOADS_DIR` with magic-byte validation and access control), ownership-scoped status tracking (`FR23`), and append-only `report_history` (`FR28`).
- **Phase 5 (Current — IoT Data Ingestion & AI-Powered Road Issue Analysis, FR11–FR13, FR15–FR17)**: Registered IoT sensor inventory (`iot_sensors`), validated payload ingestion (`POST /api/iot/ingest` -> `incoming_sensor_data`), clearly labeled simulated telemetry generator (`POST /api/iot/simulate`, always tagged `SIMULATED` and never masquerading as live physical hardware), and server-side AI problem analysis (`POST /api/ai/analyze` -> `ai_analysis_records`) using `@google/genai` (`gemini-4-hydrogen`) when `GEMINI_API_KEY` is configured on the server, or explicitly labeled `rule_based_fallback` when unavailable.
- *Live Smart Map (`FR20`), Hazard Alerts (`FR22`), and Maintenance Dispatch / Analytics (`FR24–FR27`) are scheduled for subsequent phases.*

---

## Architecture Overview

```text
├── server.ts                         # Express server + Vite middleware (dev) / dist (prod)
├── server/
│   ├── config/env.ts                 # Environment variable loader, DB, uploads & Gemini key check
│   ├── db/
│   │   ├── connection.ts             # SQLite (node:sqlite) connection + WAL & FK pragmas
│   │   ├── migrate.ts                # Transactional schema migration runner
│   │   ├── init.ts                   # CLI schema initialization entrypoint
│   │   └── migrations/
│   │       ├── 001_initial_srs_schema.sql  # All 12 SRS ERD tables
│   │       └── 002_seed_categories.sql     # Standard SRS road-problem categories
│   ├── security/
│   │   ├── password.ts               # Salted scrypt hashing & timing-safe verification
│   │   ├── session.ts                # HMAC-SHA256 HttpOnly session cookies & revocation
│   │   └── uploadStorage.ts          # Magic-byte validation & path-confined evidence storage
│   ├── middleware/authMiddleware.ts  # requireAuth, requireRoles, CSRF origin/header checks
│   ├── validation/validators.ts      # Server-side validation wrapper
│   ├── services/                     # systemService, authService, reportService, iotService, aiAnalysisService
│   ├── controllers/                  # health, foundation, auth, admin, report, iot, ai controllers
│   ├── routes/                       # health, foundation, auth, admin, rbac, report, iot, ai routers
│   └── tests/                        # foundation, auth, reports, iotAi test suites
├── shared/
│   ├── categories.ts                 # Bilingual standard category labels
│   └── validation.ts                 # Isomorphic validation (coordinates, reports, evidence, auth, IoT)
└── src/
    ├── services/apiClient.ts         # Typed credentialed REST API client (JSON & FormData)
    ├── components/maps/              # BangladeshLocationPicker.tsx
    ├── components/pages/             # AuthPortalPage, AdminGovernancePage, ReportIssuePage, TrackReportsPage, IotIngestionPage
    ├── data/seedShellData.ts         # Clearly labeled frontend demo preview records
    ├── types/domain.ts               # Normalized 12-entity SRS domain types
    └── ...                           # Bilingual UI shell, RBAC utilities & components
```

---

## Environment Variables

Copy `.env.example` to `.env` when running locally and configure as needed:

| Variable | Description | Default |
| :--- | :--- | :--- |
| `PORT` | HTTP server port (Express + Vite) | `3000` |
| `NODE_ENV` | Runtime mode (`development` or `production`) | `development` |
| `DATABASE_PATH` | SQLite database file path inside the workspace (or `:memory:` for tests) | `./data/pothsheba.sqlite` |
| `UPLOADS_DIR` | Filesystem directory inside the workspace for supporting evidence files | `./data/uploads` |
| `SESSION_SECRET` | HMAC-SHA256 key (`>= 16` chars) used to sign `pothsheba_sid` cookies | Random per-process key |
| `GEMINI_API_KEY` | Optional server-side Gemini API key (`gemini-4-hydrogen`). Never exposed to browser; if omitted or upstream fails, PothSheba executes a clearly labeled `rule_based_fallback`. | — |
| `APP_URL` | Hosted application URL | — |

---

## Setup, Initialization & Run Commands

1. **Install dependencies** (Node.js `>= 22.18` required for built-in `node:sqlite`):
   ```bash
   npm install
   ```

2. **Initialize the SQLite database schema (12 SRS ERD tables)**:
   ```bash
   npm run db:init
   ```

3. **Run unit & integration tests (RBAC, validation, DB schema, auth/sessions, reporting, evidence, IoT & AI analysis)**:
   ```bash
   npm test
   ```

4. **Start the development server (Express API + Vite frontend on port 3000)**:
   ```bash
   npm run dev
   ```

5. **Build and run in production mode**:
   ```bash
   npm run build
   npm start
   ```

---

## Implemented API Endpoints

- `GET /api/health` — Verifies server availability, live SQLite query execution, `PRAGMA foreign_keys`, and presence of all 12 SRS tables.
- `GET /api/foundation/schema` — Inspects the live SQLite schema columns for all 12 ERD tables.
- `POST /api/foundation/validate/coordinates` — Validates geographic coordinates (`latitude`, `longitude`, optional Bangladesh bounds).
- `POST /api/foundation/validate/report` — Validates report fields (`title`, `description`, `category_id`, `address`, `area_name`, Bangladesh coordinates).
- `GET /api/auth/bootstrap-status` — Reports whether the initial Administrator account still needs one-time setup.
- `GET /api/auth/session` — Non-failing session check (`200 { authenticated, user }`) used on initial page load.
- `POST /api/auth/bootstrap-admin` — Creates the initial Administrator account once (locked with `409` afterwards).
- `POST /api/auth/signup` — Registers a Citizen (`FR1`) with salted `scrypt` password hashing and `HttpOnly` session cookie.
- `POST /api/auth/login` — Authenticates credentials (`FR2`), rotates session ID, and sets `HttpOnly` session cookie.
- `POST /api/auth/logout` — Revokes the current session server-side and clears the session cookie.
- `GET /api/auth/me` — Returns the authenticated user profile (`401` if unauthenticated).
- `GET/POST/PATCH /api/admin/users` — Administrator-only (`FR3`) directory, stakeholder account creation across all 6 SRS roles, and role/status updates.
- `GET /api/rbac/{citizen,municipal-authority,maintenance-team,traffic-safety,iot-data-team,administrator}` — Server-side role verification endpoints for all 6 SRS roles.
- `GET /api/categories` — Lists seeded SRS road problem categories.
- `POST /api/reports` — Submits a validated road problem report (`FR4`, `FR5`, `FR6`, `FR8`, `FR13`) with Bangladesh coordinates and up to 3 evidence files (`JPG`, `PNG`, `WEBP`, `PDF`).
- `GET /api/reports` — Lists reports scoped by role and ownership (`FR23`), with optional search filter (`?q=`).
- `GET /api/reports/:reportId` — Returns full report details, evidence metadata, and chronological `ReportHistory` (`FR23`, `FR28`).
- `POST /api/reports/:reportId/evidence` — Attaches additional validated supporting evidence to an accessible report (up to 3 total files).
- `GET /api/reports/:reportId/evidence/:evidenceId` — Serves authorized supporting evidence files from confined storage with `X-Content-Type-Options: nosniff`.
- `PATCH /api/reports/:reportId/status` — Records an authoritative status transition and appends an immutable `ReportHistory` entry (`FR28`, Municipal Authority & Administrator only).
- `GET /api/iot/sensors` — Lists registered `iot_sensors` with location metadata and latest ingested reading (`iot_data_team`, `administrator`, `municipal_authority`, `traffic_safety`).
- `POST /api/iot/sensors` — Registers a sensor (`FR11`) in `iot_sensors` + `location_data` (`iot_data_team`, `administrator`).
- `PATCH /api/iot/sensors/:sensorId` — Updates sensor operational status (`online`, `intermittent`, `offline`).
- `POST /api/iot/sensors/seed-simulated` — Seeds 3 clearly labeled `simulated_iot` Dhaka demo sensors idempotently.
- `GET /api/iot/readings` — Lists validated readings from `incoming_sensor_data` with explicit `telemetry_origin` (`SIMULATED`, `PHYSICAL_IOT`, `EXTERNAL_API`).
- `POST /api/iot/ingest` — Validates incoming telemetry payloads (`FR11–FR13`), checks registered/non-offline sensor & source classification, rejects duplicate submissions (`409`), and stores in `incoming_sensor_data`.
- `POST /api/iot/simulate` — Generates realistic simulated road telemetry strictly for active `simulated_iot` sensors (always flagged `is_simulated: true` / `SIMULATED`).
- `GET /api/ai/status` — Reports whether server-side `GEMINI_API_KEY` is configured (`model: 'gemini-4-hydrogen'`) without leaking secrets.
- `GET /api/ai/report-candidates` — Lists non-PII `ProblemReport` summaries eligible for triage analysis.
- `GET /api/ai/analyses` — Lists persisted `AIAnalysisRecord` triage outputs (`FR15–FR17`).
- `POST /api/ai/analyze` — Runs server-side AI problem analysis via `@google/genai` (`gemini-4-hydrogen`) or labeled `rule_based_fallback`, storing severity & priority strictly in `ai_analysis_records`.
