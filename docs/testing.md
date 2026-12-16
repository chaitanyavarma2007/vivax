# VivaX Testing Strategy & Verification

## 1. Automated Test Pyramid

| Suite | Framework | Location | Scope |
| :--- | :--- | :--- | :--- |
| Backend Unit Tests | Jest + ts-jest | `backend/tests/unit/` | Selection algorithm, Fisher-Yates RNG, Evaluation strategies, Normalizer, Lifecycle transitions |
| Backend Integration & Edge Cases | Jest + Supertest + PostgreSQL | `backend/tests/integration/` | Auth & refresh rotation, CSRF, RBAC, Resource ownership, Question CRUD & CSV import, Concurrency, Snapshots, Evaluation overrides, Expiration |
| Frontend Component Tests | Jest + React Testing Library | `frontend/tests/` | Login validation & role redirect, ExamInterface rendering, navigation, confirmation modal |

## 2. Running Tests Locally

### Backend Unit Tests
```bash
cd backend
npm run test:unit
```

### Backend Integration Tests (Requires PostgreSQL)
```bash
cd backend
# Set DATABASE_URL in .env or shell
npx prisma migrate deploy
npm run test:integration
```

### Frontend Tests
```bash
cd frontend
npm test
```

## 3. Edge Cases Explicitly Covered
- Empty question bank & insufficient difficulty/topic counts (`422`).
- Concurrent `POST /exams/:id/start` requests yielding a single attempt without duplicate rows.
- Question modification and deletion after session creation (snapshots stay immutable; original question archived).
- Student-facing API responses verified to omit `evaluationRuleSnapshot` and `isCorrect`.
- Answer saving optimistic concurrency conflict (`409 ANSWER_VERSION_CONFLICT`).
- Idempotent `POST /sessions/:id/submit` under concurrent submissions.
- Rejection of answer edits after submission (`409 SESSION_LOCKED`).
- Server-side deadline expiration rejecting late submissions (`409 SESSION_EXPIRED`).
- Blocking result publication while `UNDER_REVIEW` / `PENDING_REVIEW` items exist (`422 PENDING_MANUAL_REVIEWS`).
- Rejecting score overrides outside `[0, maximumMarks]` (`400 INVALID_SCORE_RANGE`).
