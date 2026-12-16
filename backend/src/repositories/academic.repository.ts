import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';

export class AcademicRepository {
  // Departments
  async listDepartments() {
    return prisma.department.findMany({
      include: {
        _count: { select: { subjects: true, users: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  async createDepartment(data: { name: string; code: string }) {
    return prisma.department.create({ data });
  }

  async updateDepartment(id: string, data: { name?: string; code?: string }) {
    return prisma.department.update({ where: { id }, data });
  }

  // Subjects
  async findSubjects(params: {
    page: number;
    limit: number;
    departmentId?: string;
    facultyId?: string;
    studentId?: string;
    search?: string;
  }) {
    const where: Prisma.SubjectWhereInput = {};
    if (params.departmentId) where.departmentId = params.departmentId;
    if (params.facultyId) {
      where.facultyAssignments = { some: { facultyId: params.facultyId } };
    }
    if (params.studentId) {
      where.enrollments = { some: { studentId: params.studentId } };
    }
    if (params.search) {
      where.OR = [
        { name: { contains: params.search, mode: 'insensitive' } },
        { code: { contains: params.search, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.subject.findMany({
        where,
        include: {
          department: true,
          _count: {
            select: {
              questions: true,
              examinations: true,
              facultyAssignments: true,
              enrollments: true,
            },
          },
        },
        orderBy: { name: 'asc' },
        skip: (params.page - 1) * params.limit,
        take: params.limit,
      }),
      prisma.subject.count({ where }),
    ]);

    return { items, total };
  }

  async findSubjectById(id: string) {
    return prisma.subject.findUnique({
      where: { id },
      include: {
        department: true,
        facultyAssignments: {
          include: {
            faculty: { select: { id: true, name: true, email: true, isActive: true } },
          },
        },
        enrollments: {
          include: {
            student: { select: { id: true, name: true, email: true, isActive: true } },
          },
        },
        _count: {
          select: { questions: true, examinations: true },
        },
      },
    });
  }

  async createSubject(data: { departmentId: string; name: string; code: string }) {
    return prisma.subject.create({
      data,
      include: { department: true },
    });
  }

  async updateSubject(id: string, data: { departmentId?: string; name?: string; code?: string }) {
    return prisma.subject.update({
      where: { id },
      data,
      include: { department: true },
    });
  }

  // Faculty Assignments
  async isFacultyAssignedToSubject(facultyId: string, subjectId: string): Promise<boolean> {
    const assignment = await prisma.facultyAssignment.findUnique({
      where: { facultyId_subjectId: { facultyId, subjectId } },
    });
    return Boolean(assignment);
  }

  async assignFaculty(facultyId: string, subjectId: string) {
    return prisma.facultyAssignment.upsert({
      where: { facultyId_subjectId: { facultyId, subjectId } },
      create: { facultyId, subjectId },
      update: {},
      include: {
        faculty: { select: { id: true, name: true, email: true } },
        subject: { select: { id: true, name: true, code: true } },
      },
    });
  }

  async unassignFaculty(facultyId: string, subjectId: string) {
    return prisma.facultyAssignment.delete({
      where: { facultyId_subjectId: { facultyId, subjectId } },
    });
  }

  async listFacultyAssignments(facultyId?: string) {
    return prisma.facultyAssignment.findMany({
      where: facultyId ? { facultyId } : undefined,
      include: {
        faculty: { select: { id: true, name: true, email: true, isActive: true } },
        subject: { include: { department: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // Student Enrollments
  async enrollStudent(studentId: string, subjectId: string) {
    return prisma.enrollment.upsert({
      where: { studentId_subjectId: { studentId, subjectId } },
      create: { studentId, subjectId },
      update: {},
      include: {
        student: { select: { id: true, name: true, email: true } },
        subject: { select: { id: true, name: true, code: true } },
      },
    });
  }

  async unenrollStudent(studentId: string, subjectId: string) {
    return prisma.enrollment.delete({
      where: { studentId_subjectId: { studentId, subjectId } },
    });
  }

  async listEnrollments(params: { subjectId?: string; studentId?: string }) {
    return prisma.enrollment.findMany({
      where: {
        ...(params.subjectId ? { subjectId: params.subjectId } : {}),
        ...(params.studentId ? { studentId: params.studentId } : {}),
      },
      include: {
        student: { select: { id: true, name: true, email: true, isActive: true } },
        subject: { include: { department: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // System settings
  async listSettings() {
    return prisma.systemSetting.findMany({ orderBy: { key: 'asc' } });
  }

  async upsertSetting(key: string, value: Prisma.InputJsonValue, description: string | undefined, updatedBy: string) {
    return prisma.systemSetting.upsert({
      where: { key },
      create: { key, value, description, updatedBy },
      update: { value, ...(description !== undefined ? { description } : {}), updatedBy },
    });
  }
}

export const academicRepository = new AcademicRepository();
