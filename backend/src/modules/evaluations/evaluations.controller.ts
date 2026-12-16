import { Request, Response } from 'express';
import { sendSuccess } from '../../utils/ApiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { evaluationsService } from './evaluations.service';

export const listPendingReviewsController = asyncHandler(async (req: Request, res: Response) => {
  const sessions = await evaluationsService.listPendingReviews(req.user!);
  return sendSuccess(res, sessions);
});

export const getSessionEvaluationController = asyncHandler(async (req: Request, res: Response) => {
  const session = await evaluationsService.getSessionEvaluation(
    String(req.params.sessionId),
    req.user!
  );
  return sendSuccess(res, session);
});

export const reviewSessionController = asyncHandler(async (req: Request, res: Response) => {
  const updated = await evaluationsService.reviewSession(
    String(req.params.sessionId),
    req.body.reviews,
    req.user!
  );
  return sendSuccess(res, updated, 200, 'Manual evaluation saved');
});

export const overrideScoreController = asyncHandler(async (req: Request, res: Response) => {
  const updated = await evaluationsService.overrideScore(
    String(req.params.id),
    req.body.awardedMarks,
    req.body.reason,
    req.user!
  );
  return sendSuccess(res, updated, 200, 'Evaluation score overridden');
});
