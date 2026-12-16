import { DifficultyLevel, EvaluationStatus, ExamStatus, Prisma, Role, SessionStatus } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { academicRepository } from '../../repositories/academic.repository';
import { auditRepository } from '../../repositories/audit.repository';
import { examRepository } from '../../repositories/exam.repository';
import { ApiError } from '../../utils/ApiError';
import { assertExamStatusTransition } from './exams.lifecycle';

export class ExamsService {
  private async ensureSubjectAccess(subjectId: string, actor: { id: string; role: Role }) {
    if (actor.role === Role.FACULTY) {
      const assigned = await academicRepository.isFacultyAssignedToSubject(actor.id, subjectId);
      if (!assigned) {
        throw ApiError.forbidden('You are not assigned to this subject', 'SUBJECT_ACCESS_DENIED');
      }
    }
  }

  private async getFacultySubjectIds(facultyId: string): Promise<string[]> {
    const rows = await prisma.facultyAssignment.findMany({
      where: { facultyId },
      select: { subjectId: true },
    });
    return rows.map((r) => r.subjectId);
  }

  async listExams(
    query: {
      page: number;
      limit: number;
      subjectId?: string;
      status?: ExamStatus;
      search?: string;
    },
    actor: { id: string; role: Role }
  ) {
    let subjectIds: string[] | undefined;
    let studentId: string | undefined;

    if (actor.role === Role.FACULTY) {
      if (query.subjectId) {
        await this.ensureSubjectAccess(query.subjectId, actor);
      } else {
        subjectIds = await this.getFacultySubjectIds(actor.id);
        if (subjectIds.length === 0) return { items: [], total: 0 };
      }
    } else if (actor.role === Role.STUDENT) {
      studentId = actor.id;
    }

    const result = await examRepository.findMany({
      ...query,
      subjectIds,
      studentId,
    });

    if (actor.role === Role.STUDENT) {
      // Students should not see DRAFT or CANCELLED exams
      result.items = result.items.filter(
        (e) => e.status !== ExamStatus.DRAFT && e.status !== ExamStatus.CANCELLED
      );
    }

    return result;
  }

  async getExamById(id: string, actor: { id: string; role: Role }) {
    const exam = await examRepository.findById(id);
    if (!exam) {
      throw ApiError.notFound('Examination not found', 'EXAM_NOT_FOUND');
    }

    if (actor.role === Role.FACULTY) {
      await this.ensureSubjectAccess(exam.subjectId, actor);
    } else if (actor.role === Role.STUDENT) {
      const enrolled = exam.enrollments.some((e) => e.studentId === actor.id);
      if (!enrolled || exam.status === ExamStatus.DRAFT || exam.status === ExamStatus.CANCELLED) {
        throw ApiError.forbidden('You do not have access to this examination', 'EXAM_ACCESS_DENIED');
      }
      // Do not expose other students' enrollment records to students
      return {
        ...exam,
        enrollments: exam.enrollments.filter((e) => e.studentId === actor.id),
      };
    }

    return exam;
  }

  private validateExamConfiguration(input: {
    startTime: Date;
    endTime: Date;
    passingMarks: number;
    maximumMarks: number;
    questionCount: number;
    configuration?: Record<string, unknown>;
  }) {
    if (input.endTime <= input.startTime) {
      throw ApiError.badRequest('Examination endTime must be after startTime', 'INVALID_TIME_WINDOW');
    }
    if (input.passingMarks > input.maximumMarks) {
      throw ApiError.badRequest(
        'Passing marks cannot exceed maximum marks',
        'INVALID_PASSING_MARKS'
      );
    }
    const diffDist = input.configuration?.difficultyDistribution as
      | Partial<Record<DifficultyLevel, number>>
      | undefined;
    if (diffDist) {
      const sum = (diffDist.EASY ?? 0) + (diffDist.MEDIUM ?? 0) + (diffDist.HARD ?? 0);
      if (sum > input.questionCount) {
        throw ApiError.badRequest(
          'Difficulty distribution counts cannot exceed questionCount',
          'INVALID_DIFFICULTY_DISTRIBUTION'
        );
      }
    }
  }

  async createExam(
    input: {
      subjectId: string;
      title: string;
      description?: string | null;
      instructions?: string | null;
      startTime: Date;
      endTime: Date;
      duration: number;
      questionCount: number;
      maximumMarks: number;
      passingMarks: number;
      maximumAttempts: number;
      configuration: Record<string, unknown>;
      studentIds?: string[];
    },
    actor: { id: string; role: Role }
  ) {
    await this.ensureSubjectAccess(input.subjectId, actor);

    const subject = await prisma.subject.findUnique({ where: { id: input.subjectId } });
    if (!subject) {
      throw ApiError.notFound('Subject not found', 'SUBJECT_NOT_FOUND');
    }

    this.validateExamConfiguration(input);

    const exam = await examRepository.create({
      subjectId: input.subjectId,
      createdBy: actor.id,
      title: input.title,
      description: input.description ?? null,
      instructions: input.instructions ?? null,
      startTime: input.startTime,
      endTime: input.endTime,
      duration: input.duration,
      questionCount: input.questionCount,
      maximumMarks: input.maximumMarks,
      passingMarks: input.passingMarks,
      maximumAttempts: input.maximumAttempts,
      configuration: input.configuration as Prisma.InputJsonValue,
    });

    if (input.studentIds && input.studentIds.length > 0) {
      await examRepository.enrollStudents(exam.id, input.studentIds);
    }

    await auditRepository.create({
      userId: actor.id,
      action: 'EXAM_CREATED',
      entityType: 'Examination',
      entityId: exam.id,
      metadata: { subjectId: exam.subjectId, title: exam.title },
    });

    return examRepository.findById(exam.id);
  }

  async updateExam(
    id: string,
    input: Partial<{
      title: string;
      description: string | null;
      instructions: string | null;
      startTime: Date;
      endTime: Date;
      duration: number;
      questionCount: number;
      maximumMarks: number;
      passingMarks: number;
      maximumAttempts: number;
      configuration: Record<string, unknown>;
    }>,
    actor: { id: string; role: Role }
  ) {
    const existing = await examRepository.findById(id);
    if (!existing) {
      throw ApiError.notFound('Examination not found', 'EXAM_NOT_FOUND');
    }
    await this.ensureSubjectAccess(existing.subjectId, actor);

    if (existing.status !== ExamStatus.DRAFT && existing.status !== ExamStatus.SCHEDULED) {
      throw ApiError.unprocessable(
        `Cannot edit examination in ${existing.status} status`,
        'EXAM_NOT_EDITABLE'
      );
    }

    this.validateExamConfiguration({
      startTime: input.startTime ?? existing.startTime,
      endTime: input.endTime ?? existing.endTime,
      passingMarks: input.passingMarks ?? existing.passingMarks,
      maximumMarks: input.maximumMarks ?? existing.maximumMarks,
      questionCount: input.questionCount ?? existing.questionCount,
      configuration:
        input.configuration ?? (existing.configuration as Record<string, unknown>),
    });

    const updated = await examRepository.update(id, {
      ...input,
      configuration: input.configuration
        ? (input.configuration as Prisma.InputJsonValue)
        : undefined,
    });

    await auditRepository.create({
      userId: actor.id,
      action: 'EXAM_UPDATED',
      entityType: 'Examination',
      entityId: id,
      metadata: { updatedFields: Object.keys(input) },
    });

    return updated;
  }

  async enrollStudents(examId: string, studentIds: string[], actor: { id: string; role: Role }) {
    const exam = await examRepository.findById(examId);
    if (!exam) {
      throw ApiError.notFound('Examination not found', 'EXAM_NOT_FOUND');
    }
    await this.ensureSubjectAccess(exam.subjectId, actor);

    const students = await prisma.user.findMany({
      where: { id: { in: studentIds }, role: Role.STUDENT, isActive: true },
      select: { id: true },
    });

    if (students.length !== new Set(studentIds).size) {
      throw ApiError.badRequest(
        'One or more student IDs are invalid or inactive',
        'INVALID_STUDENT_IDS'
      );
    }

    const enrollments = await examRepository.enrollStudents(examId, studentIds);

    await auditRepository.create({
      userId: actor.id,
      action: 'EXAM_STUDENTS_ENROLLED',
      entityType: 'Examination',
      entityId: examId,
      metadata: { enrolledCount: studentIds.length },
    });

    return enrollments;
  }

  async scheduleExam(id: string, actor: { id: string; role: Role }) {
    const exam = await examRepository.findById(id);
    if (!exam) {
      throw ApiError.notFound('Examination not found', 'EXAM_NOT_FOUND');
    }
    await this.ensureSubjectAccess(exam.subjectId, actor);
    assertExamStatusTransition(exam.status, ExamStatus.SCHEDULED);

    const activeQuestionCount = await prisma.question.count({
      where: { subjectId: exam.subjectId, isActive: true },
    });

    if (activeQuestionCount < exam.questionCount) {
      throw ApiError.unprocessable(
        `Cannot schedule examination: subject has ${activeQuestionCount} active questions, but exam requires ${exam.questionCount}`,
        'INSUFFICIENT_QUESTIONS'
      );
    }

    const now = new Date();
    const targetStatus =
      exam.startTime <= now && exam.endTime > now ? ExamStatus.ACTIVE : ExamStatus.SCHEDULED;

    const updated = await examRepository.update(id, { status: targetStatus });
    await auditRepository.create({
      userId: actor.id,
      action: 'EXAM_SCHEDULED',
      entityType: 'Examination',
      entityId: id,
      metadata: { status: targetStatus },
    });
    return updated;
  }

  async closeExam(id: string, actor: { id: string; role: Role }) {
    const exam = await examRepository.findById(id);
    if (!exam) {
      throw ApiError.notFound('Examination not found', 'EXAM_NOT_FOUND');
    }
    await this.ensureSubjectAccess(exam.subjectId, actor);
    assertExamStatusTransition(exam.status, ExamStatus.CLOSED);

    // Determine whether all sessions are already evaluated
    const pendingSessionsCount = await prisma.examSession.count({
      where: {
        examinationId: id,
        status: {
          in: [
            SessionStatus.CREATED,
            SessionStatus.IN_PROGRESS,
            SessionStatus.SUBMITTED,
            SessionStatus.UNDER_REVIEW,
          ],
        },
      },
    });

    const nextStatus = pendingSessionsCount === 0 ? ExamStatus.EVALUATED : ExamStatus.CLOSED;
    const updated = await examRepository.update(id, { status: nextStatus });

    await auditRepository.create({
      userId: actor.id,
      action: 'EXAM_CLOSED',
      entityType: 'Examination',
      entityId: id,
      metadata: { status: nextStatus, pendingSessionsCount },
    });
    return updated;
  }

  async cancelExam(id: string, actor: { id: string; role: Role }) {
    const exam = await examRepository.findById(id);
    if (!exam) {
      throw ApiError.notFound('Examination not found', 'EXAM_NOT_FOUND');
    }
    await this.ensureSubjectAccess(exam.subjectId, actor);
    assertExamStatusTransition(exam.status, ExamStatus.CANCELLED);

    const updated = await examRepository.update(id, { status: ExamStatus.CANCELLED });
    await auditRepository.create({
      userId: actor.id,
      action: 'EXAM_CANCELLED',
      entityType: 'Examination',
      entityId: id,
    });
    return updated;
  }

  async publishExam(id: string, actor: { id: string; role: Role }) {
    const exam = await examRepository.findById(id);
    if (!exam) {
      throw ApiError.notFound('Examination not found', 'EXAM_NOT_FOUND');
    }
    await this.ensureSubjectAccess(exam.subjectId, actor);

    // Allow publishing from CLOSED (by verifying all reviews are complete -> EVALUATED -> PUBLISHED) or EVALUATED
    if (exam.status !== ExamStatus.EVALUATED && exam.status !== ExamStatus.CLOSED) {
      assertExamStatusTransition(exam.status, ExamStatus.PUBLISHED);
    }

    const sessions = await prisma.examSession.findMany({
      where: { examinationId: id },
      include: {
        sessionQuestions: {
          include: {
            answer: {
              include: { evaluationResult: true },
            },
          },
        },
      },
    });

    const activeOrUnreviewed = sessions.filter(
      (s) =>
        s.status === SessionStatus.CREATED ||
        s.status === SessionStatus.IN_PROGRESS ||
        s.status === SessionStatus.SUBMITTED ||
        s.status === SessionStatus.UNDER_REVIEW
    );

    const pendingManualResults = sessions.some((s) =>
      s.sessionQuestions.some(
        (sq) =>
          sq.answer?.evaluationResult?.manualReviewRequired ||
          sq.answer?.evaluationResult?.evaluationStatus === EvaluationStatus.PENDING_REVIEW
      )
    );

    if (activeOrUnreviewed.length > 0 || pendingManualResults) {
      throw ApiError.unprocessable(
        'Cannot publish examination results while active sessions or manual reviews are pending',
        'PENDING_MANUAL_REVIEWS',
        { pendingSessionsCount: activeOrUnreviewed.length }
      );
    }

    const updated = await examRepository.update(id, {
      status: ExamStatus.PUBLISHED,
      publishedAt: new Date(),
    });

    await auditRepository.create({
      userId: actor.id,
      action: 'EXAM_RESULTS_PUBLISHED',
      entityType: 'Examination',
      entityId: id,
      metadata: { totalSessions: sessions.length },
    });

    return updated;
  }
}

export const examsService = new ExamsService();
