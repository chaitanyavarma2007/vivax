import { Prisma, Role } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { academicRepository } from '../../repositories/academic.repository';
import { auditRepository } from '../../repositories/audit.repository';
import { userRepository } from '../../repositories/user.repository';
import { ApiError } from '../../utils/ApiError';

export class AcademicService {
  // Departments
  async listDepartments() {
    return academicRepository.listDepartments();
  }

  async createDepartment(data: { name: string; code: string }, actorId: string) {
    const dept = await academicRepository.createDepartment(data);
    await auditRepository.create({
      userId: actorId,
      action: 'DEPARTMENT_CREATED',
      entityType: 'Department',
      entityId: dept.id,
      metadata: { name: dept.name, code: dept.code },
    });
    return dept;
  }

  async updateDepartment(id: string, data: { name?: string; code?: string }, actorId: string) {
    const dept = await academicRepository.updateDepartment(id, data);
    await auditRepository.create({
      userId: actorId,
      action: 'DEPARTMENT_UPDATED',
      entityType: 'Department',
      entityId: dept.id,
      metadata: data,
    });
    return dept;
  }

  // Subjects
  async listSubjects(
    params: { page: number; limit: number; departmentId?: string; search?: string },
    actor: { id: string; role: Role }
  ) {
    return academicRepository.findSubjects({
      ...params,
      ...(actor.role === Role.FACULTY ? { facultyId: actor.id } : {}),
      ...(actor.role === Role.STUDENT ? { studentId: actor.id } : {}),
    });
  }

  async getSubjectById(id: string, actor: { id: string; role: Role }) {
    const subject = await academicRepository.findSubjectById(id);
    if (!subject) {
      throw ApiError.notFound('Subject not found', 'SUBJECT_NOT_FOUND');
    }

    if (actor.role === Role.FACULTY) {
      const assigned = await academicRepository.isFacultyAssignedToSubject(actor.id, id);
      if (!assigned) {
        throw ApiError.forbidden('You are not assigned to this subject', 'SUBJECT_ACCESS_DENIED');
      }
    }

    if (actor.role === Role.STUDENT) {
      const enrolled = subject.enrollments.some((e) => e.studentId === actor.id);
      if (!enrolled) {
        throw ApiError.forbidden('You are not enrolled in this subject', 'SUBJECT_ACCESS_DENIED');
      }
      // Strip other students' enrollment records from student view
      return {
        ...subject,
        enrollments: subject.enrollments.filter((e) => e.studentId === actor.id),
      };
    }

    return subject;
  }

  async createSubject(data: { departmentId: string; name: string; code: string }, actorId: string) {
    const dept = await prisma.department.findUnique({ where: { id: data.departmentId } });
    if (!dept) {
      throw ApiError.notFound('Department not found', 'DEPARTMENT_NOT_FOUND');
    }
    const subject = await academicRepository.createSubject(data);
    await auditRepository.create({
      userId: actorId,
      action: 'SUBJECT_CREATED',
      entityType: 'Subject',
      entityId: subject.id,
      metadata: { name: subject.name, code: subject.code },
    });
    return subject;
  }

  async updateSubject(
    id: string,
    data: { departmentId?: string; name?: string; code?: string },
    actorId: string
  ) {
    const subject = await academicRepository.updateSubject(id, data);
    await auditRepository.create({
      userId: actorId,
      action: 'SUBJECT_UPDATED',
      entityType: 'Subject',
      entityId: subject.id,
      metadata: data,
    });
    return subject;
  }

  // Faculty Assignments
  async listFacultyAssignments(actor: { id: string; role: Role }) {
    return academicRepository.listFacultyAssignments(
      actor.role === Role.FACULTY ? actor.id : undefined
    );
  }

  async assignFaculty(facultyId: string, subjectId: string, actorId: string) {
    const user = await userRepository.findById(facultyId);
    if (!user || user.role !== Role.FACULTY) {
      throw ApiError.badRequest('Target user must be an active Faculty member', 'INVALID_FACULTY_USER');
    }
    const subject = await prisma.subject.findUnique({ where: { id: subjectId } });
    if (!subject) {
      throw ApiError.notFound('Subject not found', 'SUBJECT_NOT_FOUND');
    }

    const assignment = await academicRepository.assignFaculty(facultyId, subjectId);
    await auditRepository.create({
      userId: actorId,
      action: 'FACULTY_ASSIGNED_TO_SUBJECT',
      entityType: 'FacultyAssignment',
      entityId: assignment.id,
      metadata: { facultyId, subjectId },
    });
    return assignment;
  }

  async unassignFaculty(facultyId: string, subjectId: string, actorId: string) {
    await academicRepository.unassignFaculty(facultyId, subjectId);
    await auditRepository.create({
      userId: actorId,
      action: 'FACULTY_UNASSIGNED_FROM_SUBJECT',
      entityType: 'FacultyAssignment',
      metadata: { facultyId, subjectId },
    });
  }

  // Student Enrollments
  async listEnrollments(params: { subjectId?: string; studentId?: string }, actor: { id: string; role: Role }) {
    if (actor.role === Role.STUDENT) {
      return academicRepository.listEnrollments({ studentId: actor.id, subjectId: params.subjectId });
    }
    if (actor.role === Role.FACULTY && params.subjectId) {
      const assigned = await academicRepository.isFacultyAssignedToSubject(actor.id, params.subjectId);
      if (!assigned) {
        throw ApiError.forbidden('You are not assigned to this subject', 'SUBJECT_ACCESS_DENIED');
      }
    }
    return academicRepository.listEnrollments(params);
  }

  async enrollStudent(studentId: string, subjectId: string, actor: { id: string; role: Role }) {
    if (actor.role === Role.FACULTY) {
      const assigned = await academicRepository.isFacultyAssignedToSubject(actor.id, subjectId);
      if (!assigned) {
        throw ApiError.forbidden('You are not assigned to this subject', 'SUBJECT_ACCESS_DENIED');
      }
    }

    const user = await userRepository.findById(studentId);
    if (!user || user.role !== Role.STUDENT) {
      throw ApiError.badRequest('Target user must be a Student', 'INVALID_STUDENT_USER');
    }
    const subject = await prisma.subject.findUnique({ where: { id: subjectId } });
    if (!subject) {
      throw ApiError.notFound('Subject not found', 'SUBJECT_NOT_FOUND');
    }

    const enrollment = await academicRepository.enrollStudent(studentId, subjectId);
    await auditRepository.create({
      userId: actor.id,
      action: 'STUDENT_ENROLLED_IN_SUBJECT',
      entityType: 'Enrollment',
      entityId: enrollment.id,
      metadata: { studentId, subjectId },
    });
    return enrollment;
  }

  async unenrollStudent(studentId: string, subjectId: string, actorId: string) {
    await academicRepository.unenrollStudent(studentId, subjectId);
    await auditRepository.create({
      userId: actorId,
      action: 'STUDENT_UNENROLLED_FROM_SUBJECT',
      entityType: 'Enrollment',
      metadata: { studentId, subjectId },
    });
  }

  // System settings
  async listSettings() {
    return academicRepository.listSettings();
  }

  async upsertSetting(key: string, value: Prisma.InputJsonValue, description: string | undefined, actorId: string) {
    const setting = await academicRepository.upsertSetting(key, value, description, actorId);
    await auditRepository.create({
      userId: actorId,
      action: 'SYSTEM_SETTING_UPDATED',
      entityType: 'SystemSetting',
      entityId: key,
      metadata: { key },
    });
    return setting;
  }
}

export const academicService = new AcademicService();
