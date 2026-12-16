import { Request, Response } from 'express';
import { sendSuccess } from '../../utils/ApiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { reportsService } from './reports.service';

export const getDashboardReportController = asyncHandler(async (req: Request, res: Response) => {
  const data = await reportsService.getDashboardSummary(req.user!);
  return sendSuccess(res, data);
});

export const getStudentReportController = asyncHandler(async (req: Request, res: Response) => {
  const data = await reportsService.getStudentReport(String(req.params.id), req.user!);
  return sendSuccess(res, data);
});

export const getExamReportController = asyncHandler(async (req: Request, res: Response) => {
  const data = await reportsService.getExamReport(String(req.params.id), req.user!);
  return sendSuccess(res, data);
});

export const exportExamReportController = asyncHandler(async (req: Request, res: Response) => {
  const format = req.query.format === 'html' ? 'html' : 'csv';
  const exported = await reportsService.exportExamReport(String(req.params.id), format, req.user!);
  res.setHeader('Content-Type', exported.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${exported.filename}"`);
  return res.status(200).send(exported.body);
});
