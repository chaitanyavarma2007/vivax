import { Request, Response } from 'express';
import { buildPaginationMeta, sendSuccess } from '../../utils/ApiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { questionsService } from './questions.service';

export const listQuestionsController = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as {
    page: number;
    limit: number;
    subjectId?: string;
    topic?: string;
    questionType?: any;
    difficulty?: any;
    isActive?: boolean;
    search?: string;
    sortBy?: any;
    sortOrder?: any;
  };

  const { items, total } = await questionsService.listQuestions(query, req.user!);
  return sendSuccess(res, items, 200, undefined, buildPaginationMeta(query.page, query.limit, total));
});

export const getQuestionController = asyncHandler(async (req: Request, res: Response) => {
  const question = await questionsService.getQuestionById(String(req.params.id), req.user!);
  return sendSuccess(res, question);
});

export const createQuestionController = asyncHandler(async (req: Request, res: Response) => {
  const question = await questionsService.createQuestion(req.body, req.user!);
  return sendSuccess(res, question, 201, 'Question created successfully');
});

export const updateQuestionController = asyncHandler(async (req: Request, res: Response) => {
  const question = await questionsService.updateQuestion(String(req.params.id), req.body, req.user!);
  return sendSuccess(res, question, 200, 'Question updated successfully');
});

export const deleteQuestionController = asyncHandler(async (req: Request, res: Response) => {
  const result = await questionsService.deleteOrArchiveQuestion(String(req.params.id), req.user!);
  return sendSuccess(res, result, 200, `Question ${result.action} successfully`);
});

export const importQuestionsController = asyncHandler(async (req: Request, res: Response) => {
  let payload = req.body;
  if (req.file) {
    const content = req.file.buffer.toString('utf8');
    const isCsv =
      req.file.originalname.toLowerCase().endsWith('.csv') ||
      req.body.format === 'csv';
    if (isCsv) {
      payload = {
        subjectId: req.body.subjectId,
        format: 'csv',
        csvContent: content,
      };
    } else {
      const parsedJson = JSON.parse(content);
      payload = {
        subjectId: req.body.subjectId,
        format: 'json',
        questions: Array.isArray(parsedJson) ? parsedJson : parsedJson.questions,
      };
    }
  }

  const report = await questionsService.importQuestions(payload, req.user!);
  return sendSuccess(res, report, 201, 'Question import processed');
});
