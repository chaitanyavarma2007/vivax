import { Request, Response } from 'express';
import { ApiError } from '../../utils/ApiError';
import { sendSuccess } from '../../utils/ApiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { sessionsService } from './sessions.service';

export const startExamController = asyncHandler(async (req: Request, res: Response) => {
  const result = await sessionsService.startExam(String(req.params.id), req.user!.id);
  return sendSuccess(
    res,
    result.session,
    result.resumed ? 200 : 201,
    result.resumed ? 'Resumed active examination session' : 'Examination session started',
    { resumed: result.resumed }
  );
});

export const getSessionController = asyncHandler(async (req: Request, res: Response) => {
  const session = await sessionsService.getSession(String(req.params.id), req.user!);
  return sendSuccess(res, session);
});

export const getSessionStatusController = asyncHandler(async (req: Request, res: Response) => {
  const status = await sessionsService.getSessionStatus(String(req.params.id), req.user!);
  return sendSuccess(res, status);
});

export const saveAnswerController = asyncHandler(async (req: Request, res: Response) => {
  const answer = await sessionsService.saveAnswer(
    String(req.params.id),
    String(req.params.questionId),
    req.user!.id,
    req.body
  );
  return sendSuccess(res, answer, 200, 'Answer saved');
});

export const uploadRecordingController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) {
    throw ApiError.badRequest('Audio recording file is required', 'RECORDING_FILE_MISSING');
  }
  const questionId = req.body.questionId as string | undefined;
  if (!questionId) {
    throw ApiError.badRequest('questionId is required', 'QUESTION_ID_MISSING');
  }
  const durationSec = req.body.durationSec ? Number(req.body.durationSec) : undefined;
  const answer = await sessionsService.attachRecording(
    String(req.params.id),
    questionId,
    req.user!.id,
    req.file,
    Number.isFinite(durationSec) ? durationSec : undefined
  );
  return sendSuccess(res, answer, 201, 'Recording uploaded');
});

export const getRecordingController = asyncHandler(async (req: Request, res: Response) => {
  const { filePath, mimeType } = await sessionsService.getRecordingFile(
    String(req.params.id),
    String(req.params.questionId),
    req.user!
  );
  res.setHeader('Content-Type', mimeType);
  return res.sendFile(filePath);
});

export const submitSessionController = asyncHandler(async (req: Request, res: Response) => {
  const result = await sessionsService.submitSession(String(req.params.id), req.user!.id);
  return sendSuccess(
    res,
    result.session,
    200,
    result.alreadySubmitted ? 'Session was already submitted' : 'Examination submitted successfully',
    { alreadySubmitted: result.alreadySubmitted }
  );
});

export const listStudentHistoryController = asyncHandler(async (req: Request, res: Response) => {
  const history = await sessionsService.listStudentHistory(req.user!.id);
  return sendSuccess(res, history);
});

export const listActiveSessionsController = asyncHandler(async (req: Request, res: Response) => {
  const sessions = await sessionsService.listActiveSessions(req.user!);
  return sendSuccess(res, sessions);
});

export const listExamSessionsController = asyncHandler(async (req: Request, res: Response) => {
  const sessions = await sessionsService.listSessionsByExam(String(req.params.id), req.user!);
  return sendSuccess(res, sessions);
});
