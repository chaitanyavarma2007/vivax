import { EvaluationStatus, Prisma, SessionStatus } from '@prisma/client';
import { prisma } from '../config/prisma';

export class EvaluationRepository {
  async findResultById(id: string) {
    return prisma.evaluationResult.findUnique({
      where: { id },
      include: {
        answer: {
          include: {
            sessionQuestion: {
              include: {
                session: {
                  include: {
                    examination: true,
                    student: { select: { id: true, name: true, email: true } },
                  },
                },
              },
            },
          },
        },
        revisions: {
          orderBy: { createdAt: 'desc' },
          include: {
            modifier: { select: { id: true, name: true, email: true } },
          },
        },
      },
    });
  }

  async findPendingReviewSessions(subjectIds?: string[]) {
    return prisma.examSession.findMany({
      where: {
        status: SessionStatus.UNDER_REVIEW,
        ...(subjectIds ? { examination: { subjectId: { in: subjectIds } } } : {}),
      },
      include: {
        student: { select: { id: true, name: true, email: true } },
        examination: {
          include: {
            subject: { select: { id: true, name: true, code: true } },
          },
        },
        sessionQuestions: {
          include: {
            answer: {
              include: { evaluationResult: true },
            },
          },
        },
      },
      orderBy: { submittedAt: 'asc' },
    });
  }

  async overrideResultScore(params: {
    evaluationResultId: string;
    previousScore: number;
    updatedScore: number;
    modifiedBy: string;
    reason: string;
    newStatus: EvaluationStatus;
    explanationSuffix?: string;
  }) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.evaluationResult.findUniqueOrThrow({
        where: { id: params.evaluationResultId },
        include: {
          answer: {
            include: {
              sessionQuestion: true,
            },
          },
        },
      });

      const updatedResult = await tx.evaluationResult.update({
        where: { id: params.evaluationResultId },
        data: {
          awardedMarks: params.updatedScore,
          manualReviewRequired: false,
          evaluationStatus: params.newStatus,
          evaluatedAt: new Date(),
          ...(params.explanationSuffix
            ? { explanation: `${existing.explanation}\n${params.explanationSuffix}` }
            : {}),
        },
      });

      const revision = await tx.evaluationRevision.create({
        data: {
          evaluationResultId: params.evaluationResultId,
          previousScore: params.previousScore,
          updatedScore: params.updatedScore,
          modifiedBy: params.modifiedBy,
          reason: params.reason,
        },
      });

      // Recompute session totalScore and status
      const sessionId = existing.answer.sessionQuestion.sessionId;
      const sessionQuestions = await tx.sessionQuestion.findMany({
        where: { sessionId },
        include: {
          answer: {
            include: { evaluationResult: true },
          },
        },
      });

      let totalScore = 0;
      let anyPendingReview = false;
      for (const sq of sessionQuestions) {
        const er = sq.answer?.evaluationResult;
        if (er) {
          totalScore += er.awardedMarks;
          if (er.manualReviewRequired || er.evaluationStatus === EvaluationStatus.PENDING_REVIEW) {
            anyPendingReview = true;
          }
        }
      }

      const nextSessionStatus = anyPendingReview
        ? SessionStatus.UNDER_REVIEW
        : SessionStatus.EVALUATED;

      await tx.examSession.update({
        where: { id: sessionId },
        data: {
          totalScore: Math.round(totalScore * 100) / 100,
          status: nextSessionStatus,
          version: { increment: 1 },
        },
      });

      return { updatedResult, revision, sessionId, totalScore, nextSessionStatus };
    });
  }

  async saveEvaluationResultForAnswer(
    params: {
      answerId: string;
      awardedMarks: number;
      maximumMarks: number;
      explanation: string;
      matchedRules: Prisma.InputJsonValue;
      manualReviewRequired: boolean;
      evaluationStatus: EvaluationStatus;
    },
    tx: Prisma.TransactionClient = prisma
  ) {
    return tx.evaluationResult.upsert({
      where: { answerId: params.answerId },
      create: {
        answerId: params.answerId,
        awardedMarks: params.awardedMarks,
        maximumMarks: params.maximumMarks,
        explanation: params.explanation,
        matchedRules: params.matchedRules,
        manualReviewRequired: params.manualReviewRequired,
        evaluationStatus: params.evaluationStatus,
        evaluatedAt: new Date(),
      },
      update: {
        awardedMarks: params.awardedMarks,
        maximumMarks: params.maximumMarks,
        explanation: params.explanation,
        matchedRules: params.matchedRules,
        manualReviewRequired: params.manualReviewRequired,
        evaluationStatus: params.evaluationStatus,
        evaluatedAt: new Date(),
      },
    });
  }
}

export const evaluationRepository = new EvaluationRepository();
