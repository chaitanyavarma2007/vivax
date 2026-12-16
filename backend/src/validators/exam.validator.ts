import { ExamStatus } from '@prisma/client';
import { z } from 'zod';

const examConfigurationSchema = z.object({
  difficultyDistribution: z
    .object({
      EASY: z.number().int().min(0).optional(),
      MEDIUM: z.number().int().min(0).optional(),
      HARD: z.number().int().min(0).optional(),
    })
    .optional(),
  topicDistribution: z.record(z.string(), z.number().int().min(0)).optional(),
  allowBacktracking: z.boolean().default(true),
  randomizeOrder: z.boolean().default(true),
  requireRecordingForOral: z.boolean().default(false),
  autoPublishWhenEvaluated: z.boolean().default(false),
});

export const createExamSchema = z.object({
  subjectId: z.string().uuid(),
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().max(2000).nullable().optional(),
  instructions: z.string().trim().max(5000).nullable().optional(),
  startTime: z.coerce.date(),
  endTime: z.coerce.date(),
  duration: z.number().int().min(1).max(600),
  questionCount: z.number().int().min(1).max(100).default(5),
  maximumMarks: z.number().positive().max(1000).default(10),
  passingMarks: z.number().min(0).max(1000).default(4),
  maximumAttempts: z.number().int().min(1).max(10).default(1),
  configuration: examConfigurationSchema.default({}),
  studentIds: z.array(z.string().uuid()).optional(),
});

export const updateExamSchema = createExamSchema.partial().omit({ subjectId: true });

export const listExamsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  subjectId: z.string().uuid().optional(),
  status: z.nativeEnum(ExamStatus).optional(),
  search: z.string().trim().max(120).optional(),
});

export const enrollExamStudentsSchema = z.object({
  studentIds: z.array(z.string().uuid()).min(1, 'At least one student ID is required'),
});
