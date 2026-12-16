import { ExamStatus } from '@prisma/client';
import {
  assertExamStatusTransition,
  canTransitionExamStatus,
} from '../../src/modules/exams/exams.lifecycle';

describe('Examination Lifecycle State Machine', () => {
  it('allows valid lifecycle transitions', () => {
    expect(canTransitionExamStatus(ExamStatus.DRAFT, ExamStatus.SCHEDULED)).toBe(true);
    expect(canTransitionExamStatus(ExamStatus.DRAFT, ExamStatus.CANCELLED)).toBe(true);
    expect(canTransitionExamStatus(ExamStatus.SCHEDULED, ExamStatus.ACTIVE)).toBe(true);
    expect(canTransitionExamStatus(ExamStatus.SCHEDULED, ExamStatus.CANCELLED)).toBe(true);
    expect(canTransitionExamStatus(ExamStatus.ACTIVE, ExamStatus.CLOSED)).toBe(true);
    expect(canTransitionExamStatus(ExamStatus.CLOSED, ExamStatus.EVALUATED)).toBe(true);
    expect(canTransitionExamStatus(ExamStatus.EVALUATED, ExamStatus.PUBLISHED)).toBe(true);
  });

  it('rejects invalid lifecycle transitions with ApiError', () => {
    expect(canTransitionExamStatus(ExamStatus.DRAFT, ExamStatus.PUBLISHED)).toBe(false);
    expect(canTransitionExamStatus(ExamStatus.PUBLISHED, ExamStatus.DRAFT)).toBe(false);
    expect(canTransitionExamStatus(ExamStatus.CANCELLED, ExamStatus.ACTIVE)).toBe(false);
    expect(() => assertExamStatusTransition(ExamStatus.PUBLISHED, ExamStatus.ACTIVE)).toThrow(
      /invalid examination status transition/i
    );
  });
});
