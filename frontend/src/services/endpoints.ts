import { apiClient } from './apiClient';
import {
  AuditLog,
  Department,
  ExamSession,
  Examination,
  PaginationMeta,
  Question,
  Role,
  Subject,
  User,
} from '../types/api';

export interface PaginatedResult<T> {
  items: T[];
  meta: PaginationMeta;
}

export const authApi = {
  login: async (email: string, password: string) => {
    const res = await apiClient.post('/auth/login', { email, password });
    return res.data.data as { accessToken: string; csrfToken: string; user: User };
  },
  logout: async () => {
    await apiClient.post('/auth/logout');
  },
  me: async () => {
    const res = await apiClient.get('/auth/me');
    return res.data.data as User & {
      facultyAssignments?: Array<{ subject: Subject }>;
      enrollments?: Array<{ subject: Subject }>;
    };
  },
};

export const usersApi = {
  list: async (params: Record<string, unknown>) => {
    const res = await apiClient.get('/users', { params });
    return { items: res.data.data as User[], meta: res.data.meta as PaginationMeta };
  },
  create: async (payload: {
    name: string;
    email: string;
    password: string;
    role: Role;
    departmentId?: string | null;
  }) => {
    const res = await apiClient.post('/users', payload);
    return res.data.data as User;
  },
  update: async (id: string, payload: Record<string, unknown>) => {
    const res = await apiClient.patch(`/users/${id}`, payload);
    return res.data.data as User;
  },
};

export const academicApi = {
  listDepartments: async () => {
    const res = await apiClient.get('/departments');
    return res.data.data as Department[];
  },
  createDepartment: async (payload: { name: string; code: string }) => {
    const res = await apiClient.post('/departments', payload);
    return res.data.data as Department;
  },
  updateDepartment: async (id: string, payload: { name?: string; code?: string }) => {
    const res = await apiClient.patch(`/departments/${id}`, payload);
    return res.data.data as Department;
  },
  listSubjects: async (params?: Record<string, unknown>) => {
    const res = await apiClient.get('/subjects', { params });
    return { items: res.data.data as Subject[], meta: res.data.meta as PaginationMeta };
  },
  createSubject: async (payload: { departmentId: string; name: string; code: string }) => {
    const res = await apiClient.post('/subjects', payload);
    return res.data.data as Subject;
  },
  updateSubject: async (id: string, payload: Record<string, unknown>) => {
    const res = await apiClient.patch(`/subjects/${id}`, payload);
    return res.data.data as Subject;
  },
  listFacultyAssignments: async () => {
    const res = await apiClient.get('/faculty-assignments');
    return res.data.data as Array<{
      id: string;
      facultyId: string;
      subjectId: string;
      faculty: User;
      subject: Subject;
    }>;
  },
  assignFaculty: async (facultyId: string, subjectId: string) => {
    const res = await apiClient.post('/faculty-assignments', { facultyId, subjectId });
    return res.data.data;
  },
  unassignFaculty: async (facultyId: string, subjectId: string) => {
    await apiClient.delete(`/faculty-assignments/${facultyId}/${subjectId}`);
  },
  listEnrollments: async (params?: Record<string, unknown>) => {
    const res = await apiClient.get('/enrollments', { params });
    return res.data.data as Array<{
      id: string;
      studentId: string;
      subjectId: string;
      student: User;
      subject: Subject;
    }>;
  },
  enrollStudent: async (studentId: string, subjectId: string) => {
    const res = await apiClient.post('/enrollments', { studentId, subjectId });
    return res.data.data;
  },
  listSettings: async () => {
    const res = await apiClient.get('/settings');
    return res.data.data as Array<{
      key: string;
      value: unknown;
      description?: string;
      updatedAt: string;
    }>;
  },
  upsertSetting: async (payload: { key: string; value: unknown; description?: string }) => {
    const res = await apiClient.put('/settings', payload);
    return res.data.data;
  },
};

export const questionsApi = {
  list: async (params?: Record<string, unknown>) => {
    const res = await apiClient.get('/questions', { params });
    return { items: res.data.data as Question[], meta: res.data.meta as PaginationMeta };
  },
  get: async (id: string) => {
    const res = await apiClient.get(`/questions/${id}`);
    return res.data.data as Question;
  },
  create: async (payload: Record<string, unknown>) => {
    const res = await apiClient.post('/questions', payload);
    return res.data.data as Question;
  },
  update: async (id: string, payload: Record<string, unknown>) => {
    const res = await apiClient.patch(`/questions/${id}`, payload);
    return res.data.data as Question;
  },
  deleteOrArchive: async (id: string) => {
    const res = await apiClient.delete(`/questions/${id}`);
    return res.data.data;
  },
  importQuestions: async (payload: {
    subjectId: string;
    format: 'json' | 'csv';
    questions?: unknown[];
    csvContent?: string;
  }) => {
    const res = await apiClient.post('/questions/import', payload);
    return res.data.data as {
      totalRows: number;
      importedCount: number;
      duplicateCount: number;
      invalidCount: number;
      duplicates: Array<{ row: number; questionText: string; reason: string }>;
      invalidRows: Array<{ row: number; errors: string[] }>;
    };
  },
};

export const examsApi = {
  list: async (params?: Record<string, unknown>) => {
    const res = await apiClient.get('/exams', { params });
    return { items: res.data.data as Examination[], meta: res.data.meta as PaginationMeta };
  },
  get: async (id: string) => {
    const res = await apiClient.get(`/exams/${id}`);
    return res.data.data as Examination;
  },
  create: async (payload: Record<string, unknown>) => {
    const res = await apiClient.post('/exams', payload);
    return res.data.data as Examination;
  },
  update: async (id: string, payload: Record<string, unknown>) => {
    const res = await apiClient.patch(`/exams/${id}`, payload);
    return res.data.data as Examination;
  },
  enrollStudents: async (id: string, studentIds: string[]) => {
    const res = await apiClient.post(`/exams/${id}/enrollments`, { studentIds });
    return res.data.data;
  },
  schedule: async (id: string) => {
    const res = await apiClient.post(`/exams/${id}/schedule`);
    return res.data.data as Examination;
  },
  close: async (id: string) => {
    const res = await apiClient.post(`/exams/${id}/close`);
    return res.data.data as Examination;
  },
  cancel: async (id: string) => {
    const res = await apiClient.post(`/exams/${id}/cancel`);
    return res.data.data as Examination;
  },
  publish: async (id: string) => {
    const res = await apiClient.post(`/exams/${id}/publish`);
    return res.data.data as Examination;
  },
  start: async (id: string) => {
    const res = await apiClient.post(`/exams/${id}/start`);
    return res.data.data as ExamSession;
  },
};

export const sessionsApi = {
  get: async (id: string) => {
    const res = await apiClient.get(`/sessions/${id}`);
    return res.data.data as ExamSession;
  },
  status: async (id: string) => {
    const res = await apiClient.get(`/sessions/${id}/status`);
    return res.data.data as {
      sessionId: string;
      status: string;
      expiresAt: string;
      remainingSeconds: number;
    };
  },
  saveAnswer: async (
    sessionId: string,
    questionId: string,
    payload: { answerText?: string | null; selectedOptionId?: string | null; expectedVersion?: number }
  ) => {
    const res = await apiClient.put(`/sessions/${sessionId}/answers/${questionId}`, payload);
    return res.data.data;
  },
  uploadRecording: async (
    sessionId: string,
    questionId: string,
    blob: Blob,
    durationSec: number
  ) => {
    const form = new FormData();
    form.append('audio', blob, 'response.webm');
    form.append('questionId', questionId);
    form.append('durationSec', String(Math.round(durationSec)));
    const res = await apiClient.post(`/sessions/${sessionId}/recordings`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.data;
  },
  submit: async (sessionId: string) => {
    const res = await apiClient.post(`/sessions/${sessionId}/submit`);
    return res.data.data as ExamSession;
  },
  history: async () => {
    const res = await apiClient.get('/sessions/history');
    return res.data.data as ExamSession[];
  },
  active: async () => {
    const res = await apiClient.get('/sessions/active');
    return res.data.data as ExamSession[];
  },
  byExam: async (examId: string) => {
    const res = await apiClient.get(`/sessions/exam/${examId}`);
    return res.data.data as ExamSession[];
  },
};

export const evaluationsApi = {
  listPending: async () => {
    const res = await apiClient.get('/evaluations/pending');
    return res.data.data as ExamSession[];
  },
  getSession: async (sessionId: string) => {
    const res = await apiClient.get(`/evaluations/${sessionId}`);
    return res.data.data as ExamSession;
  },
  reviewSession: async (
    sessionId: string,
    reviews: Array<{ evaluationResultId: string; awardedMarks: number; reason: string }>
  ) => {
    const res = await apiClient.post(`/evaluations/${sessionId}/review`, { reviews });
    return res.data.data as ExamSession;
  },
  overrideScore: async (evaluationResultId: string, awardedMarks: number, reason: string) => {
    const res = await apiClient.patch(`/evaluations/results/${evaluationResultId}/score`, {
      awardedMarks,
      reason,
    });
    return res.data.data;
  },
};

export const reportsApi = {
  dashboard: async () => {
    const res = await apiClient.get('/reports/dashboard');
    return res.data.data;
  },
  student: async (studentId: string) => {
    const res = await apiClient.get(`/reports/student/${studentId}`);
    return res.data.data;
  },
  exam: async (examId: string) => {
    const res = await apiClient.get(`/reports/exam/${examId}`);
    return res.data.data;
  },
  exportExamUrl: (examId: string, format: 'csv' | 'html') =>
    `${apiClient.defaults.baseURL}/reports/exam/${examId}/export?format=${format}`,
};

export const auditApi = {
  list: async (params?: Record<string, unknown>) => {
    const res = await apiClient.get('/audit-logs', { params });
    return { items: res.data.data as AuditLog[], meta: res.data.meta as PaginationMeta };
  },
};
