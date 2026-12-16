# VivaX Database Design

## 1. Relational Schema Overview
VivaX uses a normalized PostgreSQL schema managed through Prisma ORM (`backend/prisma/schema.prisma`) with SQL migrations and `CHECK` constraints (`backend/prisma/migrations/20261216000000_init/migration.sql`).

### Core Integrity Guarantees
- **Referential Integrity**: Foreign keys across departments, subjects, users, questions, examinations, sessions, answers, evaluations, and revisions.
- **Unique Constraints**:
  - `users.email`, `departments.name`, `departments.code`, `subjects.code`
  - `faculty_assignments(faculty_id, subject_id)`
  - `enrollments(student_id, subject_id)`
  - `examination_enrollments(examination_id, student_id)`
  - `exam_sessions(examination_id, student_id, attempt_number)`
  - `session_questions(session_id, original_question_id)` and `(session_id, question_order)`
  - `answers.session_question_id` and `evaluation_results.answer_id`
- **Check Constraints**:
  - `questions.maximum_marks > 0`
  - `examinations.duration > 0` and `question_count > 0`
  - `examinations.passing_marks >= 0 AND passing_marks <= maximum_marks`
  - `examinations.end_time > start_time`
  - `exam_sessions.attempt_number >= 1`
  - `evaluation_results.awarded_marks >= 0 AND awarded_marks <= maximum_marks`
- **Intentional Snapshotting**: `session_questions` intentionally snapshots `question_snapshot` and `evaluation_rule_snapshot` at session creation time to guarantee historical immutability when questions are edited or archived.

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    Department ||--o{ Subject : contains
    Department ||--o{ User : belongs_to
    User ||--o{ FacultyAssignment : assigned
    Subject ||--o{ FacultyAssignment : taught_by
    User ||--o{ Enrollment : enrolled_in
    Subject ||--o{ Enrollment : has_students
    User ||--o{ Question : creates
    Subject ||--o{ Question : categorizes
    Question ||--o{ QuestionOption : has_options
    Question ||--|| EvaluationRule : uses_rule
    Subject ||--o{ Examination : schedules
    User ||--o{ Examination : authors
    Examination ||--o{ ExaminationEnrollment : restricts
    User ||--o{ ExaminationEnrollment : eligible
    Examination ||--o{ ExamSession : spawns
    User ||--o{ ExamSession : attempts
    ExamSession ||--o{ SessionQuestion : assigns
    Question ||--o{ SessionQuestion : snapshotted_into
    SessionQuestion ||--o| Answer : captures
    Answer ||--o| EvaluationResult : graded_by
    EvaluationResult ||--o{ EvaluationRevision : tracks
    User ||--o{ EvaluationRevision : modifies
    User ||--o{ RefreshToken : owns
    User ||--o{ AuditLog : triggers
```
