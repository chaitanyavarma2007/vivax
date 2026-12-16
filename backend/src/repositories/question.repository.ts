import { DifficultyLevel, Prisma, QuestionType, StrategyType } from '@prisma/client';
import { prisma } from '../config/prisma';

export interface CreateQuestionRecordInput {
  subjectId: string;
  createdBy: string;
  topic: string;
  questionText: string;
  questionType: QuestionType;
  difficulty: DifficultyLevel;
  maximumMarks: number;
  isActive?: boolean;
  options?: Array<{
    label: string;
    optionText: string;
    isCorrect: boolean;
    optionOrder: number;
  }>;
  evaluationRule: {
    strategyType: StrategyType;
    configuration: Prisma.InputJsonValue;
  };
}

export class QuestionRepository {
  async findMany(params: {
    page: number;
    limit: number;
    subjectId?: string;
    subjectIds?: string[];
    topic?: string;
    questionType?: QuestionType;
    difficulty?: DifficultyLevel;
    isActive?: boolean;
    search?: string;
    sortBy?: 'createdAt' | 'updatedAt' | 'difficulty' | 'topic' | 'maximumMarks';
    sortOrder?: 'asc' | 'desc';
  }) {
    const where: Prisma.QuestionWhereInput = {};
    if (params.subjectId) {
      where.subjectId = params.subjectId;
    } else if (params.subjectIds) {
      where.subjectId = { in: params.subjectIds };
    }
    if (params.topic) where.topic = { contains: params.topic, mode: 'insensitive' };
    if (params.questionType) where.questionType = params.questionType;
    if (params.difficulty) where.difficulty = params.difficulty;
    if (params.isActive !== undefined) where.isActive = params.isActive;
    if (params.search) {
      where.OR = [
        { questionText: { contains: params.search, mode: 'insensitive' } },
        { topic: { contains: params.search, mode: 'insensitive' } },
      ];
    }

    const orderField = params.sortBy ?? 'createdAt';
    const orderDir = params.sortOrder ?? 'desc';

    const [items, total] = await Promise.all([
      prisma.question.findMany({
        where,
        include: {
          subject: { select: { id: true, name: true, code: true } },
          creator: { select: { id: true, name: true, email: true } },
          options: { orderBy: { optionOrder: 'asc' } },
          evaluationRule: true,
        },
        orderBy: { [orderField]: orderDir },
        skip: (params.page - 1) * params.limit,
        take: params.limit,
      }),
      prisma.question.count({ where }),
    ]);

    return { items, total };
  }

  async findById(id: string) {
    return prisma.question.findUnique({
      where: { id },
      include: {
        subject: { select: { id: true, name: true, code: true } },
        creator: { select: { id: true, name: true, email: true } },
        options: { orderBy: { optionOrder: 'asc' } },
        evaluationRule: true,
        _count: { select: { sessionQuestions: true } },
      },
    });
  }

  async findEligibleForSelection(
    subjectId: string,
    tx: Prisma.TransactionClient = prisma
  ) {
    return tx.question.findMany({
      where: { subjectId, isActive: true },
      include: {
        options: { orderBy: { optionOrder: 'asc' } },
        evaluationRule: true,
      },
    });
  }

  async findExistingQuestionTexts(subjectId: string) {
    return prisma.question.findMany({
      where: { subjectId },
      select: { id: true, questionText: true },
    });
  }

  async create(input: CreateQuestionRecordInput, tx: Prisma.TransactionClient = prisma) {
    return tx.question.create({
      data: {
        subjectId: input.subjectId,
        createdBy: input.createdBy,
        topic: input.topic,
        questionText: input.questionText,
        questionType: input.questionType,
        difficulty: input.difficulty,
        maximumMarks: input.maximumMarks,
        isActive: input.isActive ?? true,
        ...(input.options && input.options.length > 0
          ? {
              options: {
                create: input.options,
              },
            }
          : {}),
        evaluationRule: {
          create: {
            strategyType: input.evaluationRule.strategyType,
            configuration: input.evaluationRule.configuration,
          },
        },
      },
      include: {
        subject: { select: { id: true, name: true, code: true } },
        options: { orderBy: { optionOrder: 'asc' } },
        evaluationRule: true,
      },
    });
  }

  async update(
    id: string,
    data: {
      topic?: string;
      questionText?: string;
      questionType?: QuestionType;
      difficulty?: DifficultyLevel;
      maximumMarks?: number;
      isActive?: boolean;
      options?: Array<{
        label: string;
        optionText: string;
        isCorrect: boolean;
        optionOrder: number;
      }>;
      evaluationRule?: {
        strategyType: StrategyType;
        configuration: Prisma.InputJsonValue;
      };
    }
  ) {
    return prisma.$transaction(async (tx) => {
      if (data.options !== undefined) {
        await tx.questionOption.deleteMany({ where: { questionId: id } });
      }

      const updated = await tx.question.update({
        where: { id },
        data: {
          ...(data.topic !== undefined ? { topic: data.topic } : {}),
          ...(data.questionText !== undefined ? { questionText: data.questionText } : {}),
          ...(data.questionType !== undefined ? { questionType: data.questionType } : {}),
          ...(data.difficulty !== undefined ? { difficulty: data.difficulty } : {}),
          ...(data.maximumMarks !== undefined ? { maximumMarks: data.maximumMarks } : {}),
          ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
          ...(data.options !== undefined && data.options.length > 0
            ? { options: { create: data.options } }
            : {}),
          ...(data.evaluationRule !== undefined
            ? {
                evaluationRule: {
                  upsert: {
                    create: {
                      strategyType: data.evaluationRule.strategyType,
                      configuration: data.evaluationRule.configuration,
                    },
                    update: {
                      strategyType: data.evaluationRule.strategyType,
                      configuration: data.evaluationRule.configuration,
                    },
                  },
                },
              }
            : {}),
        },
        include: {
          subject: { select: { id: true, name: true, code: true } },
          options: { orderBy: { optionOrder: 'asc' } },
          evaluationRule: true,
        },
      });

      // Keep MCQ correctOptionId synchronized if options were recreated
      if (updated.questionType === QuestionType.MULTIPLE_CHOICE && updated.options.length > 0 && updated.evaluationRule) {
        const correctOpt = updated.options.find((o) => o.isCorrect);
        if (correctOpt) {
          const currentCfg = (updated.evaluationRule.configuration ?? {}) as Record<string, unknown>;
          await tx.evaluationRule.update({
            where: { id: updated.evaluationRule.id },
            data: {
              configuration: {
                ...currentCfg,
                correctOptionId: correctOpt.id,
                correctOptionLabel: correctOpt.label,
              },
            },
          });
          updated.evaluationRule.configuration = {
            ...currentCfg,
            correctOptionId: correctOpt.id,
            correctOptionLabel: correctOpt.label,
          };
        }
      }

      return updated;
    });
  }

  async archive(id: string) {
    return prisma.question.update({
      where: { id },
      data: { isActive: false },
    });
  }

  async hardDelete(id: string) {
    return prisma.question.delete({ where: { id } });
  }
}

export const questionRepository = new QuestionRepository();
