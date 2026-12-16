import { z } from 'zod';

export const reviewAnswerItemSchema = z.object({
  evaluationResultId: z.string().uuid(),
  awardedMarks: z.number().min(0),
  reason: z.string().trim().min(3, 'A mandatory explanation is required for evaluation/override').max(1000),
});

export const reviewSessionSchema = z.object({
  reviews: z.array(reviewAnswerItemSchema).min(1),
});

export const overrideScoreSchema = z.object({
  awardedMarks: z.number().min(0),
  reason: z.string().trim().min(3, 'A mandatory explanation is required when overriding a score').max(1000),
});
