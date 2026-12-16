# VivaX REST API Design

All endpoints are served under the versioned prefix `/api/v1`. Interactive Swagger/OpenAPI documentation is available at `/api/v1/docs` (and raw JSON at `/api/v1/docs.json`).

## Response Envelope

### Success
```json
{
  "success": true,
  "message": "Optional status message",
  "data": {},
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 65,
    "totalPages": 4
  }
}
```

### Error
```json
{
  "success": false,
  "error": {
    "code": "MACHINE_READABLE_CODE",
    "message": "Human-readable error description",
    "details": [],
    "correlationId": "uuid-v4"
  }
}
```

## Endpoint Inventory

| Group | Method & Path | Roles | Description |
| :--- | :--- | :--- | :--- |
| Health | `GET /health` | Public | Liveness & DB check |
| Auth | `POST /auth/login` | Public | Authenticate, issue JWT + cookies |
| Auth | `POST /auth/refresh` | Cookie + CSRF | Rotate refresh token |
| Auth | `POST /auth/logout` | Cookie + CSRF | Revoke session token |
| Auth | `GET /auth/me` | Any authenticated | Profile & subject relations |
| Users | `GET /users`, `POST /users`, `PATCH /users/:id` | Admin | Manage user accounts |
| Users | `GET /users/:id` | Admin / Self | View user profile |
| Academic | `GET/POST /departments`, `PATCH /departments/:id` | Admin (write) | Manage departments |
| Academic | `GET/POST /subjects`, `GET/PATCH /subjects/:id` | Admin / Scoped | Manage subjects |
| Academic | `GET/POST/DELETE /faculty-assignments` | Admin | Assign faculty to subjects |
| Academic | `GET/POST/DELETE /enrollments` | Admin / Faculty | Enroll students in subjects |
| Academic | `GET/PUT /settings` | Admin | System configuration |
| Questions | `GET/POST /questions`, `GET/PATCH/DELETE /questions/:id` | Admin / Assigned Faculty | Question bank CRUD & archiving |
| Questions | `POST /questions/import` | Admin / Assigned Faculty | Bulk JSON/CSV import |
| Exams | `GET /exams`, `GET /exams/:id` | Scoped | List/view exams |
| Exams | `POST /exams`, `PATCH /exams/:id`, `POST /exams/:id/schedule`, `POST /exams/:id/enrollments`, `POST /exams/:id/close`, `POST /exams/:id/cancel`, `POST /exams/:id/publish` | Admin / Assigned Faculty | Exam lifecycle management |
| Exams | `POST /exams/:id/start` | Enrolled Student | Start/resume viva session |
| Sessions | `GET /sessions/:id`, `GET /sessions/:id/status` | Owner Student / Faculty / Admin | Session state & countdown |
| Sessions | `PUT /sessions/:id/answers/:questionId` | Owner Student | Auto-save answer |
| Sessions | `POST /sessions/:id/recordings`, `GET /sessions/:id/recordings/:questionId` | Owner Student / Scoped | Secure oral audio upload & playback |
| Sessions | `POST /sessions/:id/submit` | Owner Student | Idempotent final submission |
| Evaluation | `GET /evaluations/pending`, `GET /evaluations/:sessionId`, `POST /evaluations/:sessionId/review`, `PATCH /evaluations/results/:id/score` | Admin / Assigned Faculty | Manual grading & score overrides |
| Reports | `GET /reports/dashboard` | Any authenticated | Role-specific live metrics |
| Reports | `GET /reports/student/:id` | Self Student / Faculty / Admin | Student scorecard & analytics |
| Reports | `GET /reports/exam/:id`, `GET /reports/exam/:id/export` | Admin / Assigned Faculty | Exam analytics, CSV & HTML print export |
| Audit | `GET /audit-logs` | Admin | Query immutable audit log |
