import { ExamStatus } from '@prisma/client';
import { ApiError } from '../../utils/ApiError';

export const ALLOWED_EXAM_TRANSITIONS: Record<ExamStatus, ExamStatus[]> = {
  [ExamStatus.DRAFT]: [ExamStatus.SCHEDULED, ExamStatus.CANCELLED],
  [ExamStatus.SCHEDULED]: [ExamStatus.ACTIVE, ExamStatus.CLOSED, ExamStatus.CANCELLED],
  [ExamStatus.ACTIVE]: [ExamStatus.CLOSED],
  [ExamStatus.CLOSED]: [ExamStatus.EVALUATED],
  [ExamStatus.EVALUATED]: [ExamStatus.PUBLISHED],
  [ExamStatus.PUBLISHED]: [],
  [ExamStatus.CANCELLED]: [],
};

export function canTransitionExamStatus(from: ExamStatus, to: ExamStatus): boolean {
  return ALLOWED_EXAM_TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertExamStatusTransition(from: ExamStatus, to: ExamStatus): void {
  if (!canTransitionExamStatus(from, to)) {
    throw ApiError.unprocessable(
      `Invalid examination status transition from ${from} to ${to}`,
      'INVALID_EXAM_STATUS_TRANSITION',
      { from, to, allowedTargets: ALLOWED_EXAM_TRANSITIONS[from] }
    );
  }
}
