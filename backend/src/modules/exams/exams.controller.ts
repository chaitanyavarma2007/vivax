import { Request, Response } from 'express';
import { buildPaginationMeta, sendSuccess } from '../../utils/ApiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { examsService } from './exams.service';

export const listExamsController = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as {
    page: number;
    limit: number;
    subjectId?: string;
    status?: any;
    search?: string;
  };
  const { items, total } = await examsService.listExams(query, req.user!);
  return sendSuccess(res, items, 200, undefined, buildPaginationMeta(query.page, query.limit, total));
});

export const getExamController = asyncHandler(async (req: Request, res: Response) => {
  const exam = await examsService.getExamById(String(req.params.id), req.user!);
  return sendSuccess(res, exam);
});

export const createExamController = asyncHandler(async (req: Request, res: Response) => {
  const exam = await examsService.createExam(req.body, req.user!);
  return sendSuccess(res, exam, 201, 'Examination created successfully');
});

export const updateExamController = asyncHandler(async (req: Request, res: Response) => {
  const exam = await examsService.updateExam(String(req.params.id), req.body, req.user!);
  return sendSuccess(res, exam, 200, 'Examination updated successfully');
});

export const enrollExamStudentsController = asyncHandler(async (req: Request, res: Response) => {
  const enrollments = await examsService.enrollStudents(
    String(req.params.id),
    req.body.studentIds,
    req.user!
  );
  return sendSuccess(res, enrollments, 200, 'Students enrolled in examination');
});

export const scheduleExamController = asyncHandler(async (req: Request, res: Response) => {
  const exam = await examsService.scheduleExam(String(req.params.id), req.user!);
  return sendSuccess(res, exam, 200, 'Examination scheduled');
});

export const closeExamController = asyncHandler(async (req: Request, res: Response) => {
  const exam = await examsService.closeExam(String(req.params.id), req.user!);
  return sendSuccess(res, exam, 200, 'Examination closed');
});

export const cancelExamController = asyncHandler(async (req: Request, res: Response) => {
  const exam = await examsService.cancelExam(String(req.params.id), req.user!);
  return sendSuccess(res, exam, 200, 'Examination cancelled');
});

export const publishExamController = asyncHandler(async (req: Request, res: Response) => {
  const exam = await examsService.publishExam(String(req.params.id), req.user!);
  return sendSuccess(res, exam, 200, 'Examination results published');
});
