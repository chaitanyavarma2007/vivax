import { ExamStatus, QuestionType, Role, SessionStatus } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../../src/app';
import { prisma } from '../../src/config/prisma';
import { sessionsService } from '../../src/modules/sessions/sessions.service';
import { hashPassword } from '../../src/utils/password';

const app = createApp();

function extractCookie(setCookieHeaders: string[] | undefined, name: string): string | null {
  if (!setCookieHeaders) return null;
  for (const header of setCookieHeaders) {
    const [pair] = header.split(';');
    const eq = pair.indexOf('=');
    if (eq > 0 && pair.slice(0, eq).trim() === name) {
      return decodeURIComponent(pair.slice(eq + 1));
    }
  }
  return null;
}

describe('VivaX End-to-End Integration & Edge-Case Suite', () => {
  let adminToken = '';
  let faculty1Token = '';
  let faculty2Token = '';
  let student1Token = '';
  let student2Token = '';

  let student1Id = '';
  let student2Id = '';
  let faculty1Id = '';
  let faculty2Id = '';
  let deptId = '';
  let subject1Id = '';
  let subject2Id = '';
  let createdExamId = '';
  let createdSessionId = '';
  let manualEvalResultId = '';
  const createdQuestionIds: string[] = [];

  beforeAll(async () => {
    // Clean database tables in dependency order for deterministic isolated test run
    await prisma.$executeRawUnsafe(`
      TRUNCATE TABLE
        evaluation_revisions,
        evaluation_results,
        answers,
        session_questions,
        exam_sessions,
        examination_enrollments,
        examinations,
        evaluation_rules,
        question_options,
        questions,
        enrollments,
        faculty_assignments,
        subjects,
        refresh_tokens,
        audit_logs,
        system_settings,
        users,
        departments
      RESTART IDENTITY CASCADE;
    `);

    const pwHash = await hashPassword('TestPass@123!');
    const dept = await prisma.department.create({
      data: { name: 'Computer Science', code: 'CS' },
    });
    deptId = dept.id;

    const admin = await prisma.user.create({
      data: {
        name: 'Test Admin',
        email: 'admin@test.edu',
        passwordHash: pwHash,
        role: Role.ADMINISTRATOR,
        departmentId: deptId,
      },
    });
    expect(admin.id).toBeTruthy();

    const fac1 = await prisma.user.create({
      data: {
        name: 'Faculty One',
        email: 'fac1@test.edu',
        passwordHash: pwHash,
        role: Role.FACULTY,
        departmentId: deptId,
      },
    });
    faculty1Id = fac1.id;

    const fac2 = await prisma.user.create({
      data: {
        name: 'Faculty Two',
        email: 'fac2@test.edu',
        passwordHash: pwHash,
        role: Role.FACULTY,
        departmentId: deptId,
      },
    });
    faculty2Id = fac2.id;

    const stu1 = await prisma.user.create({
      data: {
        name: 'Student One',
        email: 'stu1@test.edu',
        passwordHash: pwHash,
        role: Role.STUDENT,
        departmentId: deptId,
      },
    });
    student1Id = stu1.id;

    const stu2 = await prisma.user.create({
      data: {
        name: 'Student Two',
        email: 'stu2@test.edu',
        passwordHash: pwHash,
        role: Role.STUDENT,
        departmentId: deptId,
      },
    });
    student2Id = stu2.id;

    const sub1 = await prisma.subject.create({
      data: { departmentId: deptId, name: 'Algorithms', code: 'CS101' },
    });
    subject1Id = sub1.id;

    const sub2 = await prisma.subject.create({
      data: { departmentId: deptId, name: 'Networks', code: 'CS102' },
    });
    subject2Id = sub2.id;

    await prisma.facultyAssignment.create({ data: { facultyId: faculty1Id, subjectId: subject1Id } });
    await prisma.facultyAssignment.create({ data: { facultyId: faculty2Id, subjectId: subject2Id } });
    await prisma.enrollment.createMany({
      data: [
        { studentId: student1Id, subjectId: subject1Id },
        { studentId: student2Id, subjectId: subject1Id },
      ],
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('authenticates users, rotates refresh tokens with CSRF protection, and rejects invalid JWTs', async () => {
    const badLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@test.edu', password: 'WrongPassword1!' });
    expect(badLogin.status).toBe(401);

    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@test.edu', password: 'TestPass@123!' });
    expect(adminLogin.status).toBe(200);
    adminToken = adminLogin.body.data.accessToken;

    const setCookies = adminLogin.headers['set-cookie'] as unknown as string[];
    const refreshCookie = extractCookie(setCookies, 'vivax_refresh');
    const csrfCookie = extractCookie(setCookies, 'vivax_csrf');
    expect(refreshCookie).toBeTruthy();
    expect(csrfCookie).toBeTruthy();

    // Refresh without CSRF header must fail
    const missingCsrf = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`vivax_refresh=${refreshCookie}`, `vivax_csrf=${csrfCookie}`]);
    expect(missingCsrf.status).toBe(403);

    // Valid refresh rotates cookie and returns new access token
    const refreshed = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`vivax_refresh=${refreshCookie}`, `vivax_csrf=${csrfCookie}`])
      .set('X-CSRF-Token', csrfCookie!);
    expect(refreshed.status).toBe(200);
    adminToken = refreshed.body.data.accessToken;

    // Invalid JWT rejected
    const invalidJwtRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(invalidJwtRes.status).toBe(401);

    // Log in remaining test actors
    faculty1Token = (
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'fac1@test.edu', password: 'TestPass@123!' })
    ).body.data.accessToken;
    faculty2Token = (
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'fac2@test.edu', password: 'TestPass@123!' })
    ).body.data.accessToken;
    student1Token = (
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'stu1@test.edu', password: 'TestPass@123!' })
    ).body.data.accessToken;
    student2Token = (
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'stu2@test.edu', password: 'TestPass@123!' })
    ).body.data.accessToken;
  });

  it('enforces RBAC and resource-level authorization across roles', async () => {
    // Student cannot access admin users, question bank, or audit logs
    expect(
      (await request(app).get('/api/v1/users').set('Authorization', `Bearer ${student1Token}`)).status
    ).toBe(403);
    expect(
      (await request(app).get('/api/v1/questions').set('Authorization', `Bearer ${student1Token}`)).status
    ).toBe(403);
    expect(
      (await request(app).get('/api/v1/audit-logs').set('Authorization', `Bearer ${student1Token}`)).status
    ).toBe(403);

    // Student 1 cannot view Student 2's report
    const crossStudentReport = await request(app)
      .get(`/api/v1/reports/student/${student2Id}`)
      .set('Authorization', `Bearer ${student1Token}`);
    expect(crossStudentReport.status).toBe(403);

    // Faculty 2 (assigned only to CS102) cannot create question in CS101
    const unauthQuestion = await request(app)
      .post('/api/v1/questions')
      .set('Authorization', `Bearer ${faculty2Token}`)
      .send({
        subjectId: subject1Id,
        topic: 'Trees',
        questionText: 'Unauthorized question attempt',
        questionType: QuestionType.TRUE_FALSE,
        difficulty: 'EASY',
        maximumMarks: 2,
        evaluationRule: { configuration: { expectedBoolean: true } },
      });
    expect(unauthQuestion.status).toBe(403);
  });

  it('supports question CRUD, JSON/CSV bulk import with duplicate reporting, and exam creation', async () => {
    // Create 1 MCQ, 1 Boolean, 1 Numerical, 1 Keyword, 1 Descriptive (5 questions total)
    const payloads = [
      {
        subjectId: subject1Id,
        topic: 'Searching',
        questionText: 'Time complexity of binary search?',
        questionType: QuestionType.MULTIPLE_CHOICE,
        difficulty: 'EASY',
        maximumMarks: 2,
        options: [
          { label: 'A', optionText: 'O(n)', isCorrect: false },
          { label: 'B', optionText: 'O(log n)', isCorrect: true },
        ],
        evaluationRule: { configuration: {} },
      },
      {
        subjectId: subject1Id,
        topic: 'Trees',
        questionText: 'A tree with N vertices has N-1 edges.',
        questionType: QuestionType.TRUE_FALSE,
        difficulty: 'EASY',
        maximumMarks: 2,
        evaluationRule: { configuration: { expectedBoolean: true } },
      },
      {
        subjectId: subject1Id,
        topic: 'Trees',
        questionText: 'Number of edges in a 10-vertex tree?',
        questionType: QuestionType.NUMERICAL,
        difficulty: 'MEDIUM',
        maximumMarks: 2,
        evaluationRule: { configuration: { expectedNumber: 9, toleranceType: 'ABSOLUTE', tolerance: 0 } },
      },
      {
        subjectId: subject1Id,
        topic: 'Hashing',
        questionText: 'How does separate chaining handle hash collisions?',
        questionType: QuestionType.KEYWORD_SHORT_ANSWER,
        difficulty: 'MEDIUM',
        maximumMarks: 2,
        evaluationRule: {
          configuration: {
            requiredKeywordGroups: [
              { terms: ['linked list', 'chain'], weight: 1 },
              { terms: ['bucket', 'slot'], weight: 1 },
            ],
            partialMarks: 1,
          },
        },
      },
      {
        subjectId: subject1Id,
        topic: 'Graphs',
        questionText: 'Describe BFS vs DFS memory trade-offs.',
        questionType: QuestionType.DESCRIPTIVE,
        difficulty: 'HARD',
        maximumMarks: 2,
        evaluationRule: { configuration: { rubric: { guidelines: 'Mention queue vs recursion stack' } } },
      },
    ];

    for (const p of payloads) {
      const res = await request(app)
        .post('/api/v1/questions')
        .set('Authorization', `Bearer ${faculty1Token}`)
        .send(p);
      expect(res.status).toBe(201);
      createdQuestionIds.push(res.body.data.id);
    }

    // Import CSV with 1 valid, 1 duplicate, 1 invalid row
    const csvImport = await request(app)
      .post('/api/v1/questions/import')
      .set('Authorization', `Bearer ${faculty1Token}`)
      .send({
        subjectId: subject1Id,
        format: 'csv',
        csvContent: [
          'topic,questionText,questionType,difficulty,maximumMarks,expectedAnswer',
          'Trees,A tree with N vertices has N-1 edges.,TRUE_FALSE,EASY,2,true',
          'Stacks,Which structure uses LIFO?,EXACT_ANSWER,EASY,2,Stack',
          'Invalid,Too,EXACT_ANSWER,EASY,2,X',
        ].join('\n'),
      });
    expect(csvImport.status).toBe(201);
    expect(csvImport.body.data.importedCount).toBe(1);
    expect(csvImport.body.data.duplicateCount).toBe(1);
    expect(csvImport.body.data.invalidCount).toBe(1);

    // Create examination requiring 8 questions first -> scheduling should fail with INSUFFICIENT_QUESTIONS
    const now = new Date();
    const examTooBig = await request(app)
      .post('/api/v1/exams')
      .set('Authorization', `Bearer ${faculty1Token}`)
      .send({
        subjectId: subject1Id,
        title: 'Insufficient Bank Exam',
        startTime: new Date(now.getTime() - 60000).toISOString(),
        endTime: new Date(now.getTime() + 3600000).toISOString(),
        duration: 15,
        questionCount: 20,
        maximumMarks: 40,
        passingMarks: 16,
      });
    expect(examTooBig.status).toBe(201);

    const scheduleFail = await request(app)
      .post(`/api/v1/exams/${examTooBig.body.data.id}/schedule`)
      .set('Authorization', `Bearer ${faculty1Token}`);
    expect(scheduleFail.status).toBe(422);
    expect(scheduleFail.body.error.code).toBe('INSUFFICIENT_QUESTIONS');

    // Create valid 5-question exam
    const examRes = await request(app)
      .post('/api/v1/exams')
      .set('Authorization', `Bearer ${faculty1Token}`)
      .send({
        subjectId: subject1Id,
        title: 'CS101 Midterm Viva',
        startTime: new Date(now.getTime() - 60000).toISOString(),
        endTime: new Date(now.getTime() + 3600000).toISOString(),
        duration: 15,
        questionCount: 5,
        maximumMarks: 10,
        passingMarks: 4,
        maximumAttempts: 1,
        configuration: {
          difficultyDistribution: { EASY: 2, MEDIUM: 2, HARD: 1 },
          allowBacktracking: true,
          randomizeOrder: true,
        },
        studentIds: [student1Id],
      });
    expect(examRes.status).toBe(201);
    createdExamId = examRes.body.data.id;

    const scheduleOk = await request(app)
      .post(`/api/v1/exams/${createdExamId}/schedule`)
      .set('Authorization', `Bearer ${faculty1Token}`);
    expect(scheduleOk.status).toBe(200);
    expect(scheduleOk.body.data.status).toBe(ExamStatus.ACTIVE);
  });

  it('handles concurrent start requests safely, hides answer keys, preserves snapshots on edit, and executes submission/evaluation/publish', async () => {
    // Student 2 (not enrolled in exam) cannot start
    const unauthStart = await request(app)
      .post(`/api/v1/exams/${createdExamId}/start`)
      .set('Authorization', `Bearer ${student2Token}`);
    expect(unauthStart.status).toBe(403);

    // Concurrent start requests by Student 1 must yield same single attempt (no duplicates)
    const [startA, startB] = await Promise.all([
      request(app)
        .post(`/api/v1/exams/${createdExamId}/start`)
        .set('Authorization', `Bearer ${student1Token}`),
      request(app)
        .post(`/api/v1/exams/${createdExamId}/start`)
        .set('Authorization', `Bearer ${student1Token}`),
    ]);
    expect([200, 201]).toContain(startA.status);
    expect([200, 201]).toContain(startB.status);
    expect(startA.body.data.id).toBe(startB.body.data.id);
    createdSessionId = startA.body.data.id;

    const sessionData = startA.body.data;
    expect(sessionData.sessionQuestions).toHaveLength(5);

    // Student response must NEVER contain evaluationRuleSnapshot or isCorrect
    for (const sq of sessionData.sessionQuestions) {
      expect(sq.evaluationRuleSnapshot).toBeUndefined();
      for (const opt of sq.questionSnapshot.options) {
        expect(opt.isCorrect).toBeUndefined();
      }
    }

    // Student 2 cannot inspect Student 1's session
    const otherSessionRes = await request(app)
      .get(`/api/v1/sessions/${createdSessionId}`)
      .set('Authorization', `Bearer ${student2Token}`);
    expect(otherSessionRes.status).toBe(403);

    // Faculty modifies one original question and attempts to delete another -> snapshot preserved & historical question archived
    const firstOrigId = sessionData.sessionQuestions[0].originalQuestionId;
    await request(app)
      .patch(`/api/v1/questions/${firstOrigId}`)
      .set('Authorization', `Bearer ${faculty1Token}`)
      .send({ questionText: 'MODIFIED AFTER SESSION START' });

    const delRes = await request(app)
      .delete(`/api/v1/questions/${firstOrigId}`)
      .set('Authorization', `Bearer ${faculty1Token}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.action).toBe('archived');

    // Reloading student session still has original snapshot text (immutable!)
    const reloadedSession = await request(app)
      .get(`/api/v1/sessions/${createdSessionId}`)
      .set('Authorization', `Bearer ${student1Token}`);
    expect(reloadedSession.body.data.sessionQuestions[0].questionSnapshot.questionText).not.toBe(
      'MODIFIED AFTER SESSION START'
    );

    // Save answers for all 5 questions (including optimistic concurrency conflict check)
    for (const sq of sessionData.sessionQuestions) {
      const qType = sq.questionSnapshot.questionType;
      let body: Record<string, unknown> = { answerText: 'Sample answer' };
      if (qType === 'MULTIPLE_CHOICE') {
        const optB = sq.questionSnapshot.options.find((o: any) => o.label === 'B');
        body = { selectedOptionId: optB.id };
      } else if (qType === 'TRUE_FALSE') {
        body = { answerText: 'true' };
      } else if (qType === 'NUMERICAL') {
        body = { answerText: '9' };
      } else if (qType === 'EXACT_ANSWER') {
        body = { answerText: 'Stack' };
      } else if (qType === 'KEYWORD_SHORT_ANSWER') {
        body = { answerText: 'Uses a linked list in each bucket' };
      } else if (qType === 'DESCRIPTIVE') {
        body = { answerText: 'BFS uses a queue while DFS uses recursion stack.' };
      }

      const saveRes = await request(app)
        .put(`/api/v1/sessions/${createdSessionId}/answers/${sq.id}`)
        .set('Authorization', `Bearer ${student1Token}`)
        .send(body);
      expect(saveRes.status).toBe(200);
    }

    // Stale version conflict test
    const firstSq = sessionData.sessionQuestions[0];
    const staleRes = await request(app)
      .put(`/api/v1/sessions/${createdSessionId}/answers/${firstSq.id}`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ answerText: 'stale', expectedVersion: 999 });
    expect(staleRes.status).toBe(409);
    expect(staleRes.body.error.code).toBe('ANSWER_VERSION_CONFLICT');

    // Concurrent idempotent submission
    const [sub1, sub2] = await Promise.all([
      request(app)
        .post(`/api/v1/sessions/${createdSessionId}/submit`)
        .set('Authorization', `Bearer ${student1Token}`),
      request(app)
        .post(`/api/v1/sessions/${createdSessionId}/submit`)
        .set('Authorization', `Bearer ${student1Token}`),
    ]);
    expect(sub1.status).toBe(200);
    expect(sub2.status).toBe(200);
    expect(sub1.body.data.status).toBe(SessionStatus.UNDER_REVIEW);

    // Editing answers after submission must fail with 409 SESSION_LOCKED
    const editAfterSubmit = await request(app)
      .put(`/api/v1/sessions/${createdSessionId}/answers/${firstSq.id}`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ answerText: 'tamper attempt' });
    expect(editAfterSubmit.status).toBe(409);

    // Attempting to publish while descriptive review is pending must be blocked
    await request(app)
      .post(`/api/v1/exams/${createdExamId}/close`)
      .set('Authorization', `Bearer ${faculty1Token}`);

    const blockedPublish = await request(app)
      .post(`/api/v1/exams/${createdExamId}/publish`)
      .set('Authorization', `Bearer ${faculty1Token}`);
    expect(blockedPublish.status).toBe(422);
    expect(blockedPublish.body.error.code).toBe('PENDING_MANUAL_REVIEWS');

    // Faculty 2 (unauthorized for CS101) cannot review this session
    const unauthReview = await request(app)
      .get(`/api/v1/evaluations/${createdSessionId}`)
      .set('Authorization', `Bearer ${faculty2Token}`);
    expect(unauthReview.status).toBe(403);

    // Faculty 1 fetches session evaluation and finds the pending descriptive answer
    const evalDetail = await request(app)
      .get(`/api/v1/evaluations/${createdSessionId}`)
      .set('Authorization', `Bearer ${faculty1Token}`);
    expect(evalDetail.status).toBe(200);
    const pendingSq = evalDetail.body.data.sessionQuestions.find(
      (q: any) => q.answer?.evaluationResult?.manualReviewRequired
    );
    manualEvalResultId = pendingSq.answer.evaluationResult.id;

    // Invalid score (> maxMarks) rejected
    const badScore = await request(app)
      .patch(`/api/v1/evaluations/results/${manualEvalResultId}/score`)
      .set('Authorization', `Bearer ${faculty1Token}`)
      .send({ awardedMarks: 10, reason: 'Exceeds max marks' });
    expect(badScore.status).toBe(400);

    // Valid manual review
    const reviewRes = await request(app)
      .post(`/api/v1/evaluations/${createdSessionId}/review`)
      .set('Authorization', `Bearer ${faculty1Token}`)
      .send({
        reviews: [
          {
            evaluationResultId: manualEvalResultId,
            awardedMarks: 2,
            reason: 'Accurately explained queue vs stack trade-offs.',
          },
        ],
      });
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.data.status).toBe(SessionStatus.EVALUATED);
    expect(reviewRes.body.data.totalScore).toBe(10);

    // Now publish succeeds
    const publishOk = await request(app)
      .post(`/api/v1/exams/${createdExamId}/publish`)
      .set('Authorization', `Bearer ${faculty1Token}`);
    expect(publishOk.status).toBe(200);
    expect(publishOk.body.data.status).toBe(ExamStatus.PUBLISHED);

    // Student 1 can now view published scorecard & exam report works for Faculty 1
    const stuReport = await request(app)
      .get(`/api/v1/reports/student/${student1Id}`)
      .set('Authorization', `Bearer ${student1Token}`);
    expect(stuReport.status).toBe(200);
    expect(stuReport.body.data.scorecard[0].totalScore).toBe(10);

    const examReport = await request(app)
      .get(`/api/v1/reports/exam/${createdExamId}`)
      .set('Authorization', `Bearer ${faculty1Token}`);
    expect(examReport.status).toBe(200);
    expect(examReport.body.data.summaryStats.passPercentage).toBe(100);
  });

  it('expires overdue open sessions via server-side expiration task', async () => {
    // Create a second exam for student2 and expire its session directly past deadline
    const now = new Date();
    const expExam = await request(app)
      .post('/api/v1/exams')
      .set('Authorization', `Bearer ${faculty1Token}`)
      .send({
        subjectId: subject1Id,
        title: 'Expiration Edge Test Exam',
        startTime: new Date(now.getTime() - 60000).toISOString(),
        endTime: new Date(now.getTime() + 3600000).toISOString(),
        duration: 10,
        questionCount: 5,
        maximumMarks: 10,
        passingMarks: 4,
        studentIds: [student2Id],
      });
    const expExamId = expExam.body.data.id;
    await request(app)
      .post(`/api/v1/exams/${expExamId}/schedule`)
      .set('Authorization', `Bearer ${faculty1Token}`);

    const startRes = await request(app)
      .post(`/api/v1/exams/${expExamId}/start`)
      .set('Authorization', `Bearer ${student2Token}`);
    const expSessionId = startRes.body.data.id;

    // Backdate expiresAt in DB to simulate server deadline passing
    await prisma.examSession.update({
      where: { id: expSessionId },
      data: { expiresAt: new Date(Date.now() - 5000) },
    });

    const expiredCount = await sessionsService.expireDueSessions(new Date());
    expect(expiredCount).toBe(1);

    const lateSubmit = await request(app)
      .post(`/api/v1/sessions/${expSessionId}/submit`)
      .set('Authorization', `Bearer ${student2Token}`);
    expect(lateSubmit.status).toBe(409);
    expect(lateSubmit.body.error.code).toBe('SESSION_EXPIRED');

    // Admin audit log check
    const logsRes = await request(app)
      .get('/api/v1/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.data.length).toBeGreaterThan(0);
  });
});
