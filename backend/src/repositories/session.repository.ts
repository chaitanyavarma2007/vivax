import { Prisma, SessionStatus } from '@prisma/client';
import { prisma } from '../config/prisma';

export class SessionRepository {
  async findById(id: string) {
    return prisma.examSession.findUnique({
      where: { id },
      include: {
        examination: {
          include: {
            subject: { select: { id: true, name: true, code: true } },
          },
        },
        student: { select: { id: true, name: true, email: true } },
        sessionQuestions: {
          orderBy: { questionOrder: 'asc' },
          include: {
            answer: {
              include: {
                evaluationResult: {
                  include: {
                    revisions: {
                      orderBy: { createdAt: 'desc' },
                      include: {
                        modifier: { select: { id: true, name: true, email: true } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
  }

  async findStudentSessionsForExam(examinationId: string, studentId: string) {
    return prisma.examSession.findMany({
      where: { examinationId, studentId },
      orderBy: { attemptNumber: 'asc' },
      include: {
        sessionQuestions: {
          orderBy: { questionOrder: 'asc' },
          include: { answer: true },
        },
      },
    });
  }

  async findStudentHistory(studentId: string) {
    return prisma.examSession.findMany({
      where: { studentId },
      include: {
        examination: {
          include: {
            subject: { select: { id: true, name: true, code: true } },
          },
        },
        _count: { select: { sessionQuestions: true } },
      },
      orderBy: { startTime: 'desc' },
    });
  }

  async findSessionsByExam(examinationId: string) {
    return prisma.examSession.findMany({
      where: { examinationId },
      include: {
        student: { select: { id: true, name: true, email: true } },
        sessionQuestions: {
          orderBy: { questionOrder: 'asc' },
          include: {
            answer: {
              include: { evaluationResult: true },
            },
          },
        },
      },
      orderBy: [{ studentId: 'asc' }, { attemptNumber: 'asc' }],
    });
  }

  async findActiveSessions(subjectIds?: string[]) {
    return prisma.examSession.findMany({
      where: {
        status: { in: [SessionStatus.CREATED, SessionStatus.IN_PROGRESS] },
        ...(subjectIds ? { examination: { subjectId: { in: subjectIds } } } : {}),
      },
      include: {
        student: { select: { id: true, name: true, email: true } },
        examination: {
          include: {
            subject: { select: { id: true, name: true, code: true } },
          },
        },
        _count: { select: { sessionQuestions: true } },
      },
      orderBy: { startTime: 'desc' },
    });
  }

  async upsertAnswer(params: {
    sessionQuestionId: string;
    answerText?: string | null;
    selectedOptionId?: string | null;
    expectedVersion?: number;
  }) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.answer.findUnique({
        where: { sessionQuestionId: params.sessionQuestionId },
      });

      if (!existing) {
        return tx.answer.create({
          data: {
            sessionQuestionId: params.sessionQuestionId,
            answerText: params.answerText ?? null,
            selectedOptionId: params.selectedOptionId ?? null,
            savedAt: new Date(),
            version: 1,
          },
        });
      }

      if (params.expectedVersion !== undefined && existing.version !== params.expectedVersion) {
        return null;
      }

      return tx.answer.update({
        where: { id: existing.id },
        data: {
          ...(params.answerText !== undefined ? { answerText: params.answerText } : {}),
          ...(params.selectedOptionId !== undefined ? { selectedOptionId: params.selectedOptionId } : {}),
          savedAt: new Date(),
          version: { increment: 1 },
        },
      });
    });
  }

  async attachRecording(params: {
    sessionQuestionId: string;
    recordingReference: string;
    recordingMimeType: string;
    recordingSizeBytes: number;
    recordingDurationSec?: number;
  }) {
    return prisma.answer.upsert({
      where: { sessionQuestionId: params.sessionQuestionId },
      create: {
        sessionQuestionId: params.sessionQuestionId,
        recordingReference: params.recordingReference,
        recordingMimeType: params.recordingMimeType,
        recordingSizeBytes: params.recordingSizeBytes,
        recordingDurationSec: params.recordingDurationSec ?? null,
        savedAt: new Date(),
        version: 1,
      },
      update: {
        recordingReference: params.recordingReference,
        recordingMimeType: params.recordingMimeType,
        recordingSizeBytes: params.recordingSizeBytes,
        ...(params.recordingDurationSec !== undefined
          ? { recordingDurationSec: params.recordingDurationSec }
          : {}),
        savedAt: new Date(),
        version: { increment: 1 },
      },
    });
  }

  async findExpiredOpenSessions(now: Date, tx: Prisma.TransactionClient = prisma) {
    return tx.examSession.findMany({
      where: {
        status: { in: [SessionStatus.CREATED, SessionStatus.IN_PROGRESS] },
        expiresAt: { lte: now },
      },
      include: {
        sessionQuestions: {
          orderBy: { questionOrder: 'asc' },
          include: { answer: true },
        },
      },
    });
  }
}

export const sessionRepository = new SessionRepository();
