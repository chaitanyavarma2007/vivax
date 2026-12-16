import { Request, Response } from 'express';
import { buildPaginationMeta, sendSuccess } from '../../utils/ApiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { academicService } from './academic.service';

export const listDepartmentsController = asyncHandler(async (_req: Request, res: Response) => {
  const depts = await academicService.listDepartments();
  return sendSuccess(res, depts);
});

export const createDepartmentController = asyncHandler(async (req: Request, res: Response) => {
  const dept = await academicService.createDepartment(req.body, req.user!.id);
  return sendSuccess(res, dept, 201, 'Department created successfully');
});

export const updateDepartmentController = asyncHandler(async (req: Request, res: Response) => {
  const dept = await academicService.updateDepartment(String(req.params.id), req.body, req.user!.id);
  return sendSuccess(res, dept, 200, 'Department updated successfully');
});

export const listSubjectsController = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as {
    page: number;
    limit: number;
    departmentId?: string;
    search?: string;
  };
  const { items, total } = await academicService.listSubjects(query, req.user!);
  return sendSuccess(res, items, 200, undefined, buildPaginationMeta(query.page, query.limit, total));
});

export const getSubjectController = asyncHandler(async (req: Request, res: Response) => {
  const subject = await academicService.getSubjectById(String(req.params.id), req.user!);
  return sendSuccess(res, subject);
});

export const createSubjectController = asyncHandler(async (req: Request, res: Response) => {
  const subject = await academicService.createSubject(req.body, req.user!.id);
  return sendSuccess(res, subject, 201, 'Subject created successfully');
});

export const updateSubjectController = asyncHandler(async (req: Request, res: Response) => {
  const subject = await academicService.updateSubject(String(req.params.id), req.body, req.user!.id);
  return sendSuccess(res, subject, 200, 'Subject updated successfully');
});

export const listFacultyAssignmentsController = asyncHandler(async (req: Request, res: Response) => {
  const items = await academicService.listFacultyAssignments(req.user!);
  return sendSuccess(res, items);
});

export const assignFacultyController = asyncHandler(async (req: Request, res: Response) => {
  const assignment = await academicService.assignFaculty(
    req.body.facultyId,
    req.body.subjectId,
    req.user!.id
  );
  return sendSuccess(res, assignment, 201, 'Faculty assigned to subject');
});

export const unassignFacultyController = asyncHandler(async (req: Request, res: Response) => {
  await academicService.unassignFaculty(
    String(req.params.facultyId),
    String(req.params.subjectId),
    req.user!.id
  );
  return sendSuccess(res, { unassigned: true });
});

export const listEnrollmentsController = asyncHandler(async (req: Request, res: Response) => {
  const items = await academicService.listEnrollments(
    {
      subjectId: req.query.subjectId as string | undefined,
      studentId: req.query.studentId as string | undefined,
    },
    req.user!
  );
  return sendSuccess(res, items);
});

export const enrollStudentController = asyncHandler(async (req: Request, res: Response) => {
  const enrollment = await academicService.enrollStudent(
    req.body.studentId,
    req.body.subjectId,
    req.user!
  );
  return sendSuccess(res, enrollment, 201, 'Student enrolled in subject');
});

export const unenrollStudentController = asyncHandler(async (req: Request, res: Response) => {
  await academicService.unenrollStudent(
    String(req.params.studentId),
    String(req.params.subjectId),
    req.user!.id
  );
  return sendSuccess(res, { unenrolled: true });
});

export const listSettingsController = asyncHandler(async (_req: Request, res: Response) => {
  const settings = await academicService.listSettings();
  return sendSuccess(res, settings);
});

export const upsertSettingController = asyncHandler(async (req: Request, res: Response) => {
  const setting = await academicService.upsertSetting(
    req.body.key,
    req.body.value,
    req.body.description,
    req.user!.id
  );
  return sendSuccess(res, setting, 200, 'Setting saved');
});
