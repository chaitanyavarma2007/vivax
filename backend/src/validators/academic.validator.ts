import { z } from 'zod';

export const createDepartmentSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(20).toUpperCase(),
});

export const updateDepartmentSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  code: z.string().trim().min(2).max(20).toUpperCase().optional(),
});

export const createSubjectSchema = z.object({
  departmentId: z.string().uuid(),
  name: z.string().trim().min(2).max(150),
  code: z.string().trim().min(2).max(30).toUpperCase(),
});

export const updateSubjectSchema = z.object({
  departmentId: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(150).optional(),
  code: z.string().trim().min(2).max(30).toUpperCase().optional(),
});

export const listSubjectsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  departmentId: z.string().uuid().optional(),
  search: z.string().trim().max(120).optional(),
});

export const facultyAssignmentSchema = z.object({
  facultyId: z.string().uuid(),
  subjectId: z.string().uuid(),
});

export const studentEnrollmentSchema = z.object({
  studentId: z.string().uuid(),
  subjectId: z.string().uuid(),
});

export const upsertSystemSettingSchema = z.object({
  key: z.string().trim().min(2).max(100),
  value: z.unknown(),
  description: z.string().trim().max(300).optional(),
});
