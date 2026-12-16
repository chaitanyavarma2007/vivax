import { EvaluationStatus, ExamStatus, Role, SessionStatus } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { QuestionSnapshot } from '../../evaluation/types';
import { academicRepository } from '../../repositories/academic.repository';
import { ApiError } from '../../utils/ApiError';
import { toCsv } from '../../utils/csv';

export class ReportsService {
  async getDashboardSummary(actor: { id: string; role: Role }) {
    if (actor.role === Role.ADMINISTRATOR) {
      const [
        totalUsers,
        activeStudents,
        activeFaculty,
        totalDepartments,
        totalSubjects,
        totalQuestions,
        examsByStatus,
        activeSessionsCount,
        pendingReviewsCount,
        recentAuditLogs,
      ] = await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { role: Role.STUDENT, isActive: true } }),
        prisma.user.count({ where: { role: Role.FACULTY, isActive: true } }),
        prisma.department.count(),
        prisma.subject.count(),
        prisma.question.count({ where: { isActive: true } }),
        prisma.examination.groupBy({ by: ['status'], _count: { _all: true } }),
        prisma.examSession.count({
          where: { status: { in: [SessionStatus.CREATED, SessionStatus.IN_PROGRESS] } },
        }),
        prisma.examSession.count({ where: { status: SessionStatus.UNDER_REVIEW } }),
        prisma.auditLog.findMany({
          take: 10,
          orderBy: { timestamp: 'desc' },
          include: { user: { select: { id: true, name: true, role: true } } },
        }),
      ]);

      return {
        role: Role.ADMINISTRATOR,
        metrics: {
          totalUsers,
          activeStudents,
          activeFaculty,
          totalDepartments,
          totalSubjects,
          totalQuestions,
          activeSessionsCount,
          pendingReviewsCount,
        },
        examsByStatus: examsByStatus.map((e) => ({ status: e.status, count: e._count._all })),
        recentAuditLogs,
      };
    }

    if (actor.role === Role.FACULTY) {
      const assignments = await prisma.facultyAssignment.findMany({
        where: { facultyId: actor.id },
        include: { subject: { select: { id: true, name: true, code: true } } },
      });
      const subjectIds = assignments.map((a) => a.subjectId);

      if (subjectIds.length === 0) {
        return {
          role: Role.FACULTY,
          assignedSubjects: [],
          metrics: {
            totalQuestions: 0,
            totalExams: 0,
            activeSessionsCount: 0,
            pendingReviewsCount: 0,
          },
          upcomingExams: [],
        };
      }

      const [totalQuestions, totalExams, activeSessionsCount, pendingReviewsCount, upcomingExams] =
        await Promise.all([
          prisma.question.count({ where: { subjectId: { in: subjectIds }, isActive: true } }),
          prisma.examination.count({ where: { subjectId: { in: subjectIds } } }),
          prisma.examSession.count({
            where: {
              status: { in: [SessionStatus.CREATED, SessionStatus.IN_PROGRESS] },
              examination: { subjectId: { in: subjectIds } },
            },
          }),
          prisma.examSession.count({
            where: {
              status: SessionStatus.UNDER_REVIEW,
              examination: { subjectId: { in: subjectIds } },
            },
          }),
          prisma.examination.findMany({
            where: {
              subjectId: { in: subjectIds },
              status: { in: [ExamStatus.SCHEDULED, ExamStatus.ACTIVE] },
            },
            include: {
              subject: { select: { id: true, name: true, code: true } },
              _count: { select: { enrollments: true, sessions: true } },
            },
            orderBy: { startTime: 'asc' },
            take: 5,
          }),
        ]);

      return {
        role: Role.FACULTY,
        assignedSubjects: assignments.map((a) => a.subject),
        metrics: {
          totalQuestions,
          totalExams,
          activeSessionsCount,
          pendingReviewsCount,
        },
        upcomingExams,
      };
    }

    // STUDENT dashboard
    const [enrollments, upcomingExams, sessions] = await Promise.all([
      prisma.enrollment.findMany({
        where: { studentId: actor.id },
        include: { subject: { select: { id: true, name: true, code: true } } },
      }),
      prisma.examination.findMany({
        where: {
          enrollments: { some: { studentId: actor.id } },
          status: { in: [ExamStatus.SCHEDULED, ExamStatus.ACTIVE] },
        },
        include: {
          subject: { select: { id: true, name: true, code: true } },
        },
        orderBy: { startTime: 'asc' },
      }),
      prisma.examSession.findMany({
        where: { studentId: actor.id },
        include: {
          examination: {
            select: {
              id: true,
              title: true,
              status: true,
              maximumMarks: true,
              passingMarks: true,
              subject: { select: { name: true, code: true } },
            },
          },
        },
        orderBy: { startTime: 'desc' },
      }),
    ]);

    const publishedSessions = sessions.filter(
      (s) => s.examination.status === ExamStatus.PUBLISHED && s.totalScore !== null
    );
    const averageScorePercent =
      publishedSessions.length > 0
        ? Math.round(
            (publishedSessions.reduce(
              (acc, s) => acc + ((s.totalScore ?? 0) / s.examination.maximumMarks) * 100,
              0
            ) /
              publishedSessions.length) *
              10
          ) / 10
        : null;

    return {
      role: Role.STUDENT,
      enrolledSubjects: enrollments.map((e) => e.subject),
      metrics: {
        enrolledSubjectsCount: enrollments.length,
        upcomingExamsCount: upcomingExams.length,
        completedSessionsCount: sessions.filter(
          (s) => s.status !== SessionStatus.CREATED && s.status !== SessionStatus.IN_PROGRESS
        ).length,
        publishedResultsCount: publishedSessions.length,
        averageScorePercent,
      },
      upcomingExams,
      recentPublishedResults: publishedSessions.slice(0, 5),
    };
  }

  async getStudentReport(studentId: string, actor: { id: string; role: Role }) {
    if (actor.role === Role.STUDENT && actor.id !== studentId) {
      throw ApiError.forbidden('Students can only view their own report', 'FORBIDDEN_REPORT_ACCESS');
    }

    const student = await prisma.user.findUnique({
      where: { id: studentId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        department: { select: { name: true, code: true } },
      },
    });
    if (!student || student.role !== Role.STUDENT) {
      throw ApiError.notFound('Student not found', 'STUDENT_NOT_FOUND');
    }

    const sessions = await prisma.examSession.findMany({
      where: {
        studentId,
        ...(actor.role === Role.STUDENT
          ? { examination: { status: ExamStatus.PUBLISHED } }
          : {}),
      },
      include: {
        examination: {
          include: { subject: { select: { id: true, name: true, code: true } } },
        },
        sessionQuestions: {
          include: {
            answer: {
              include: { evaluationResult: true },
            },
          },
        },
      },
      orderBy: { startTime: 'asc' },
    });

    const evaluatedSessions = sessions.filter(
      (s) =>
        s.totalScore !== null &&
        (s.status === SessionStatus.EVALUATED ||
          (s.status === SessionStatus.EXPIRED &&
            s.examination.status === ExamStatus.PUBLISHED))
    );

    const topicMap = new Map<string, { topic: string; awarded: number; max: number; count: number }>();
    const difficultyMap = new Map<
      string,
      { difficulty: string; awarded: number; max: number; count: number }
    >();

    for (const s of evaluatedSessions) {
      for (const sq of s.sessionQuestions) {
        const snap = sq.questionSnapshot as unknown as QuestionSnapshot;
        const er = sq.answer?.evaluationResult;
        if (!er || er.evaluationStatus === EvaluationStatus.PENDING_REVIEW) continue;

        const tEntry = topicMap.get(snap.topic) ?? {
          topic: snap.topic,
          awarded: 0,
          max: 0,
          count: 0,
        };
        tEntry.awarded += er.awardedMarks;
        tEntry.max += er.maximumMarks;
        tEntry.count += 1;
        topicMap.set(snap.topic, tEntry);

        const dEntry = difficultyMap.get(snap.difficulty) ?? {
          difficulty: snap.difficulty,
          awarded: 0,
          max: 0,
          count: 0,
        };
        dEntry.awarded += er.awardedMarks;
        dEntry.max += er.maximumMarks;
        dEntry.count += 1;
        difficultyMap.set(snap.difficulty, dEntry);
      }
    }

    return {
      student,
      scorecard: sessions.map((s) => {
        const isPublished = s.examination.status === ExamStatus.PUBLISHED;
        const visibleScore = actor.role === Role.STUDENT && !isPublished ? null : s.totalScore;
        return {
          sessionId: s.id,
          examinationId: s.examinationId,
          examinationTitle: s.examination.title,
          subject: s.examination.subject,
          attemptNumber: s.attemptNumber,
          status: s.status,
          examStatus: s.examination.status,
          submittedAt: s.submittedAt,
          totalScore: visibleScore,
          maximumMarks: s.examination.maximumMarks,
          passingMarks: s.examination.passingMarks,
          passed:
            visibleScore !== null ? visibleScore >= s.examination.passingMarks : null,
          percentage:
            visibleScore !== null
              ? Math.round((visibleScore / s.examination.maximumMarks) * 1000) / 10
              : null,
        };
      }),
      topicPerformance: Array.from(topicMap.values()).map((t) => ({
        ...t,
        accuracyPercent: t.max > 0 ? Math.round((t.awarded / t.max) * 1000) / 10 : 0,
      })),
      difficultyPerformance: Array.from(difficultyMap.values()).map((d) => ({
        ...d,
        accuracyPercent: d.max > 0 ? Math.round((d.awarded / d.max) * 1000) / 10 : 0,
      })),
    };
  }

  async getExamReport(examId: string, actor: { id: string; role: Role }) {
    const exam = await prisma.examination.findUnique({
      where: { id: examId },
      include: {
        subject: { select: { id: true, name: true, code: true } },
        _count: { select: { enrollments: true } },
      },
    });
    if (!exam) {
      throw ApiError.notFound('Examination not found', 'EXAM_NOT_FOUND');
    }

    if (actor.role === Role.FACULTY) {
      const assigned = await academicRepository.isFacultyAssignedToSubject(actor.id, exam.subjectId);
      if (!assigned) {
        throw ApiError.forbidden('You are not assigned to this subject', 'SUBJECT_ACCESS_DENIED');
      }
    }

    const sessions = await prisma.examSession.findMany({
      where: { examinationId: examId },
      include: {
        student: { select: { id: true, name: true, email: true } },
        sessionQuestions: {
          include: {
            answer: {
              include: { evaluationResult: true },
            },
          },
        },
      },
      orderBy: [{ totalScore: 'desc' }, { submittedAt: 'asc' }],
    });

    const completedSessions = sessions.filter(
      (s) =>
        s.status === SessionStatus.EVALUATED ||
        (s.status === SessionStatus.EXPIRED &&
          !s.sessionQuestions.some(
            (sq) => sq.answer?.evaluationResult?.manualReviewRequired
          ))
    );

    const pendingEvaluationCount = sessions.filter(
      (s) =>
        s.status === SessionStatus.UNDER_REVIEW ||
        s.status === SessionStatus.SUBMITTED ||
        s.sessionQuestions.some((sq) => sq.answer?.evaluationResult?.manualReviewRequired)
    ).length;

    const inProgressCount = sessions.filter(
      (s) => s.status === SessionStatus.CREATED || s.status === SessionStatus.IN_PROGRESS
    ).length;

    const scores = completedSessions.map((s) => s.totalScore ?? 0);
    const totalCompleted = scores.length;
    const sum = scores.reduce((a, b) => a + b, 0);
    const averageScore = totalCompleted > 0 ? Math.round((sum / totalCompleted) * 100) / 100 : 0;
    const highestScore = totalCompleted > 0 ? Math.max(...scores) : 0;
    const lowestScore = totalCompleted > 0 ? Math.min(...scores) : 0;
    const passedCount = scores.filter((sc) => sc >= exam.passingMarks).length;
    const passPercentage =
      totalCompleted > 0 ? Math.round((passedCount / totalCompleted) * 1000) / 10 : 0;

    // Score distribution histogram (5 percentage buckets)
    const buckets = [
      { range: '0-20%', count: 0 },
      { range: '21-40%', count: 0 },
      { range: '41-60%', count: 0 },
      { range: '61-80%', count: 0 },
      { range: '81-100%', count: 0 },
    ];
    for (const sc of scores) {
      const pct = exam.maximumMarks > 0 ? (sc / exam.maximumMarks) * 100 : 0;
      if (pct <= 20) buckets[0].count += 1;
      else if (pct <= 40) buckets[1].count += 1;
      else if (pct <= 60) buckets[2].count += 1;
      else if (pct <= 80) buckets[3].count += 1;
      else buckets[4].count += 1;
    }

    const topicMap = new Map<string, { topic: string; awarded: number; max: number; count: number }>();
    const difficultyMap = new Map<
      string,
      { difficulty: string; awarded: number; max: number; count: number }
    >();
    const questionMap = new Map<
      string,
      {
        questionId: string;
        questionText: string;
        topic: string;
        difficulty: string;
        attempts: number;
        fullCorrectCount: number;
        partialCount: number;
        zeroCount: number;
        totalAwarded: number;
        maxMarks: number;
      }
    >();

    for (const s of completedSessions) {
      for (const sq of s.sessionQuestions) {
        const snap = sq.questionSnapshot as unknown as QuestionSnapshot;
        const er = sq.answer?.evaluationResult;
        if (!er) continue;

        const t = topicMap.get(snap.topic) ?? { topic: snap.topic, awarded: 0, max: 0, count: 0 };
        t.awarded += er.awardedMarks;
        t.max += er.maximumMarks;
        t.count += 1;
        topicMap.set(snap.topic, t);

        const d = difficultyMap.get(snap.difficulty) ?? {
          difficulty: snap.difficulty,
          awarded: 0,
          max: 0,
          count: 0,
        };
        d.awarded += er.awardedMarks;
        d.max += er.maximumMarks;
        d.count += 1;
        difficultyMap.set(snap.difficulty, d);

        const qEntry = questionMap.get(sq.originalQuestionId) ?? {
          questionId: sq.originalQuestionId,
          questionText: snap.questionText,
          topic: snap.topic,
          difficulty: snap.difficulty,
          attempts: 0,
          fullCorrectCount: 0,
          partialCount: 0,
          zeroCount: 0,
          totalAwarded: 0,
          maxMarks: er.maximumMarks,
        };
        qEntry.attempts += 1;
        qEntry.totalAwarded += er.awardedMarks;
        if (er.awardedMarks >= er.maximumMarks) qEntry.fullCorrectCount += 1;
        else if (er.awardedMarks > 0) qEntry.partialCount += 1;
        else qEntry.zeroCount += 1;
        questionMap.set(sq.originalQuestionId, qEntry);
      }
    }

    return {
      examination: exam,
      completionStats: {
        enrolledStudents: exam._count.enrollments,
        totalSessions: sessions.length,
        evaluatedSessions: totalCompleted,
        pendingEvaluationCount,
        inProgressCount,
      },
      summaryStats: {
        averageScore,
        highestScore,
        lowestScore,
        passedCount,
        passPercentage,
      },
      scoreDistribution: buckets,
      topicPerformance: Array.from(topicMap.values()).map((t) => ({
        ...t,
        accuracyPercent: t.max > 0 ? Math.round((t.awarded / t.max) * 1000) / 10 : 0,
      })),
      difficultyPerformance: Array.from(difficultyMap.values()).map((d) => ({
        ...d,
        accuracyPercent: d.max > 0 ? Math.round((d.awarded / d.max) * 1000) / 10 : 0,
      })),
      questionCorrectness: Array.from(questionMap.values()).map((q) => ({
        ...q,
        averageMarks: q.attempts > 0 ? Math.round((q.totalAwarded / q.attempts) * 100) / 100 : 0,
        correctnessRatePercent:
          q.attempts > 0 ? Math.round((q.fullCorrectCount / q.attempts) * 1000) / 10 : 0,
      })),
      studentResults: sessions.map((s) => ({
        sessionId: s.id,
        student: s.student,
        attemptNumber: s.attemptNumber,
        status: s.status,
        submittedAt: s.submittedAt,
        totalScore: s.totalScore,
        maximumMarks: exam.maximumMarks,
        passed: s.totalScore !== null ? s.totalScore >= exam.passingMarks : null,
      })),
    };
  }

  async exportExamReport(
    examId: string,
    format: 'csv' | 'html',
    actor: { id: string; role: Role }
  ) {
    const report = await this.getExamReport(examId, actor);

    if (format === 'html') {
      const rowsHtml = report.studentResults
        .map(
          (r) => `
          <tr>
            <td>${escapeHtml(r.student.name)}</td>
            <td>${escapeHtml(r.student.email)}</td>
            <td>${r.attemptNumber}</td>
            <td>${escapeHtml(r.status)}</td>
            <td>${r.totalScore ?? 'Pending'} / ${r.maximumMarks}</td>
            <td>${r.passed === null ? 'Pending' : r.passed ? 'PASS' : 'FAIL'}</td>
          </tr>`
        )
        .join('');

      const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(report.examination.title)} – VivaX Report</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 32px; }
    h1 { margin-bottom: 4px; }
    .meta { color: #475569; margin-bottom: 24px; }
    .cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
    .card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; }
    .card-label { font-size: 12px; color: #64748b; }
    .card-val { font-size: 20px; font-weight: 700; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; font-size: 14px; }
    th { background: #f1f5f9; }
  </style>
</head>
<body>
  <h1>${escapeHtml(report.examination.title)}</h1>
  <div class="meta">Subject: ${escapeHtml(report.examination.subject.name)} (${escapeHtml(report.examination.subject.code)}) | Passing Marks: ${report.examination.passingMarks} / ${report.examination.maximumMarks}</div>
  <div class="cards">
    <div class="card"><div class="card-label">Evaluated Sessions</div><div class="card-val">${report.completionStats.evaluatedSessions}</div></div>
    <div class="card"><div class="card-label">Average Score</div><div class="card-val">${report.summaryStats.averageScore}</div></div>
    <div class="card"><div class="card-label">Pass Percentage</div><div class="card-val">${report.summaryStats.passPercentage}%</div></div>
    <div class="card"><div class="card-label">Highest / Lowest</div><div class="card-val">${report.summaryStats.highestScore} / ${report.summaryStats.lowestScore}</div></div>
  </div>
  <table>
    <thead>
      <tr><th>Student Name</th><th>Email</th><th>Attempt</th><th>Status</th><th>Score</th><th>Outcome</th></tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`;
      return { contentType: 'text/html; charset=utf-8', filename: `exam-${examId}-report.html`, body: html };
    }

    const csv = toCsv(
      ['Student Name', 'Student Email', 'Attempt', 'Status', 'Total Score', 'Maximum Marks', 'Outcome', 'Submitted At'],
      report.studentResults.map((r) => [
        r.student.name,
        r.student.email,
        r.attemptNumber,
        r.status,
        r.totalScore ?? '',
        r.maximumMarks,
        r.passed === null ? 'PENDING' : r.passed ? 'PASS' : 'FAIL',
        r.submittedAt ? r.submittedAt.toISOString() : '',
      ])
    );

    return { contentType: 'text/csv; charset=utf-8', filename: `exam-${examId}-report.csv`, body: csv };
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const reportsService = new ReportsService();
