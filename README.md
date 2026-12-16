# VivaX – Automated Viva Examination and Management System

VivaX is a full-stack academic examination platform enabling educational institutions to create, schedule, administer, evaluate, and analyze viva examinations through a centralized, deterministic, rule-based web application.

> **Deterministic Evaluation Guarantee**: VivaX deliberately uses **zero AI, ML, LLMs, or external semantic APIs**. Every automated grade is computed reproducibly using rule-based evaluation strategies and predefined faculty rubrics.

---

## Table of Contents
1. [Problem Statement & Proposed Solution](#1-problem-statement--proposed-solution)
2. [Technology Stack](#2-technology-stack)
3. [System Architecture & Design Patterns](#3-system-architecture--design-patterns)
4. [Database Architecture & ER Diagram](#4-database-architecture--er-diagram)
5. [REST API & Swagger Documentation](#5-rest-api--swagger-documentation)
6. [Authentication & Security Workflow](#6-authentication--security-workflow)
7. [Examination Lifecycle & Session Management](#7-examination-lifecycle--session-management)
8. [Randomized Question Selection Algorithm](#8-randomized-question-selection-algorithm)
9. [Deterministic Evaluation Engine](#9-deterministic-evaluation-engine)
10. [Local & Docker Setup Instructions](#10-local--docker-setup-instructions)
11. [Testing & Benchmark Methodology](#11-testing--benchmark-methodology)
12. [Known Limitations & Future Enhancements](#12-known-limitations--future-enhancements)

---

## 1. Problem Statement & Proposed Solution
Traditional oral/viva examinations suffer from manual scheduling overhead, inconsistent grading rubrics, lack of audit trails, and difficulty scaling across large student cohorts.

**VivaX** solves this by providing:
- Role-based portals for **Administrators**, **Faculty**, and **Students**.
- A categorized, importable (JSON/CSV) **Question Bank** across 7 question types.
- An unbiased **Randomized Question Selection Engine** with immutable session snapshots.
- A server-authoritative **Examination Session Engine** with auto-save, optimistic concurrency control, and automated deadline expiration.
- A **Strategy-Pattern Evaluation Engine** preserving the VivaX scoring model (`2` full, `1` partial, `0` incorrect) alongside mandatory-reason faculty overrides and oral audio recording review.
- Deterministic SQL/aggregation **Analytics & Reporting** (CSV & print-to-PDF HTML exports).

---

## 2. Technology Stack
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, React Router v6, TanStack Query, Axios, React Hook Form, Zod, Recharts, Lucide Icons.
- **Backend**: Node.js 22+, Express.js, TypeScript, Prisma ORM, PostgreSQL 16/18, JWT, bcrypt, Zod, Helmet, Express Rate Limit, Pino structured logging, Swagger/OpenAPI (`swagger-jsdoc` + `swagger-ui-express`), Multer, `csv-parse`.
- **Testing**: Jest, Supertest, React Testing Library.
- **DevOps**: Docker, Docker Compose, GitHub Actions CI, k6 load testing script.

---

## 3. System Architecture & Design Patterns
VivaX follows a **modular monolithic architecture** (`Controller → Service → Repository → PostgreSQL`). Detailed sequence diagrams and layer breakdowns are in [docs/architecture.md](docs/architecture.md).

### Design Patterns Applied
- **Strategy Pattern**: Interchangeable deterministic grading strategies (`MultipleChoice`, `Boolean`, `ExactMatch`, `Numerical`, `Keyword`, `Manual`).
- **Repository Pattern**: Clean separation of Prisma database queries from domain business logic.
- **Snapshot Pattern**: `SessionQuestion` freezes question text, options, and evaluation rules at session creation so edits or archiving never alter past assessments.
- **Dependency Injection**: Injectable `RandomGenerator` interface in `QuestionSelectionService` for CSPRNG in production and seeded deterministic PRNG in unit tests.
- **Optimistic Concurrency Control**: Version columns on `ExamSession` and `Answer` prevent conflicting concurrent writes and duplicate submissions.

---

## 4. Database Architecture & ER Diagram
Normalized PostgreSQL schema with referential integrity, composite unique indexes, and SQL `CHECK` constraints (`backend/prisma/schema.prisma`, `backend/prisma/migrations/`). See [docs/database-design.md](docs/database-design.md) for the complete ER diagram and constraint inventory.

---

## 5. REST API & Swagger Documentation
All endpoints are versioned under `/api/v1`.
- Interactive Swagger UI: `http://localhost:4000/api/v1/docs`
- OpenAPI JSON spec: `http://localhost:4000/api/v1/docs.json`
- Full endpoint catalog: [docs/api-design.md](docs/api-design.md)

---

## 6. Authentication & Security Workflow
- **Access Tokens**: Short-lived JWTs held in frontend memory (`Authorization: Bearer`).
- **Refresh Token Rotation**: `HttpOnly`, `SameSite` cookies hashed with SHA-256 in `refresh_tokens`; presenting a revoked token revokes all active tokens for that user.
- **CSRF Protection**: Double-submit cookie (`vivax_csrf` + `X-CSRF-Token`) validated via `crypto.timingSafeEqual`.
- **Resource Authorization**: Subject-level isolation for faculty (`FacultyAssignment`) and ownership isolation for students (`ExamSession`, `ExaminationEnrollment`, `Recording`).
- **No Answer Leakage**: `evaluationRuleSnapshot` and `isCorrect` are stripped from all student-facing responses; scores remain hidden until `Examination.status === 'PUBLISHED'`.

See [docs/security.md](docs/security.md) for full details.

---

## 7. Examination Lifecycle & Session Management
- **Examination Lifecycle**: `DRAFT → SCHEDULED → ACTIVE → CLOSED → EVALUATED → PUBLISHED` (with `CANCELLED` permitted from `DRAFT` / `SCHEDULED`).
- **Publication Gate**: Publishing is rejected (`422 PENDING_MANUAL_REVIEWS`) if any session is still open or requires manual faculty review.
- **Session Lifecycle**: `CREATED → IN_PROGRESS → SUBMITTED → UNDER_REVIEW / EVALUATED` (or `EXPIRED` when server `expiresAt` passes).
- **Periodic Expiration Job**: Background task (`backend/src/jobs/sessionExpiration.job.ts`) safely expires overdue sessions using atomic conditional updates.

---

## 8. Randomized Question Selection Algorithm
Implemented in `backend/src/modules/selection/questionSelection.service.ts`:
1. Filter active questions for the examination's subject.
2. Satisfy `topicDistribution` quotas (prioritizing remaining `difficultyDistribution` quotas) using unbiased **Fisher-Yates shuffle**.
3. Satisfy remaining `difficultyDistribution` (`EASY`, `MEDIUM`, `HARD`) quotas.
4. Fill remaining slots up to `questionCount` (default `5`) with zero duplicates.
5. Shuffle final question order and persist immutable snapshots.

**Complexity**: $O(N)$ time and $O(N)$ space, where $N$ is the number of active questions in the subject bank.

---

## 9. Deterministic Evaluation Engine
Implemented in `backend/src/evaluation/` (zero HTTP or DB dependencies). See [docs/evaluation-engine.md](docs/evaluation-engine.md) for strategy rules, token-boundary matching, keyword stuffing prevention, and rubric override history.

---

## 10. Local & Docker Setup Instructions

### Option A: Docker Compose (Recommended)
```bash
cp .env.example .env
docker compose up --build
```
Then run migrations and seed inside the running backend container:
```bash
docker compose exec backend npx prisma migrate deploy
docker compose exec backend npm run prisma:seed
```
Access:
- Frontend SPA: `http://localhost:8080`
- Backend API & Swagger: `http://localhost:4000/api/v1/docs`

### Option B: Local Development
Prerequisites: Node.js 22+, PostgreSQL 16+.

1. **Configure environment**:
   ```bash
   cp .env.example backend/.env
   # Update DATABASE_URL in backend/.env to point to your local PostgreSQL database
   ```
2. **Backend setup**:
   ```bash
   cd backend
   npm install
   npx prisma generate
   npx prisma migrate deploy
   npm run prisma:seed
   npm run dev
   ```
3. **Frontend setup**:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Frontend runs on `http://localhost:5173`.

### Development Seed Credentials
Password for all seeded development accounts (override via `SEED_DEV_PASSWORD`): `VivaX@Dev2026!`
- **Administrator**: `admin@vivax.edu`
- **Faculty**: `faculty1@vivax.edu`, `faculty2@vivax.edu`, `faculty3@vivax.edu`
- **Students**: `student01@vivax.edu` through `student20@vivax.edu`

---

## 11. Testing & Benchmark Methodology
- Testing guide: [docs/testing.md](docs/testing.md)
- Benchmark methodology & status: [docs/benchmark-results.md](docs/benchmark-results.md)

---

## 12. Known Limitations & Future Enhancements
### Known Limitations
- **Lexical Keyword Matching**: `KeywordEvaluationStrategy` evaluates whole-token/synonym presence and prohibited terms deterministically; it does not interpret semantic meaning or paraphrased grammar outside configured alternatives (addressed by flagging ambiguous/prohibited cases for faculty review).
- **Local Recording Storage**: Audio recordings are persisted on the backend container/host volume (`UPLOAD_DIR`); multi-replica horizontal scaling would require migrating recording storage to S3/GCS-compatible object storage.
- **Periodic Expiration Granularity**: Server deadlines are strictly enforced synchronously on every `saveAnswer`, `submit`, and `getStatus` call, while idle abandoned sessions are swept periodically (`SESSION_EXPIRATION_INTERVAL_MS`, default 15s).

### Future Enhancements
- S3-compatible object storage adapter for oral audio recordings.
- Batch ZIP/CSV export of student audio + rubric portfolios.
- Pluggable Redis store for multi-instance rate limiting.
- Live WebSocket / SSE proctoring event feed for faculty monitoring.
