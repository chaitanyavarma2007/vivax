import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { examsApi, sessionsApi } from '../../services/endpoints';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorState } from '../../components/ui/ErrorState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatLocalDateTime } from '../../utils/format';

export const ExamMonitoringPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();

  const examQuery = useQuery({
    queryKey: ['exam', id],
    queryFn: () => examsApi.get(id!),
    enabled: Boolean(id),
  });

  const sessionsQuery = useQuery({
    queryKey: ['sessions', 'exam', id],
    queryFn: () => sessionsApi.byExam(id!),
    enabled: Boolean(id),
    refetchInterval: 10000,
  });

  if (examQuery.isLoading || sessionsQuery.isLoading) return <LoadingSkeleton rows={5} />;
  if (examQuery.error || sessionsQuery.error) {
    return <ErrorState message="Failed to load examination monitoring view" />;
  }

  const exam = examQuery.data!;
  const sessions = sessionsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Monitor: {exam.title}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {exam.subject?.code} &middot; Enrolled: {exam.enrollments?.length ?? 0} &middot;
            Sessions: {sessions.length}
          </p>
        </div>
        <StatusBadge value={exam.status} />
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Student</th>
              <th className="px-4 py-3">Attempt</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Started</th>
              <th className="px-4 py-3">Expires / Submitted</th>
              <th className="px-4 py-3">Score</th>
              <th className="px-4 py-3 text-right">Review</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {sessions.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3">
                  <div className="font-medium">{s.student?.name}</div>
                  <div className="text-xs text-slate-500">{s.student?.email}</div>
                </td>
                <td className="px-4 py-3">#{s.attemptNumber}</td>
                <td className="px-4 py-3">
                  <StatusBadge value={s.status} />
                </td>
                <td className="px-4 py-3 text-xs text-slate-500">
                  {formatLocalDateTime(s.startTime)}
                </td>
                <td className="px-4 py-3 text-xs text-slate-500">
                  {s.submittedAt
                    ? formatLocalDateTime(s.submittedAt)
                    : `Expires ${formatLocalDateTime(s.expiresAt)}`}
                </td>
                <td className="px-4 py-3 font-semibold">
                  {s.totalScore !== null && s.totalScore !== undefined
                    ? `${s.totalScore} / ${exam.maximumMarks}`
                    : '—'}
                </td>
                <td className="px-4 py-3 text-right">
                  <Link
                    to={`/faculty/evaluations/${s.id}`}
                    className="text-xs font-medium text-brand-600 hover:underline"
                  >
                    Inspect Session
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
