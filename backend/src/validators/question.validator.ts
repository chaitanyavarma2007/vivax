import { DifficultyLevel, QuestionType, StrategyType } from '@prisma/client';
import { z } from 'zod';

const questionOptionInputSchema = z.object({
  label: z.string().trim().min(1).max(10),
  optionText: z.string().trim().min(1).max(1000),
  isCorrect: z.boolean(),
});

const keywordGroupSchema = z.object({
  label: z.string().trim().max(100).optional(),
  terms: z.array(z.string().trim().min(1)).min(1),
  weight: z.number().min(0).max(100).optional(),
});

const optionalKeywordSchema = z.object({
  term: z.string().trim().min(1),
  alternatives: z.array(z.string().trim().min(1)).optional(),
  weight: z.number().min(0).max(100).optional(),
});

export const evaluationRuleConfigSchema = z.object({
  correctOptionId: z.string().optional(),
  correctOptionLabel: z.string().optional(),
  expectedBoolean: z.boolean().optional(),
  expectedAnswer: z.string().optional(),
  acceptedAlternatives: z.array(z.string()).optional(),
  caseSensitive: z.boolean().optional(),
  normalizeWhitespace: z.boolean().optional(),
  ignorePunctuation: z.boolean().optional(),
  expectedNumber: z.number().finite().optional(),
  toleranceType: z.enum(['ABSOLUTE', 'RELATIVE']).optional(),
  tolerance: z.number().min(0).optional(),
  requiredKeywordGroups: z.array(keywordGroupSchema).optional(),
  optionalKeywords: z.array(optionalKeywordSchema).optional(),
  prohibitedExpressions: z.array(z.string()).optional(),
  fullMarksThreshold: z.number().min(0).max(1).optional(),
  partialMarksThreshold: z.number().min(0).max(1).optional(),
  partialMarks: z.number().min(0).optional(),
  rubric: z
    .object({
      criteria: z
        .array(
          z.object({
            name: z.string().trim().min(1),
            maxMarks: z.number().min(0),
            description: z.string().optional(),
          })
        )
        .optional(),
      sampleAnswer: z.string().optional(),
      guidelines: z.string().optional(),
    })
    .optional(),
  allowNegativeMarks: z.boolean().optional(),
});

export const createQuestionSchema = z.object({
  subjectId: z.string().uuid(),
  topic: z.string().trim().min(1).max(120),
  questionText: z.string().trim().min(5).max(5000),
  questionType: z.nativeEnum(QuestionType),
  difficulty: z.nativeEnum(DifficultyLevel),
  maximumMarks: z.number().positive().max(100).default(2),
  isActive: z.boolean().default(true),
  options: z.array(questionOptionInputSchema).optional(),
  evaluationRule: z.object({
    strategyType: z.nativeEnum(StrategyType).optional(),
    configuration: evaluationRuleConfigSchema,
  }),
});

export const updateQuestionSchema = createQuestionSchema.partial().omit({ subjectId: true });

export const listQuestionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  subjectId: z.string().uuid().optional(),
  topic: z.string().trim().max(120).optional(),
  questionType: z.nativeEnum(QuestionType).optional(),
  difficulty: z.nativeEnum(DifficultyLevel).optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  search: z.string().trim().max(200).optional(),
  sortBy: z.enum(['createdAt', 'updatedAt', 'difficulty', 'topic', 'maximumMarks']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

export const importQuestionsJsonSchema = z.object({
  subjectId: z.string().uuid(),
  format: z.enum(['json', 'csv']).default('json'),
  questions: z.array(z.record(z.unknown())).optional(),
  csvContent: z.string().optional(),
});
