import { DifficultyLevel, Prisma, QuestionType, Role, StrategyType } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { EvaluationEngine } from '../../evaluation/EvaluationEngine';
import { academicRepository } from '../../repositories/academic.repository';
import { auditRepository } from '../../repositories/audit.repository';
import { questionRepository } from '../../repositories/question.repository';
import { ApiError } from '../../utils/ApiError';
import { parseCsvRecords } from '../../utils/csv';
import { createQuestionSchema } from '../../validators/question.validator';

export class QuestionsService {
  private async ensureSubjectPermission(subjectId: string, actor: { id: string; role: Role }) {
    if (actor.role === Role.STUDENT) {
      throw ApiError.forbidden('Students cannot access the question bank', 'FORBIDDEN_QUESTION_BANK');
    }
    if (actor.role === Role.FACULTY) {
      const assigned = await academicRepository.isFacultyAssignedToSubject(actor.id, subjectId);
      if (!assigned) {
        throw ApiError.forbidden('You are not assigned to this subject', 'SUBJECT_ACCESS_DENIED');
      }
    }
  }

  private async getFacultySubjectIds(facultyId: string): Promise<string[]> {
    const assignments = await prisma.facultyAssignment.findMany({
      where: { facultyId },
      select: { subjectId: true },
    });
    return assignments.map((a) => a.subjectId);
  }

  async listQuestions(
    query: {
      page: number;
      limit: number;
      subjectId?: string;
      topic?: string;
      questionType?: QuestionType;
      difficulty?: DifficultyLevel;
      isActive?: boolean;
      search?: string;
      sortBy?: 'createdAt' | 'updatedAt' | 'difficulty' | 'topic' | 'maximumMarks';
      sortOrder?: 'asc' | 'desc';
    },
    actor: { id: string; role: Role }
  ) {
    if (actor.role === Role.STUDENT) {
      throw ApiError.forbidden('Students cannot access the question bank', 'FORBIDDEN_QUESTION_BANK');
    }

    let subjectIds: string[] | undefined;
    if (actor.role === Role.FACULTY) {
      if (query.subjectId) {
        await this.ensureSubjectPermission(query.subjectId, actor);
      } else {
        subjectIds = await this.getFacultySubjectIds(actor.id);
        if (subjectIds.length === 0) {
          return { items: [], total: 0 };
        }
      }
    }

    return questionRepository.findMany({
      ...query,
      subjectIds,
    });
  }

  async getQuestionById(id: string, actor: { id: string; role: Role }) {
    const question = await questionRepository.findById(id);
    if (!question) {
      throw ApiError.notFound('Question not found', 'QUESTION_NOT_FOUND');
    }
    await this.ensureSubjectPermission(question.subjectId, actor);
    return question;
  }

  private validateQuestionDomainRules(input: {
    questionType: QuestionType;
    options?: Array<{ label: string; optionText: string; isCorrect: boolean }>;
  }) {
    if (input.questionType === QuestionType.MULTIPLE_CHOICE) {
      if (!input.options || input.options.length < 2) {
        throw ApiError.badRequest(
          'Multiple-choice questions require at least 2 options',
          'INVALID_MCQ_OPTIONS'
        );
      }
      const correctCount = input.options.filter((o) => o.isCorrect).length;
      if (correctCount !== 1) {
        throw ApiError.badRequest(
          'Multiple-choice questions must have exactly 1 correct option',
          'INVALID_MCQ_CORRECT_OPTION'
        );
      }
    }
  }

  async createQuestion(
    input: {
      subjectId: string;
      topic: string;
      questionText: string;
      questionType: QuestionType;
      difficulty: DifficultyLevel;
      maximumMarks: number;
      isActive?: boolean;
      options?: Array<{ label: string; optionText: string; isCorrect: boolean }>;
      evaluationRule: {
        strategyType?: StrategyType;
        configuration: Record<string, unknown>;
      };
    },
    actor: { id: string; role: Role }
  ) {
    await this.ensureSubjectPermission(input.subjectId, actor);
    const subject = await prisma.subject.findUnique({ where: { id: input.subjectId } });
    if (!subject) {
      throw ApiError.notFound('Subject not found', 'SUBJECT_NOT_FOUND');
    }

    this.validateQuestionDomainRules(input);

    const strategyType =
      input.evaluationRule.strategyType ??
      EvaluationEngine.resolveDefaultStrategyType(input.questionType);

    const created = await prisma.$transaction(async (tx) => {
      const q = await questionRepository.create(
        {
          subjectId: input.subjectId,
          createdBy: actor.id,
          topic: input.topic,
          questionText: input.questionText,
          questionType: input.questionType,
          difficulty: input.difficulty,
          maximumMarks: input.maximumMarks,
          isActive: input.isActive,
          options: input.options?.map((o, idx) => ({
            ...o,
            optionOrder: idx + 1,
          })),
          evaluationRule: {
            strategyType,
            configuration: input.evaluationRule.configuration as Prisma.InputJsonValue,
          },
        },
        tx
      );

      if (q.questionType === QuestionType.MULTIPLE_CHOICE && q.options.length > 0 && q.evaluationRule) {
        const correctOpt = q.options.find((o) => o.isCorrect);
        if (correctOpt) {
          const updatedConfig = {
            ...((q.evaluationRule.configuration as Record<string, unknown>) ?? {}),
            correctOptionId: correctOpt.id,
            correctOptionLabel: correctOpt.label,
          };
          await tx.evaluationRule.update({
            where: { id: q.evaluationRule.id },
            data: { configuration: updatedConfig },
          });
          q.evaluationRule.configuration = updatedConfig;
        }
      }

      await auditRepository.create(
        {
          userId: actor.id,
          action: 'QUESTION_CREATED',
          entityType: 'Question',
          entityId: q.id,
          metadata: { subjectId: q.subjectId, questionType: q.questionType, difficulty: q.difficulty },
        },
        tx
      );

      return q;
    });

    return created;
  }

  async updateQuestion(
    id: string,
    input: {
      topic?: string;
      questionText?: string;
      questionType?: QuestionType;
      difficulty?: DifficultyLevel;
      maximumMarks?: number;
      isActive?: boolean;
      options?: Array<{ label: string; optionText: string; isCorrect: boolean }>;
      evaluationRule?: {
        strategyType?: StrategyType;
        configuration: Record<string, unknown>;
      };
    },
    actor: { id: string; role: Role }
  ) {
    const existing = await questionRepository.findById(id);
    if (!existing) {
      throw ApiError.notFound('Question not found', 'QUESTION_NOT_FOUND');
    }
    await this.ensureSubjectPermission(existing.subjectId, actor);

    const effectiveType = input.questionType ?? existing.questionType;
    if (effectiveType === QuestionType.MULTIPLE_CHOICE && input.options !== undefined) {
      this.validateQuestionDomainRules({ questionType: effectiveType, options: input.options });
    }

    const updated = await questionRepository.update(id, {
      topic: input.topic,
      questionText: input.questionText,
      questionType: input.questionType,
      difficulty: input.difficulty,
      maximumMarks: input.maximumMarks,
      isActive: input.isActive,
      options: input.options?.map((o, idx) => ({ ...o, optionOrder: idx + 1 })),
      evaluationRule: input.evaluationRule
        ? {
            strategyType:
              input.evaluationRule.strategyType ??
              EvaluationEngine.resolveDefaultStrategyType(effectiveType),
            configuration: input.evaluationRule.configuration as Prisma.InputJsonValue,
          }
        : undefined,
    });

    await auditRepository.create({
      userId: actor.id,
      action: 'QUESTION_UPDATED',
      entityType: 'Question',
      entityId: id,
      metadata: { updatedFields: Object.keys(input) },
    });

    return updated;
  }

  async deleteOrArchiveQuestion(id: string, actor: { id: string; role: Role }) {
    const existing = await questionRepository.findById(id);
    if (!existing) {
      throw ApiError.notFound('Question not found', 'QUESTION_NOT_FOUND');
    }
    await this.ensureSubjectPermission(existing.subjectId, actor);

    if (existing._count.sessionQuestions > 0) {
      const archived = await questionRepository.archive(id);
      await auditRepository.create({
        userId: actor.id,
        action: 'QUESTION_ARCHIVED',
        entityType: 'Question',
        entityId: id,
        metadata: { reason: 'HISTORICAL_SESSION_REFERENCES_EXIST' },
      });
      return { action: 'archived' as const, question: archived };
    }

    await questionRepository.hardDelete(id);
    await auditRepository.create({
      userId: actor.id,
      action: 'QUESTION_DELETED',
      entityType: 'Question',
      entityId: id,
    });
    return { action: 'deleted' as const, questionId: id };
  }

  private normalizeCsvRowToQuestionPayload(row: Record<string, string>, subjectId: string) {
    const questionType = (row.questionType || 'EXACT_ANSWER').toUpperCase() as QuestionType;
    const difficulty = (row.difficulty || 'MEDIUM').toUpperCase() as DifficultyLevel;
    const maximumMarks = row.maximumMarks ? Number(row.maximumMarks) : 2;

    let options: Array<{ label: string; optionText: string; isCorrect: boolean }> | undefined;
    if (questionType === QuestionType.MULTIPLE_CHOICE && row.options) {
      // Expected format: "A:Option 1|B:Option 2|C:Option 3" and correctOption="B"
      const correctLabel = (row.correctOption || '').trim().toUpperCase();
      options = row.options.split('|').map((part) => {
        const colonIdx = part.indexOf(':');
        const label = colonIdx > 0 ? part.slice(0, colonIdx).trim() : 'A';
        const optionText = colonIdx > 0 ? part.slice(colonIdx + 1).trim() : part.trim();
        return {
          label,
          optionText,
          isCorrect: label.toUpperCase() === correctLabel,
        };
      });
    }

    const configuration: Record<string, unknown> = {};
    if (questionType === QuestionType.TRUE_FALSE) {
      configuration.expectedBoolean = String(row.expectedAnswer).toLowerCase() === 'true';
    } else if (questionType === QuestionType.NUMERICAL) {
      configuration.expectedNumber = Number(row.expectedAnswer);
      configuration.toleranceType = (row.toleranceType || 'ABSOLUTE').toUpperCase();
      configuration.tolerance = row.tolerance ? Number(row.tolerance) : 0;
    } else if (questionType === QuestionType.EXACT_ANSWER) {
      configuration.expectedAnswer = row.expectedAnswer ?? '';
      if (row.acceptedAlternatives) {
        configuration.acceptedAlternatives = row.acceptedAlternatives
          .split('|')
          .map((s) => s.trim())
          .filter(Boolean);
      }
    } else if (questionType === QuestionType.KEYWORD_SHORT_ANSWER) {
      const requiredTerms = (row.requiredKeywords || '')
        .split('|')
        .map((grp) => grp.split(',').map((t) => t.trim()).filter(Boolean))
        .filter((terms) => terms.length > 0);
      configuration.requiredKeywordGroups = requiredTerms.map((terms, idx) => ({
        label: `Group ${idx + 1}`,
        terms,
        weight: 1,
      }));
      if (row.optionalKeywords) {
        configuration.optionalKeywords = row.optionalKeywords
          .split('|')
          .map((t) => t.trim())
          .filter(Boolean)
          .map((term) => ({ term, weight: 0.5 }));
      }
    } else if (
      questionType === QuestionType.DESCRIPTIVE ||
      questionType === QuestionType.ORAL_RESPONSE
    ) {
      configuration.rubric = {
        guidelines: row.expectedAnswer || 'Evaluate according to standard rubric.',
      };
    }

    return {
      subjectId,
      topic: row.topic,
      questionText: row.questionText,
      questionType,
      difficulty,
      maximumMarks,
      isActive: true,
      options,
      evaluationRule: {
        strategyType: EvaluationEngine.resolveDefaultStrategyType(questionType),
        configuration,
      },
    };
  }

  async importQuestions(
    params: {
      subjectId: string;
      format: 'json' | 'csv';
      questions?: Record<string, unknown>[];
      csvContent?: string;
    },
    actor: { id: string; role: Role }
  ) {
    await this.ensureSubjectPermission(params.subjectId, actor);

    const subject = await prisma.subject.findUnique({ where: { id: params.subjectId } });
    if (!subject) {
      throw ApiError.notFound('Subject not found', 'SUBJECT_NOT_FOUND');
    }

    let rawItems: unknown[] = [];
    if (params.format === 'csv') {
      if (!params.csvContent || !params.csvContent.trim()) {
        throw ApiError.badRequest('CSV content is empty', 'EMPTY_CSV_IMPORT');
      }
      const rows = parseCsvRecords(params.csvContent);
      rawItems = rows.map((row) => this.normalizeCsvRowToQuestionPayload(row, params.subjectId));
    } else {
      rawItems = (params.questions ?? []).map((item) => ({
        ...item,
        subjectId: params.subjectId,
      }));
    }

    if (rawItems.length === 0) {
      throw ApiError.badRequest('No question rows found in import payload', 'EMPTY_IMPORT');
    }

    const existingQuestions = await questionRepository.findExistingQuestionTexts(params.subjectId);
    const seenNormalizedTexts = new Set(
      existingQuestions.map((q) => q.questionText.trim().toLowerCase())
    );

    const invalidRows: Array<{ row: number; errors: string[] }> = [];
    const duplicates: Array<{ row: number; questionText: string; reason: string }> = [];
    const validToInsert: Array<ReturnType<typeof createQuestionSchema.parse>> = [];

    rawItems.forEach((raw, idx) => {
      const rowNumber = idx + 1;
      const parsed = createQuestionSchema.safeParse(raw);
      if (!parsed.success) {
        invalidRows.push({
          row: rowNumber,
          errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
        });
        return;
      }

      try {
        this.validateQuestionDomainRules(parsed.data);
      } catch (err) {
        invalidRows.push({
          row: rowNumber,
          errors: [err instanceof Error ? err.message : 'Invalid question rules'],
        });
        return;
      }

      const normText = parsed.data.questionText.trim().toLowerCase();
      if (seenNormalizedTexts.has(normText)) {
        duplicates.push({
          row: rowNumber,
          questionText: parsed.data.questionText,
          reason: 'Duplicate question text already exists in subject or earlier in import batch',
        });
        return;
      }

      seenNormalizedTexts.add(normText);
      validToInsert.push(parsed.data);
    });

    const createdQuestions = await prisma.$transaction(async (tx) => {
      const inserted = [];
      for (const item of validToInsert) {
        const strategyType =
          item.evaluationRule.strategyType ??
          EvaluationEngine.resolveDefaultStrategyType(item.questionType);

        const q = await questionRepository.create(
          {
            subjectId: item.subjectId,
            createdBy: actor.id,
            topic: item.topic,
            questionText: item.questionText,
            questionType: item.questionType,
            difficulty: item.difficulty,
            maximumMarks: item.maximumMarks,
            isActive: item.isActive,
            options: item.options?.map((o, i) => ({ ...o, optionOrder: i + 1 })),
            evaluationRule: {
              strategyType,
              configuration: item.evaluationRule.configuration as Prisma.InputJsonValue,
            },
          },
          tx
        );

        if (q.questionType === QuestionType.MULTIPLE_CHOICE && q.options.length > 0 && q.evaluationRule) {
          const correctOpt = q.options.find((o) => o.isCorrect);
          if (correctOpt) {
            await tx.evaluationRule.update({
              where: { id: q.evaluationRule.id },
              data: {
                configuration: {
                  ...((q.evaluationRule.configuration as Record<string, unknown>) ?? {}),
                  correctOptionId: correctOpt.id,
                  correctOptionLabel: correctOpt.label,
                },
              },
            });
          }
        }
        inserted.push(q);
      }

      await auditRepository.create(
        {
          userId: actor.id,
          action: 'QUESTIONS_IMPORTED',
          entityType: 'Question',
          metadata: {
            subjectId: params.subjectId,
            format: params.format,
            importedCount: inserted.length,
            duplicateCount: duplicates.length,
            invalidCount: invalidRows.length,
          },
        },
        tx
      );

      return inserted;
    });

    return {
      totalRows: rawItems.length,
      importedCount: createdQuestions.length,
      duplicateCount: duplicates.length,
      invalidCount: invalidRows.length,
      duplicates,
      invalidRows,
      createdQuestions,
    };
  }
}

export const questionsService = new QuestionsService();
