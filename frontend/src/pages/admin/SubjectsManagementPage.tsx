import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { academicApi, usersApi } from '../../services/endpoints';
import { getApiErrorMessage } from '../../services/apiClient';
import { useToast } from '../../components/ui/Toast';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorState } from '../../components/ui/ErrorState';

export const SubjectsManagementPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [enrollStudentId, setEnrollStudentId] = useState('');
  const [enrollSubjectId, setEnrollSubjectId] = useState('');

  const subjectsQuery = useQuery({
    queryKey: ['subjects'],
    queryFn: () => academicApi.listSubjects({ page: 1, limit: 50 }),
  });

  const departmentsQuery = useQuery({
    queryKey: ['departments'],
    queryFn: academicApi.listDepartments,
  });

  const studentsQuery = useQuery({
    queryKey: ['users', 'students'],
    queryFn: () => usersApi.list({ page: 1, limit: 100, role: 'STUDENT' }),
  });

  const createSubjectMutation = useMutation({
    mutationFn: () => academicApi.createSubject({ departmentId, name, code }),
    onSuccess: () => {
      showToast('Subject created', 'success');
      setName('');
      setCode('');
      void qc.invalidateQueries({ queryKey: ['subjects'] });
    },
    onError: (err) => showToast('Create subject failed', 'error', getApiErrorMessage(err)),
  });

  const enrollMutation = useMutation({
    mutationFn: () => academicApi.enrollStudent(enrollStudentId, enrollSubjectId),
    onSuccess: () => {
      showToast('Student enrolled in subject', 'success');
      void qc.invalidateQueries({ queryKey: ['subjects'] });
    },
    onError: (err) => showToast('Enrollment failed', 'error', getApiErrorMessage(err)),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Subjects &amp; Enrollments</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Create subjects under departments and enroll students into subjects.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createSubjectMutation.mutate();
          }}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
        >
          <h2 className="text-sm font-semibold">Create Subject</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select
              required
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="">Department</option>
              {departmentsQuery.data?.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Subject Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <input
              required
              placeholder="Code (CS401)"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={createSubjectMutation.isPending}
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            Create Subject
          </button>
        </form>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            enrollMutation.mutate();
          }}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
        >
          <h2 className="text-sm font-semibold">Enroll Student in Subject</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              required
              value={enrollStudentId}
              onChange={(e) => setEnrollStudentId(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="">Select Student</option>
              {studentsQuery.data?.items.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name} ({st.email})
                </option>
              ))}
            </select>
            <select
              required
              value={enrollSubjectId}
              onChange={(e) => setEnrollSubjectId(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="">Select Subject</option>
              {subjectsQuery.data?.items.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} – {s.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={enrollMutation.isPending}
            className="rounded-lg bg-slate-800 dark:bg-slate-700 px-4 py-2 text-sm font-medium text-white hover:bg-slate-900"
          >
            Enroll Student
          </button>
        </form>
      </div>

      {subjectsQuery.isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : subjectsQuery.error ? (
        <ErrorState message="Failed to load subjects" onRetry={subjectsQuery.refetch} />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Questions</th>
                <th className="px-4 py-3">Exams</th>
                <th className="px-4 py-3">Students</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {subjectsQuery.data?.items.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-semibold">{s.code}</td>
                  <td className="px-4 py-3">{s.name}</td>
                  <td className="px-4 py-3 text-slate-500">{s.department?.name}</td>
                  <td className="px-4 py-3">{s._count?.questions ?? 0}</td>
                  <td className="px-4 py-3">{s._count?.examinations ?? 0}</td>
                  <td className="px-4 py-3">{s._count?.enrollments ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
