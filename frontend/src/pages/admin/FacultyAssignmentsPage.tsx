import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { academicApi, usersApi } from '../../services/endpoints';
import { getApiErrorMessage } from '../../services/apiClient';
import { useToast } from '../../components/ui/Toast';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorState } from '../../components/ui/ErrorState';

export const FacultyAssignmentsPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [facultyId, setFacultyId] = useState('');
  const [subjectId, setSubjectId] = useState('');

  const assignmentsQuery = useQuery({
    queryKey: ['faculty-assignments'],
    queryFn: academicApi.listFacultyAssignments,
  });

  const facultyQuery = useQuery({
    queryKey: ['users', 'faculty'],
    queryFn: () => usersApi.list({ page: 1, limit: 100, role: 'FACULTY' }),
  });

  const subjectsQuery = useQuery({
    queryKey: ['subjects'],
    queryFn: () => academicApi.listSubjects({ page: 1, limit: 100 }),
  });

  const assignMutation = useMutation({
    mutationFn: () => academicApi.assignFaculty(facultyId, subjectId),
    onSuccess: () => {
      showToast('Faculty assigned to subject', 'success');
      void qc.invalidateQueries({ queryKey: ['faculty-assignments'] });
    },
    onError: (err) => showToast('Assignment failed', 'error', getApiErrorMessage(err)),
  });

  const unassignMutation = useMutation({
    mutationFn: (pair: { facultyId: string; subjectId: string }) =>
      academicApi.unassignFaculty(pair.facultyId, pair.subjectId),
    onSuccess: () => {
      showToast('Assignment removed', 'success');
      void qc.invalidateQueries({ queryKey: ['faculty-assignments'] });
    },
    onError: (err) => showToast('Removal failed', 'error', getApiErrorMessage(err)),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Faculty Assignments</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Control which faculty members manage question banks and exams for each subject.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          assignMutation.mutate();
        }}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3"
      >
        <select
          required
          value={facultyId}
          onChange={(e) => setFacultyId(e.target.value)}
          className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
        >
          <option value="">Select Faculty Member</option>
          {facultyQuery.data?.items.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name} ({f.email})
            </option>
          ))}
        </select>
        <select
          required
          value={subjectId}
          onChange={(e) => setSubjectId(e.target.value)}
          className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
        >
          <option value="">Select Subject</option>
          {subjectsQuery.data?.items.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} – {s.name}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={assignMutation.isPending}
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
        >
          Assign Faculty
        </button>
      </form>

      {assignmentsQuery.isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : assignmentsQuery.error ? (
        <ErrorState message="Failed to load faculty assignments" onRetry={assignmentsQuery.refetch} />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Faculty Member</th>
                <th className="px-4 py-3">Subject</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {assignmentsQuery.data?.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-3">
                    <div className="font-medium">{a.faculty.name}</div>
                    <div className="text-xs text-slate-500">{a.faculty.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-medium">{a.subject.code}</span> – {a.subject.name}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        unassignMutation.mutate({ facultyId: a.facultyId, subjectId: a.subjectId })
                      }
                      className="rounded border border-rose-300 dark:border-rose-800 px-2.5 py-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950"
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
