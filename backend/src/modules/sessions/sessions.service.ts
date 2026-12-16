import { EvaluationStatus, ExamStatus, Prisma, Role, SessionStatus } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import { env } from '../../config/env';
import { prisma } from '../../config/prisma';
import { evaluationEngine } from '../../evaluation/EvaluationEngine';
import {
  EvaluationRuleSnapshot,
  QuestionSnapshot,
} from '../../evaluation/types';
import { academicRepository } from '../../repositories/academic.repository';
import { auditRepository } from '../../repositories/audit.repository';
import { questionRepository } from '../../repositories/question.repository';
import { sessionRepository } from '../../repositories/session.repository';
import { ApiError } from '../../utils/ApiError';
import {
  QuestionBankCandidate,
  questionSelectionService,
} from '../selection/questionSelection.service';

export class SessionsService {
  private sanitizeSessionForStudent<
    T extends {
      examination: { status: ExamStatus };
      sessionQuestions: Array<{
        id: string;
        originalQuestionId: string;
        questionOrder: number;
        maximumMarks: number;
        questionSnapshot: unknown;
        evaluationRuleSnapshot?: unknown;
        answer?: {
          id: string;
          answerText: string | null;
          selectedOptionId: string | null;
          recordingReference: string | null;
          recordingMimeType: string | null;
          recordingDurationSec: number | null;
          savedAt: Date;
          version: number;
          evaluationResult?: {
            id: string;
            awardedMarks: number;
            maximumMarks: number;
            explanation: string;
            matchedRules: unknown;
            manualReviewRequired: boolean;
            evaluationStatus: EvaluationStatus;
            evaluatedAt: Date;
          } | null;
        } | null;
      }>;
    },
  >(session: T) {
    const isPublished = session.examination.status === ExamStatus.PUBLISHED;

    return {
      ...session,
      totalScore: isPublished ? (session as unknown as { totalScore: number | null }).totalScore : null,
      sessionQuestions: session.sessionQuestions.map((sq) => {
        const snapshot = sq.questionSnapshot as QuestionSnapshot;
        return {
          id: sq.id,
          originalQuestionId: sq.originalQuestionId,
          questionOrder: sq.questionOrder,
          maximumMarks: sq.maximumMarks,
          questionSnapshot: {
            id: snapshot.id,
            topic: snapshot.topic,
            questionText: snapshot.questionText,
            questionType: snapshot.questionType,
            difficulty: snapshot.difficulty,
            maximumMarks: snapshot.maximumMarks,
            options: (snapshot.options ?? []).map((opt) => ({
              id: opt.id,
              label: opt.label,
              optionText: opt.optionText,
            })),
          },
          // Never return evaluationRuleSnapshot to students
          answer: sq.answer
            ? {
                id: sq.answer.id,
                answerText: sq.answer.answerText,
                selectedOptionId: sq.answer.selectedOptionId,
                recordingReference: sq.answer.recordingReference,
                recordingMimeType: sq.answer.recordingMimeType,
                recordingDurationSec: sq.answer.recordingDurationSec,
                savedAt: sq.answer.savedAt,
                version: sq.answer.version,
                evaluationResult: isPublished ? sq.answer.evaluationResult ?? null : null,
              }
            : null,
        };
      }),
    };
  }

  async startExam(examId: string, studentId: string) {
    const now = new Date();

    const executeStart = async () => {
      return prisma.$transaction(
        async (tx) => {
          const exam = await tx.examination.findUnique({
            where: { id: examId },
            include: {
              enrollments: { where: { studentId } },
            },
          });

          if (!exam) {
            throw ApiError.notFound('Examination not found', 'EXAM_NOT_FOUND');
          }

          if (exam.enrollments.length === 0) {
            throw ApiError.forbidden(
              'You are not enrolled in this examination',
              'NOT_ENROLLED_IN_EXAM'
            );
          }

          if (
            exam.status === ExamStatus.DRAFT ||
            exam.status === ExamStatus.CANCELLED ||
            exam.status === ExamStatus.CLOSED ||
            exam.status === ExamStatus.EVALUATED ||
            exam.status === ExamStatus.PUBLISHED
          ) {
            throw ApiError.unprocessable(
              `Examination is not open for starting (status: ${exam.status})`,
              'EXAM_NOT_ACTIVE'
            );
          }

          if (now < exam.startTime) {
            throw ApiError.unprocessable(
              'Examination has not started yet',
              'EXAM_NOT_STARTED'
            );
          }

          if (now > exam.endTime) {
            throw ApiError.unprocessable(
              'Examination window has ended',
              'EXAM_WINDOW_ENDED'
            );
          }

          if (exam.status === ExamStatus.SCHEDULED) {
            await tx.examination.update({
              where: { id: exam.id },
              data: { status: ExamStatus.ACTIVE },
            });
          }

          const existingSessions = await tx.examSession.findMany({
            where: { examinationId: exam.id, studentId },
            orderBy: { attemptNumber: 'asc' },
          });

          // Resume open unexpired session if one exists
          const openSession = existingSessions.find(
            (s) => s.status === SessionStatus.CREATED || s.status === SessionStatus.IN_PROGRESS
          );

          if (openSession) {
            if (openSession.expiresAt > now) {
              const fullExisting = await tx.examSession.findUniqueOrThrow({
                where: { id: openSession.id },
                include: {
                  examination: {
                    include: { subject: { select: { id: true, name: true, code: true } } },
                  },
                  sessionQuestions: {
                    orderBy: { questionOrder: 'asc' },
                    include: { answer: { include: { evaluationResult: true } } },
                  },
                },
              });
              return { session: fullExisting, resumed: true };
            }

            // Expire stale open session before checking attempts
            await this.expireSessionInTx(openSession.id, tx);
          }

          if (existingSessions.length >= exam.maximumAttempts) {
            throw ApiError.conflict(
              `Maximum allowed attempts (${exam.maximumAttempts}) reached for this examination`,
              'MAX_ATTEMPTS_REACHED'
            );
          }

          const eligibleQuestions = await questionRepository.findEligibleForSelection(
            exam.subjectId,
            tx
          );

          const examConfig = (exam.configuration ?? {}) as {
            difficultyDistribution?: Partial<Record<'EASY' | 'MEDIUM' | 'HARD', number>>;
            topicDistribution?: Record<string, number>;
            randomizeOrder?: boolean;
          };

          const selectedSnapshots = questionSelectionService.selectQuestions(
            eligibleQuestions as unknown as QuestionBankCandidate[],
            {
              questionCount: exam.questionCount,
              difficultyDistribution: examConfig.difficultyDistribution,
              topicDistribution: examConfig.topicDistribution,
              randomizeOrder: examConfig.randomizeOrder ?? true,
            }
          );

          const attemptNumber = existingSessions.length + 1;
          const durationExpiresAt = new Date(now.getTime() + exam.duration * 60 * 1000);
          const expiresAt = new Date(Math.min(exam.endTime.getTime(), durationExpiresAt.getTime()));

          const createdSession = await tx.examSession.create({
            data: {
              examinationId: exam.id,
              studentId,
              attemptNumber,
              startTime: now,
              expiresAt,
              status: SessionStatus.CREATED,
              sessionQuestions: {
                create: selectedSnapshots.map((s) => ({
                  originalQuestionId: s.originalQuestionId,
                  questionSnapshot: s.questionSnapshot as unknown as Prisma.InputJsonValue,
                  evaluationRuleSnapshot:
                    s.evaluationRuleSnapshot as unknown as Prisma.InputJsonValue,
                  questionOrder: s.questionOrder,
                  maximumMarks: s.maximumMarks,
                })),
              },
            },
            include: {
              examination: {
                include: { subject: { select: { id: true, name: true, code: true } } },
              },
              sessionQuestions: {
                orderBy: { questionOrder: 'asc' },
                include: { answer: { include: { evaluationResult: true } } },
              },
            },
          });

          await auditRepository.create(
            {
              userId: studentId,
              action: 'EXAM_SESSION_CREATED',
              entityType: 'ExamSession',
              entityId: createdSession.id,
              metadata: { examinationId: exam.id, attemptNumber },
            },
            tx
          );

          return { session: createdSession, resumed: false };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      );
    };

    try {
      const result = await executeStart();
      return {
        resumed: result.resumed,
        session: this.sanitizeSessionForStudent(result.session),
      };
    } catch (err) {
      // Handle concurrent duplicate start request race safely
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        (err.code === 'P2002' || err.code === 'P2034')
      ) {
        const existing = await prisma.examSession.findFirst({
          where: {
            examinationId: examId,
            studentId,
            status: { in: [SessionStatus.CREATED, SessionStatus.IN_PROGRESS] },
          },
          include: {
            examination: {
              include: { subject: { select: { id: true, name: true, code: true } } },
            },
            sessionQuestions: {
              orderBy: { questionOrder: 'asc' },
              include: { answer: { include: { evaluationResult: true } } },
            },
          },
          orderBy: { attemptNumber: 'desc' },
        });
        if (existing) {
          return {
            resumed: true,
            session: this.sanitizeSessionForStudent(existing),
          };
        }
        throw ApiError.conflict(
          'Concurrent session start detected. Please retry.',
          'CONCURRENT_SESSION_CONFLICT'
        );
      }
      throw err;
    }
  }

  async getSession(sessionId: string, actor: { id: string; role: Role }) {
    const session = await sessionRepository.findById(sessionId);
    if (!session) {
      throw ApiError.notFound('Examination session not found', 'SESSION_NOT_FOUND');
    }

    if (actor.role === Role.STUDENT) {
      if (session.studentId !== actor.id) {
        throw ApiError.forbidden('You cannot access another student session', 'FORBIDDEN_SESSION_ACCESS');
      }
      // Auto-expire if past deadline while still open
      if (
        (session.status === SessionStatus.CREATED || session.status === SessionStatus.IN_PROGRESS) &&
        new Date() > session.expiresAt
      ) {
        await this.expireSingleSession(session.id);
        const refreshed = await sessionRepository.findById(sessionId);
        return this.sanitizeSessionForStudent(refreshed!);
      }
      return this.sanitizeSessionForStudent(session);
    }

    if (actor.role === Role.FACULTY) {
      const assigned = await academicRepository.isFacultyAssignedToSubject(
        actor.id,
        session.examination.subjectId
      );
      if (!assigned) {
        throw ApiError.forbidden('You are not assigned to this subject', 'SUBJECT_ACCESS_DENIED');
      }
    }

    return session;
  }

  async getSessionStatus(sessionId: string, actor: { id: string; role: Role }) {
    const session = await prisma.examSession.findUnique({
      where: { id: sessionId },
      include: { examination: { select: { subjectId: true } } },
    });
    if (!session) {
      throw ApiError.notFound('Session not found', 'SESSION_NOT_FOUND');
    }

    if (actor.role === Role.STUDENT && session.studentId !== actor.id) {
      throw ApiError.forbidden('Access denied', 'FORBIDDEN_SESSION_ACCESS');
    }
    if (actor.role === Role.FACULTY) {
      const assigned = await academicRepository.isFacultyAssignedToSubject(
        actor.id,
        session.examination.subjectId
      );
      if (!assigned) {
        throw ApiError.forbidden('Subject access denied', 'SUBJECT_ACCESS_DENIED');
      }
    }

    const now = new Date();
    let currentStatus = session.status;
    if (
      (currentStatus === SessionStatus.CREATED || currentStatus === SessionStatus.IN_PROGRESS) &&
      now > session.expiresAt
    ) {
      await this.expireSingleSession(session.id);
      currentStatus = SessionStatus.EXPIRED;
    }

    const remainingSeconds = Math.max(
      0,
      Math.floor((session.expiresAt.getTime() - now.getTime()) / 1000)
    );

    return {
      sessionId: session.id,
      status: currentStatus,
      startTime: session.startTime,
      expiresAt: session.expiresAt,
      submittedAt: session.submittedAt,
      remainingSeconds:
        currentStatus === SessionStatus.CREATED || currentStatus === SessionStatus.IN_PROGRESS
          ? remainingSeconds
          : 0,
    };
  }

  async saveAnswer(
    sessionId: string,
    questionId: string,
    studentId: string,
    payload: {
      answerText?: string | null;
      selectedOptionId?: string | null;
      expectedVersion?: number;
    }
  ) {
    const session = await sessionRepository.findById(sessionId);
    if (!session) {
      throw ApiError.notFound('Examination session not found', 'SESSION_NOT_FOUND');
    }
    if (session.studentId !== studentId) {
      throw ApiError.forbidden('You cannot modify another student session', 'FORBIDDEN_SESSION_ACCESS');
    }

    if (session.status !== SessionStatus.CREATED && session.status !== SessionStatus.IN_PROGRESS) {
      throw ApiError.conflict(
        `Answers cannot be modified when session status is ${session.status}`,
        'SESSION_LOCKED'
      );
    }

    const now = new Date();
    if (now > session.expiresAt) {
      await this.expireSingleSession(session.id);
      throw ApiError.conflict('Examination session deadline has expired', 'SESSION_EXPIRED');
    }

    const sessionQuestion = session.sessionQuestions.find(
      (sq) => sq.id === questionId || sq.originalQuestionId === questionId
    );
    if (!sessionQuestion) {
      throw ApiError.notFound('Question is not part of this session', 'SESSION_QUESTION_NOT_FOUND');
    }

    if (session.status === SessionStatus.CREATED) {
      await prisma.examSession.updateMany({
        where: { id: session.id, status: SessionStatus.CREATED },
        data: { status: SessionStatus.IN_PROGRESS },
      });
    }

    const saved = await sessionRepository.upsertAnswer({
      sessionQuestionId: sessionQuestion.id,
      answerText: payload.answerText,
      selectedOptionId: payload.selectedOptionId,
      expectedVersion: payload.expectedVersion,
    });

    if (!saved) {
      throw ApiError.conflict(
        'Answer was modified concurrently. Please refresh and retry.',
        'ANSWER_VERSION_CONFLICT'
      );
    }

    return saved;
  }

  async attachRecording(
    sessionId: string,
    questionId: string,
    studentId: string,
    file: Express.Multer.File,
    durationSec?: number
  ) {
    const session = await sessionRepository.findById(sessionId);
    if (!session) {
      this.safeDeleteFile(file.path);
      throw ApiError.notFound('Session not found', 'SESSION_NOT_FOUND');
    }
    if (session.studentId !== studentId) {
      this.safeDeleteFile(file.path);
      throw ApiError.forbidden('Access denied', 'FORBIDDEN_SESSION_ACCESS');
    }
    if (session.status !== SessionStatus.CREATED && session.status !== SessionStatus.IN_PROGRESS) {
      this.safeDeleteFile(file.path);
      throw ApiError.conflict('Session is locked and no longer accepts recordings', 'SESSION_LOCKED');
    }
    if (new Date() > session.expiresAt) {
      this.safeDeleteFile(file.path);
      await this.expireSingleSession(session.id);
      throw ApiError.conflict('Session deadline has expired', 'SESSION_EXPIRED');
    }
    if (durationSec !== undefined && durationSec > env.MAX_RECORDING_SECONDS) {
      this.safeDeleteFile(file.path);
      throw ApiError.badRequest(
        `Recording duration exceeds limit of ${env.MAX_RECORDING_SECONDS} seconds`,
        'RECORDING_TOO_LONG'
      );
    }

    const sq = session.sessionQuestions.find(
      (q) => q.id === questionId || q.originalQuestionId === questionId
    );
    if (!sq) {
      this.safeDeleteFile(file.path);
      throw ApiError.notFound('Question not found in session', 'SESSION_QUESTION_NOT_FOUND');
    }

    const answer = await sessionRepository.attachRecording({
      sessionQuestionId: sq.id,
      recordingReference: path.basename(file.path),
      recordingMimeType: file.mimetype,
      recordingSizeBytes: file.size,
      recordingDurationSec: durationSec,
    });

    return answer;
  }

  async getRecordingFile(sessionId: string, questionId: string, actor: { id: string; role: Role }) {
    const session = await sessionRepository.findById(sessionId);
    if (!session) {
      throw ApiError.notFound('Session not found', 'SESSION_NOT_FOUND');
    }

    if (actor.role === Role.STUDENT && session.studentId !== actor.id) {
      throw ApiError.forbidden('Access denied to another student recording', 'FORBIDDEN_RECORDING_ACCESS');
    }

    if (actor.role === Role.FACULTY) {
      const assigned = await academicRepository.isFacultyAssignedToSubject(
        actor.id,
        session.examination.subjectId
      );
      if (!assigned) {
        throw ApiError.forbidden('You are not assigned to this subject', 'SUBJECT_ACCESS_DENIED');
      }
    }

    const sq = session.sessionQuestions.find(
      (q) => q.id === questionId || q.originalQuestionId === questionId
    );
    const ref = sq?.answer?.recordingReference;
    if (!ref) {
      throw ApiError.notFound('Recording not found for this question', 'RECORDING_NOT_FOUND');
    }

    // Prevent path traversal strictly by resolving basename inside UPLOAD_DIR
    const safeFilename = path.basename(ref);
    const uploadDir = path.resolve(env.UPLOAD_DIR);
    const fullPath = path.resolve(uploadDir, safeFilename);
    if (!fullPath.startsWith(uploadDir)) {
      throw ApiError.forbidden('Invalid recording path', 'INVALID_RECORDING_PATH');
    }
    if (!fs.existsSync(fullPath)) {
      throw ApiError.notFound('Recording file missing from storage', 'RECORDING_FILE_MISSING');
    }

    return {
      filePath: fullPath,
      mimeType: sq?.answer?.recordingMimeType || 'audio/webm',
    };
  }

  private safeDeleteFile(filePath: string) {
    try {
      if (filePath && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch {
      // Non-fatal cleanup
    }
  }

  async submitSession(sessionId: string, studentId: string) {
    const existing = await sessionRepository.findById(sessionId);
    if (!existing) {
      throw ApiError.notFound('Examination session not found', 'SESSION_NOT_FOUND');
    }
    if (existing.studentId !== studentId) {
      throw ApiError.forbidden('You cannot submit another student session', 'FORBIDDEN_SESSION_ACCESS');
    }

    // Idempotent return if already submitted/reviewed/evaluated
    if (
      existing.status === SessionStatus.SUBMITTED ||
      existing.status === SessionStatus.UNDER_REVIEW ||
      existing.status === SessionStatus.EVALUATED
    ) {
      return {
        alreadySubmitted: true,
        session: this.sanitizeSessionForStudent(existing),
      };
    }

    if (existing.status === SessionStatus.EXPIRED) {
      throw ApiError.conflict('Session has already expired', 'SESSION_EXPIRED');
    }

    const now = new Date();
    if (now > existing.expiresAt) {
      await this.expireSingleSession(existing.id);
      throw ApiError.conflict('Examination deadline has passed; session expired', 'SESSION_EXPIRED');
    }

    const submitted = await prisma.$transaction(async (tx) => {
      const locked = await tx.examSession.updateMany({
        where: {
          id: existing.id,
          version: existing.version,
          status: { in: [SessionStatus.CREATED, SessionStatus.IN_PROGRESS] },
        },
        data: {
          status: SessionStatus.SUBMITTED,
          submittedAt: now,
          version: { increment: 1 },
        },
      });

      if (locked.count === 0) {
        // Concurrent submission occurred; fetch latest state
        const latest = await tx.examSession.findUniqueOrThrow({
          where: { id: existing.id },
          include: {
            examination: {
              include: { subject: { select: { id: true, name: true, code: true } } },
            },
            sessionQuestions: {
              orderBy: { questionOrder: 'asc' },
              include: { answer: { include: { evaluationResult: true } } },
            },
          },
        });
        return { session: latest, alreadySubmitted: true };
      }

      const evaluationSummary = await this.evaluateSessionQuestionsInTx(existing.id, tx);

      const finalStatus = evaluationSummary.anyManualReview
        ? SessionStatus.UNDER_REVIEW
        : SessionStatus.EVALUATED;

      const updatedSession = await tx.examSession.update({
        where: { id: existing.id },
        data: {
          status: finalStatus,
          totalScore: evaluationSummary.totalScore,
          version: { increment: 1 },
        },
        include: {
          examination: {
            include: { subject: { select: { id: true, name: true, code: true } } },
          },
          sessionQuestions: {
            orderBy: { questionOrder: 'asc' },
            include: { answer: { include: { evaluationResult: true } } },
          },
        },
      });

      await auditRepository.create(
        {
          userId: studentId,
          action: 'EXAM_SESSION_SUBMITTED',
          entityType: 'ExamSession',
          entityId: existing.id,
          metadata: {
            examinationId: existing.examinationId,
            status: finalStatus,
            totalScore: evaluationSummary.totalScore,
          },
        },
        tx
      );

      return { session: updatedSession, alreadySubmitted: false };
    });

    return {
      alreadySubmitted: submitted.alreadySubmitted,
      session: this.sanitizeSessionForStudent(submitted.session),
    };
  }

  private async evaluateSessionQuestionsInTx(
    sessionId: string,
    tx: Prisma.TransactionClient
  ): Promise<{ totalScore: number; anyManualReview: boolean }> {
    const questions = await tx.sessionQuestion.findMany({
      where: { sessionId },
      orderBy: { questionOrder: 'asc' },
      include: { answer: true },
    });

    let totalScore = 0;
    let anyManualReview = false;

    for (const sq of questions) {
      let answer = sq.answer;
      if (!answer) {
        answer = await tx.answer.create({
          data: {
            sessionQuestionId: sq.id,
            answerText: null,
            selectedOptionId: null,
            savedAt: new Date(),
            version: 1,
          },
        });
      }

      const qSnapshot = sq.questionSnapshot as unknown as QuestionSnapshot;
      const ruleSnapshot = sq.evaluationRuleSnapshot as unknown as EvaluationRuleSnapshot;

      const result = evaluationEngine.evaluateAnswer(
        {
          answerText: answer.answerText,
          selectedOptionId: answer.selectedOptionId,
          recordingReference: answer.recordingReference,
        },
        qSnapshot,
        ruleSnapshot
      );

      await tx.evaluationResult.upsert({
        where: { answerId: answer.id },
        create: {
          answerId: answer.id,
          awardedMarks: result.awardedMarks,
          maximumMarks: result.maximumMarks,
          explanation: result.explanation,
          matchedRules: result.matchedRules as unknown as Prisma.InputJsonValue,
          manualReviewRequired: result.manualReviewRequired,
          evaluationStatus: result.evaluationStatus,
          evaluatedAt: new Date(),
        },
        update: {
          awardedMarks: result.awardedMarks,
          maximumMarks: result.maximumMarks,
          explanation: result.explanation,
          matchedRules: result.matchedRules as unknown as Prisma.InputJsonValue,
          manualReviewRequired: result.manualReviewRequired,
          evaluationStatus: result.evaluationStatus,
          evaluatedAt: new Date(),
        },
      });

      totalScore += result.awardedMarks;
      if (result.manualReviewRequired || result.evaluationStatus === EvaluationStatus.PENDING_REVIEW) {
        anyManualReview = true;
      }
    }

    return {
      totalScore: Math.round(totalScore * 100) / 100,
      anyManualReview,
    };
  }

  private async expireSessionInTx(sessionId: string, tx: Prisma.TransactionClient) {
    const updated = await tx.examSession.updateMany({
      where: {
        id: sessionId,
        status: { in: [SessionStatus.CREATED, SessionStatus.IN_PROGRESS] },
      },
      data: {
        status: SessionStatus.EXPIRED,
        version: { increment: 1 },
      },
    });
    if (updated.count === 0) return false;

    const evalSummary = await this.evaluateSessionQuestionsInTx(sessionId, tx);
    await tx.examSession.update({
      where: { id: sessionId },
      data: { totalScore: evalSummary.totalScore },
    });

    await auditRepository.create(
      {
        action: 'EXAM_SESSION_EXPIRED',
        entityType: 'ExamSession',
        entityId: sessionId,
        metadata: { totalScore: evalSummary.totalScore },
      },
      tx
    );

    return true;
  }

  async expireSingleSession(sessionId: string) {
    return prisma.$transaction((tx) => this.expireSessionInTx(sessionId, tx));
  }

  async expireDueSessions(now = new Date()): Promise<number> {
    const dueSessions = await prisma.examSession.findMany({
      where: {
        status: { in: [SessionStatus.CREATED, SessionStatus.IN_PROGRESS] },
        expiresAt: { lte: now },
      },
      select: { id: true },
      take: 100,
    });

    let expiredCount = 0;
    for (const s of dueSessions) {
      const didExpire = await this.expireSingleSession(s.id);
      if (didExpire) expiredCount += 1;
    }
    return expiredCount;
  }

  async listStudentHistory(studentId: string) {
    const sessions = await sessionRepository.findStudentHistory(studentId);
    return sessions.map((s) => ({
      ...s,
      totalScore: s.examination.status === ExamStatus.PUBLISHED ? s.totalScore : null,
    }));
  }

  async listActiveSessions(actor: { id: string; role: Role }) {
    let subjectIds: string[] | undefined;
    if (actor.role === Role.FACULTY) {
      const assignments = await prisma.facultyAssignment.findMany({
        where: { facultyId: actor.id },
        select: { subjectId: true },
      });
      subjectIds = assignments.map((a) => a.subjectId);
      if (subjectIds.length === 0) return [];
    }
    return sessionRepository.findActiveSessions(subjectIds);
  }

  async listSessionsByExam(examId: string, actor: { id: string; role: Role }) {
    const exam = await prisma.examination.findUnique({ where: { id: examId } });
    if (!exam) {
      throw ApiError.notFound('Examination not found', 'EXAM_NOT_FOUND');
    }
    if (actor.role === Role.FACULTY) {
      const assigned = await academicRepository.isFacultyAssignedToSubject(actor.id, exam.subjectId);
      if (!assigned) {
        throw ApiError.forbidden('Subject access denied', 'SUBJECT_ACCESS_DENIED');
      }
    }
    return sessionRepository.findSessionsByExam(examId);
  }
}

export const sessionsService = new SessionsService();
