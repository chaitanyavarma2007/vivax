# VivaX System Architecture

## 1. Architectural Style
VivaX uses a **modular monolithic architecture** built with TypeScript, Node.js, Express, Prisma ORM, PostgreSQL, and a React + Vite SPA frontend. A modular monolith provides clear domain boundaries, clean testability, and ACID transactional guarantees across examination sessions and evaluation records without distributed systems overhead.

## 2. Layered Backend Structure
```text
HTTP Request
  └─> Middleware (Correlation ID, Pino Logger, Helmet, CORS, Rate Limit, Auth, RBAC, Zod Validation)
        └─> Controllers (HTTP Request/Response translation)
              └─> Services (Domain business rules, lifecycle, orchestration)
                    ├─> QuestionSelectionService (Unbiased Fisher-Yates & constraint satisfaction)
                    ├─> EvaluationEngine (Deterministic Strategy Pattern)
                    └─> Repositories (Prisma ORM queries & transactions)
                          └─> PostgreSQL 16/18
```

### Separation of Concerns
- **Controllers** parse validated payloads, call services, and serialize consistent `{ success, data, meta }` or `{ success: false, error }` responses.
- **Services** enforce authorization scopes (e.g. faculty-subject assignments), lifecycle state transitions, optimistic concurrency checks, and transactional boundaries.
- **Repositories** encapsulate Prisma queries, preventing N+1 loops via eager includes and selective projections.
- **Evaluation Engine** (`src/evaluation/*`) has zero dependencies on Express or Prisma; it evaluates pure snapshots deterministically.

## 3. Sequence Diagrams

### 3.1 User Authentication & Refresh Rotation
```mermaid
sequenceDiagram
    actor User
    participant FE as React SPA
    participant Auth as AuthController/Service
    participant DB as PostgreSQL
    User->>FE: Submit email & password
    FE->>Auth: POST /api/v1/auth/login
    Auth->>DB: Fetch user by email
    Auth->>Auth: bcrypt.compare(password, hash)
    Auth->>DB: Store SHA-256(refreshToken) + AuditLog
    Auth-->>FE: 200 {accessToken, csrfToken, user} + HttpOnly vivax_refresh + vivax_csrf
    FE->>Auth: POST /api/v1/auth/refresh (Cookie + X-CSRF-Token)
    Auth->>DB: Verify tokenHash & check revokedAt == null
    Auth->>DB: Tx: Revoke old token + insert rotated tokenHash
    Auth-->>FE: 200 {newAccessToken, newCsrfToken}
```

### 3.2 Examination Creation
```mermaid
sequenceDiagram
    actor Faculty
    participant ExamCtrl as ExamsController/Service
    participant DB as PostgreSQL
    Faculty->>ExamCtrl: POST /api/v1/exams
    ExamCtrl->>DB: Verify FacultyAssignment for subjectId
    ExamCtrl->>ExamCtrl: Validate time window, marks, difficulty distribution
    ExamCtrl->>DB: Create Examination (DRAFT) + AuditLog
    Faculty->>ExamCtrl: POST /api/v1/exams/:id/schedule
    ExamCtrl->>DB: Check active question count >= questionCount
    ExamCtrl->>DB: Transition DRAFT -> SCHEDULED (or ACTIVE if window open)
```

### 3.3 Student Examination Initiation
```mermaid
sequenceDiagram
    actor Student
    participant Sess as SessionsService
    participant Sel as QuestionSelectionService
    participant DB as PostgreSQL
    Student->>Sess: POST /api/v1/exams/:id/start
    Sess->>DB: Begin Serializable Transaction
    Sess->>DB: Verify ExaminationEnrollment, window & attempt limit
    alt Open unexpired session exists
        Sess-->>Student: 200 Resume existing sanitized session
    else New attempt
        Sess->>DB: Fetch active questions for subjectId
        Sess->>Sel: selectQuestions(pool, constraints)
        Sel-->>Sess: K unique randomized question & rule snapshots
        Sess->>DB: Create ExamSession + SessionQuestions + AuditLog
        Sess-->>Student: 201 Sanitized session (no answer keys)
    end
```

### 3.4 Question Selection
```mermaid
sequenceDiagram
    participant Sess as SessionsService
    participant Sel as QuestionSelectionService
    participant RNG as CryptoRandomGenerator
    Sess->>Sel: selectQuestions(activePool, constraints, rng)
    Sel->>Sel: Validate activePool.length >= questionCount
    loop For each topic constraint
        Sel->>RNG: Fisher-Yates shuffle topic bucket
        Sel->>Sel: Pick unique questions prioritizing difficulty quota
    end
    loop For each remaining difficulty quota
        Sel->>RNG: Fisher-Yates shuffle difficulty bucket
        Sel->>Sel: Pick unique questions
    end
    Sel->>RNG: Fill remaining slots + final Fisher-Yates order shuffle
    Sel-->>Sess: Immutable snapshots (isCorrect stripped from questionSnapshot)
```

### 3.5 Answer Submission
```mermaid
sequenceDiagram
    actor Student
    participant Sess as SessionsService
    participant DB as PostgreSQL
    Student->>Sess: PUT /api/v1/sessions/:id/answers/:questionId
    Sess->>DB: Verify student ownership, open status, server expiresAt
    Sess->>DB: Upsert Answer with version increment
    Student->>Sess: POST /api/v1/sessions/:id/submit
    Sess->>DB: Tx: Optimistic lock (where version = current)
    alt Already submitted
        Sess-->>Student: 200 Idempotent existing session
    else Fresh submission within deadline
        Sess->>Sess: Run EvaluationEngine on all SessionQuestions
        Sess->>DB: Save EvaluationResults, totalScore, status (EVALUATED/UNDER_REVIEW)
        Sess-->>Student: 200 Sanitized submission confirmation
    end
```

### 3.6 Automated Evaluation
```mermaid
sequenceDiagram
    participant Sess as SessionsService
    participant Eng as EvaluationEngine
    participant Strat as EvaluationStrategy
    Sess->>Eng: evaluateAnswer(answer, questionSnapshot, ruleSnapshot)
    Eng->>Strat: Dispatch by ruleSnapshot.strategyType
    Strat-->>Eng: {awardedMarks, matchedRules, explanation, manualReviewRequired}
    Eng->>Eng: Clamp 0 <= awardedMarks <= maximumMarks
    Eng-->>Sess: Bounded deterministic EvaluationOutput
```

### 3.7 Faculty Review & Score Override
```mermaid
sequenceDiagram
    actor Faculty
    participant Eval as EvaluationsService
    participant DB as PostgreSQL
    Faculty->>Eval: GET /api/v1/evaluations/:sessionId
    Eval->>DB: Verify FacultyAssignment for subjectId
    Eval-->>Faculty: Session answers, rubrics, audio URLs, revisions
    Faculty->>Eval: PATCH /api/v1/evaluations/results/:id/score (marks, reason)
    Eval->>DB: Tx: Update EvaluationResult + insert EvaluationRevision
    Eval->>DB: Recompute ExamSession.totalScore & transition UNDER_REVIEW -> EVALUATED
    Eval-->>Faculty: 200 Updated evaluation with audit trail
```

### 3.8 Result Publication
```mermaid
sequenceDiagram
    actor Faculty
    participant Exam as ExamsService
    participant DB as PostgreSQL
    Faculty->>Exam: POST /api/v1/exams/:id/publish
    Exam->>DB: Verify FacultyAssignment
    Exam->>DB: Check for any open or UNDER_REVIEW / PENDING_REVIEW sessions
    alt Pending manual reviews exist
        Exam-->>Faculty: 422 PENDING_MANUAL_REVIEWS
    else All sessions evaluated
        Exam->>DB: Update Examination status -> PUBLISHED + publishedAt + AuditLog
        Exam-->>Faculty: 200 Results published to students
    end
```

## 4. Key Design Patterns
- **Strategy Pattern**: `EvaluationEngine` delegates grading to `MultipleChoiceEvaluationStrategy`, `BooleanEvaluationStrategy`, `ExactMatchEvaluationStrategy`, `NumericalEvaluationStrategy`, `KeywordEvaluationStrategy`, or `ManualEvaluationStrategy`.
- **Repository Pattern**: Data access is isolated in `src/repositories/*`.
- **Dependency Injection**: `QuestionSelectionService` accepts an injectable `RandomGenerator` (`CryptoRandomGenerator` in production, `SeededRandomGenerator` in unit tests).
- **Snapshot Pattern**: `SessionQuestion` freezes `questionSnapshot` and `evaluationRuleSnapshot` at session start so future edits/archiving of bank questions never corrupt past exams.
- **Optimistic Concurrency Control**: `ExamSession.version` and `Answer.version` prevent conflicting concurrent updates and double submissions.
