import { z } from 'zod';

export const saveAnswerSchema = z.object({
  answerText: z.string().max(20000).nullable().optional(),
  selectedOptionId: z.string().uuid().nullable().optional(),
  expectedVersion: z.number().int().min(1).optional(),
});

export const sessionQuestionParamsSchema = z.object({
  id: z.string().uuid(),
  questionId: z.string().uuid(),
});
