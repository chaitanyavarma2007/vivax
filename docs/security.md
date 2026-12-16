# Security Architecture & Threat Mitigations

## 1. Authentication & Session Security
- **Password Hashing**: `bcrypt` with configurable work factor (`BCRYPT_ROUNDS`).
- **Short-lived Access JWTs**: Stored in memory on the frontend client (`Authorization: Bearer <token>`), never in `localStorage`.
- **Refresh Token Rotation**: Issued in `HttpOnly`, `SameSite` cookies scoped to `/api/v1/auth`. Only SHA-256 hashes are persisted in `refresh_tokens`.
- **Reuse Detection**: Presenting a previously revoked refresh token revokes all active refresh tokens for that user and logs `AUTH_REFRESH_TOKEN_REUSE_DETECTED`.
- **CSRF Protection**: Double-submit cookie pattern (`vivax_csrf` cookie paired with `X-CSRF-Token` header verified via `crypto.timingSafeEqual`) on cookie-authenticated endpoints.

## 2. Authorization & Data Protection
- **RBAC Middleware**: `authorizeRoles(...)` gates endpoints by `ADMINISTRATOR`, `FACULTY`, or `STUDENT`.
- **Resource-Level Authorization**:
  - Faculty can only read/write questions, exams, evaluations, and reports for subjects explicitly present in `faculty_assignments`.
  - Students can only view their own profile, own exam sessions, and own reports.
- **Anti-Leakage Guarantees**:
  - `QuestionSelectionService` strips `isCorrect` from `questionSnapshot`.
  - `SessionsService.sanitizeSessionForStudent()` removes `evaluationRuleSnapshot` completely and hides `evaluationResult` / `totalScore` until `examination.status === 'PUBLISHED'`.
- **Oral Audio Protection**: Uploaded audio files use server-generated UUID filenames inside `UPLOAD_DIR`, enforce MIME allowlist + 10 MB size limit, validate path containment via `path.resolve`, and require authenticated resource-level authorization to stream.
- **Hardening**: `helmet` security headers, strict CORS origin allowlist, `express-rate-limit` on `/auth/login` and `/api/v1`, Zod input validation, CSV formula injection neutralization (`escapeCsvCell`), and PII/secret redaction in Pino logs.
