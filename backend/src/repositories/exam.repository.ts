import { ExamStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';

export class ExamRepository {
  async findMany(params: {
    page: number;
    limit: number;
    subjectId?: string;
    subjectIds?: string[];
    status?: ExamStatus;
    studentId?: string;
    search?: string;
  }) {
    const where: Prisma.ExaminationWhereInput = {};
    if (params.subjectId) {
      where.subjectId = params.subjectId;
    } else if (params.subjectIds) {
      where.subjectId = { in: params.subjectIds };
    }
    if (params.status) where.status = params.status;
    if (params.studentId) {
      where.enrollments = { some: { studentId: params.studentId } };
    }
    if (params.search) {
      where.OR = [
        { title: { contains: params.search, mode: 'insensitive' } },
        { description: { contains: params.search, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.examination.findMany({
        where,
        include: {
          subject: { select: { id: true, name: true, code: true } },
          creator: { select: { id: true, name: true, email: true } },
          _count: { select: { enrollments: true, sessions: true } },
        },
        orderBy: { startTime: 'desc' },
        skip: (params.page - 1) * params.limit,
        take: params.limit,
      }),
      prisma.examination.count({ where }),
    ]);

    return { items, total };
  }

  async findById(id: string) {
    return prisma.examination.findUnique({
      where: { id },
      include: {
        subject: { include: { department: true } },
        creator: { select: { id: true, name: true, email: true } },
        enrollments: {
          include: {
            student: { select: { id: true, name: true, email: true, isActive: true } },
          },
        },
        _count: { select: { sessions: true, enrollments: true } },
      },
    });
  }

  async create(data: {
    subjectId: string;
    createdBy: string;
    title: string;
    description?: string | null;
    instructions?: string | null;
    startTime: Date;
    endTime: Date;
    duration: number;
    questionCount: number;
    maximumMarks: number;
    passingMarks: number;
    maximumAttempts: number;
    configuration: Prisma.InputJsonValue;
  }) {
    return prisma.examination.create({
      data,
      include: {
        subject: { select: { id: true, name: true, code: true } },
        creator: { select: { id: true, name: true, email: true } },
      },
    });
  }

  async update(
    id: string,
    data: Partial<{
      title: string;
      description: string | null;
      instructions: string | null;
      startTime: Date;
      endTime: Date;
      duration: number;
      questionCount: number;
      maximumMarks: number;
      passingMarks: number;
      maximumAttempts: number;
      status: ExamStatus;
      configuration: Prisma.InputJsonValue;
      publishedAt: Date | null;
    }>
  ) {
    return prisma.examination.update({
      where: { id },
      data,
      include: {
        subject: { select: { id: true, name: true, code: true } },
        creator: { select: { id: true, name: true, email: true } },
        _count: { select: { enrollments: true, sessions: true } },
      },
    });
  }

  async enrollStudents(examinationId: string, studentIds: string[]) {
    return prisma.$transaction(async (tx) => {
      for (const studentId of studentIds) {
        await tx.examinationEnrollment.upsert({
          where: { examinationId_studentId: { examinationId, studentId } },
          create: { examinationId, studentId },
          update: {},
        });
      }
      return tx.examinationEnrollment.findMany({
        where: { examinationId },
        include: {
          student: { select: { id: true, name: true, email: true } },
        },
      });
    });
  }

  async isStudentEnrolled(examinationId: string, studentId: string): Promise<boolean> {
    const row = await prisma.examinationEnrollment.findUnique({
      where: { examinationId_studentId: { examinationId, studentId } },
    });
    return Boolean(row);
  }
}

export const examRepository = new ExamRepository();
