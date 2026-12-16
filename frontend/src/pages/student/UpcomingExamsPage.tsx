import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { examsApi } from '../../services/endpoints';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorState } from '../../components/ui/ErrorState';
import { EmptyState } from '../../components/ui/EmptyState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatLocalDateTime } from '../../utils/format';

export const UpcomingExamsPage: React.FC = () => {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['exams', 'student'],
    queryFn: () => examsApi.list({ page: 1, limit: 50 }),
  });

  if (isLoading) return <LoadingSkeleton rows={5} />;
  if (error) return <ErrorState message="Failed to load examinations" onRetry={refetch} />;

  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Examinations</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Scheduled and active viva examinations for which you are enrolled.
        </p>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="No examinations available"
          description="You are not enrolled in any scheduled or active viva examinations yet."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((exam) => (
            <div
              key={exam.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-brand-600 dark:text-brand-400">
                    {exam.subject?.code} &ndash; {exam.subject?.name}
                  </span>
                  <StatusBadge value={exam.status} />
                </div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  {exam.title}
                </h2>
                {exam.description && (
                  <p className="text-sm text-slate-600 dark:text-slate-400">{exam.description}</p>
                )}
                <div className="text-xs text-slate-500 space-y-0.5 pt-1">
                  <p>Start: {formatLocalDateTime(exam.startTime)}</p>
                  <p>End: {formatLocalDateTime(exam.endTime)}</p>
                  <p>
                    Duration: {exam.duration} min &bull; {exam.questionCount} questions &bull; Max{' '}
                    {exam.maximumMarks} marks
                  </p>
                </div>
              </div>

              <div className="flex justify-end">
                <Link
                  to={`/student/exams/${exam.id}/instructions`}
                  className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
                >
                  View Instructions &amp; Start
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
