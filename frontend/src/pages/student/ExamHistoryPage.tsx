import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { sessionsApi } from '../../services/endpoints';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorState } from '../../components/ui/ErrorState';
import { EmptyState } from '../../components/ui/EmptyState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatLocalDateTime } from '../../utils/format';

export const ExamHistoryPage: React.FC = () => {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['sessions', 'history'],
    queryFn: sessionsApi.history,
  });

  if (isLoading) return <LoadingSkeleton rows={5} />;
  if (error) return <ErrorState message="Failed to load examination history" onRetry={refetch} />;

  const sessions = data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Examination History</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          All viva attempts across your enrolled subjects.
        </p>
      </div>

      {sessions.length === 0 ? (
        <EmptyState title="No attempts yet" description="Your completed and active viva attempts will appear here." />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Examination</th>
                <th className="px-4 py-3">Attempt</th>
                <th className="px-4 py-3">Session Status</th>
                <th className="px-4 py-3">Started</th>
                <th className="px-4 py-3">Score</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3">
                    <div className="font-medium">{s.examination.title}</div>
                    <div className="text-xs text-slate-500">{s.examination.subject?.code}</div>
                  </td>
                  <td className="px-4 py-3">#{s.attemptNumber}</td>
                  <td className="px-4 py-3">
                    <StatusBadge value={s.status} />
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {formatLocalDateTime(s.startTime)}
                  </td>
                  <td className="px-4 py-3 font-semibold">
                    {s.totalScore !== null && s.totalScore !== undefined
                      ? `${s.totalScore} / ${s.examination.maximumMarks}`
                      : 'Pending Publication'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {s.status === 'CREATED' || s.status === 'IN_PROGRESS' ? (
                      <Link
                        to={`/student/sessions/${s.id}`}
                        className="text-xs font-semibold text-brand-600 hover:underline"
                      >
                        Resume
                      </Link>
                    ) : s.examination.status === 'PUBLISHED' ? (
                      <Link
                        to={`/student/results?session=${s.id}`}
                        className="text-xs font-semibold text-teal-600 hover:underline"
                      >
                        View Result
                      </Link>
                    ) : (
                      <span className="text-xs text-slate-400">Under Review</span>
                    )}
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
