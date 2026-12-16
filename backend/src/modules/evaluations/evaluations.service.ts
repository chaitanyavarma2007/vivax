import { EvaluationStatus, Role } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { academicRepository } from '../../repositories/academic.repository';
import { auditRepository } from '../../repositories/audit.repository';
import { evaluationRepository } from '../../repositories/evaluation.repository';
import { sessionRepository } from '../../repositories/session.repository';
import { ApiError } from '../../utils/ApiError';

export class EvaluationsService {
  private async ensureSubjectAccess(subjectId: string, actor: { id: string; role: Role }) {
    if (actor.role === Role.STUDENT) {
      throw ApiError.forbidden('Students cannot access faculty evaluation tools', 'FORBIDDEN');
    }
    if (actor.role === Role.FACULTY) {
      const assigned = await academicRepository.isFacultyAssignedToSubject(actor.id, subjectId);
      if (!assigned) {
        throw ApiError.forbidden('You are not assigned to this subject', 'SUBJECT_ACCESS_DENIED');
      }
    }
  }

  async listPendingReviews(actor: { id: string; role: Role }) {
    let subjectIds: string[] | undefined;
    if (actor.role === Role.FACULTY) {
      const assignments = await prisma.facultyAssignment.findMany({
        where: { facultyId: actor.id },
        select: { subjectId: true },
      });
      subjectIds = assignments.map((a) => a.subjectId);
      if (subjectIds.length === 0) return [];
    }
    return evaluationRepository.findPendingReviewSessions(subjectIds);
  }

  async getSessionEvaluation(sessionId: string, actor: { id: string; role: Role }) {
    const session = await sessionRepository.findById(sessionId);
    if (!session) {
      throw ApiError.notFound('Examination session not found', 'SESSION_NOT_FOUND');
    }
    await this.ensureSubjectAccess(session.examination.subjectId, actor);
    return session;
  }

  async reviewSession(
    sessionId: string,
    reviews: Array<{ evaluationResultId: string; awardedMarks: number; reason: string }>,
    actor: { id: string; role: Role }
  ) {
    const session = await sessionRepository.findById(sessionId);
    if (!session) {
      throw ApiError.notFound('Examination session not found', 'SESSION_NOT_FOUND');
    }
    await this.ensureSubjectAccess(session.examination.subjectId, actor);

    const sessionResultIds = new Set(
      session.sessionQuestions
        .map((sq) => sq.answer?.evaluationResult?.id)
        .filter((id): id is string => Boolean(id))
    );

    const updates = [];
    for (const item of reviews) {
      if (!sessionResultIds.has(item.evaluationResultId)) {
        throw ApiError.badRequest(
          `EvaluationResult ${item.evaluationResultId} does not belong to session ${sessionId}`,
          'INVALID_EVALUATION_RESULT'
        );
      }

      const existingResult = await evaluationRepository.findResultById(item.evaluationResultId);
      if (!existingResult) {
        throw ApiError.notFound('Evaluation result not found', 'EVALUATION_RESULT_NOT_FOUND');
      }

      if (item.awardedMarks < 0 || item.awardedMarks > existingResult.maximumMarks) {
        throw ApiError.badRequest(
          `Awarded marks (${item.awardedMarks}) must be between 0 and ${existingResult.maximumMarks}`,
          'INVALID_SCORE_RANGE'
        );
      }

      const updated = await evaluationRepository.overrideResultScore({
        evaluationResultId: item.evaluationResultId,
        previousScore: existingResult.awardedMarks,
        updatedScore: item.awardedMarks,
        modifiedBy: actor.id,
        reason: item.reason,
        newStatus: EvaluationStatus.MANUALLY_EVALUATED,
        explanationSuffix: `Manual review by faculty: ${item.reason}`,
      });

      await auditRepository.create({
        userId: actor.id,
        action: 'MANUAL_EVALUATION_RECORDED',
        entityType: 'EvaluationResult',
        entityId: item.evaluationResultId,
        metadata: {
          sessionId,
          previousScore: existingResult.awardedMarks,
          updatedScore: item.awardedMarks,
        },
      });

      updates.push(updated);
    }

    return sessionRepository.findById(sessionId);
  }

  async overrideScore(
    evaluationResultId: string,
    awardedMarks: number,
    reason: string,
    actor: { id: string; role: Role }
  ) {
    const existing = await evaluationRepository.findResultById(evaluationResultId);
    if (!existing) {
      throw ApiError.notFound('Evaluation result not found', 'EVALUATION_RESULT_NOT_FOUND');
    }

    const subjectId = existing.answer.sessionQuestion.session.examination.subjectId;
    await this.ensureSubjectAccess(subjectId, actor);

    if (awardedMarks < 0 || awardedMarks > existing.maximumMarks) {
      throw ApiError.badRequest(
        `Awarded marks (${awardedMarks}) must be between 0 and ${existing.maximumMarks}`,
        'INVALID_SCORE_RANGE'
      );
    }

    const result = await evaluationRepository.overrideResultScore({
      evaluationResultId,
      previousScore: existing.awardedMarks,
      updatedScore: awardedMarks,
      modifiedBy: actor.id,
      reason,
      newStatus: EvaluationStatus.OVERRIDDEN,
      explanationSuffix: `Score overridden (${existing.awardedMarks} -> ${awardedMarks}): ${reason}`,
    });

    await auditRepository.create({
      userId: actor.id,
      action: 'SCORE_OVERRIDDEN',
      entityType: 'EvaluationResult',
      entityId: evaluationResultId,
      metadata: {
        sessionId: result.sessionId,
        previousScore: existing.awardedMarks,
        updatedScore: awardedMarks,
        reason,
      },
    });

    return evaluationRepository.findResultById(evaluationResultId);
  }
}

export const evaluationsService = new EvaluationsService();
