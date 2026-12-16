import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Eye, Plus, Users } from 'lucide-react';
import { academicApi, examsApi } from '../../services/endpoints';
import { getApiErrorMessage } from '../../services/apiClient';
import { useToast } from '../../components/ui/Toast';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorState } from '../../components/ui/ErrorState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatLocalDateTime } from '../../utils/format';

export const ExamManagementPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['exams', 'faculty'],
    queryFn: () => examsApi.list({ page: 1, limit: 50 }),
  });

  const actionMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'schedule' | 'close' | 'cancel' | 'publish' }) =>
      examsApi[action](id),
    onSuccess: (exam) => {
      showToast(`Examination updated to ${exam.status}`, 'success');
      void qc.invalidateQueries({ queryKey: ['exams'] });
    },
    onError: (err) => showToast('Transition failed', 'error', getApiErrorMessage(err)),
  });

  const enrollAllSubjectStudentsMutation = useMutation({
    mutationFn: async ({ examId, subjectId }: { examId: string; subjectId: string }) => {
      const enrollments = await academicApi.listEnrollments({ subjectId });
      const studentIds = enrollments.map((e) => e.studentId);
      return examsApi.enrollStudents(examId, studentIds);
    },
    onSuccess: () => {
      showToast('Enrolled subject students into examination', 'success');
      void qc.invalidateQueries({ queryKey: ['exams'] });
    },
    onError: (err) => showToast('Enrollment failed', 'error', getApiErrorMessage(err)),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Examinations</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Schedule, monitor, close, and publish viva examinations.
          </p>
        </div>
        <Link
          to="/faculty/exams/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700"
        >
          <Plus className="h-4 w-4" />
          Create Examination
        </Link>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : error ? (
        <ErrorState message="Failed to load examinations" onRetry={refetch} />
      ) : (
        <div className="space-y-4">
          {data?.items.map((exam) => (
            <div
              key={exam.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-brand-600 dark:text-brand-400">
                    {exam.subject?.code}
                  </span>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    {exam.title}
                  </h3>
                  <StatusBadge value={exam.status} />
                </div>
                <p className="text-xs text-slate-500">
                  Window: {formatLocalDateTime(exam.startTime)} &ndash;{' '}
                  {formatLocalDateTime(exam.endTime)} &bull; {exam.duration} min &bull;{' '}
                  {exam.questionCount} questions ({exam.maximumMarks} marks, pass {exam.passingMarks})
                  &bull; {exam._count?.enrollments ?? 0} enrolled &bull;{' '}
                  {exam._count?.sessions ?? 0} sessions
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(exam.status === 'DRAFT' || exam.status === 'SCHEDULED' || exam.status === 'ACTIVE') && (
                  <button
                    type="button"
                    onClick={() =>
                      enrollAllSubjectStudentsMutation.mutate({
                        examId: exam.id,
                        subjectId: exam.subjectId,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Users className="h-3.5 w-3.5" />
                    Sync Subject Students
                  </button>
                )}
                {exam.status === 'DRAFT' && (
                  <button
                    type="button"
                    onClick={() => actionMutation.mutate({ id: exam.id, action: 'schedule' })}
                    className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                  >
                    Schedule
                  </button>
                )}
                {(exam.status === 'ACTIVE' || exam.status === 'SCHEDULED') && (
                  <button
                    type="button"
                    onClick={() => actionMutation.mutate({ id: exam.id, action: 'close' })}
                    className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
                  >
                    Close
                  </button>
                )}
                {(exam.status === 'CLOSED' || exam.status === 'EVALUATED') && (
                  <button
                    type="button"
                    onClick={() => actionMutation.mutate({ id: exam.id, action: 'publish' })}
                    className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-700"
                  >
                    Publish Results
                  </button>
                )}
                {(exam.status === 'DRAFT' || exam.status === 'SCHEDULED') && (
                  <button
                    type="button"
                    onClick={() => actionMutation.mutate({ id: exam.id, action: 'cancel' })}
                    className="rounded-lg border border-rose-300 dark:border-rose-800 px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950"
                  >
                    Cancel
                  </button>
                )}
                <Link
                  to={`/faculty/exams/${exam.id}/monitor`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Monitor
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
