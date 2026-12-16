import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { sessionsApi } from '../../services/endpoints';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatLocalDateTime } from '../../utils/format';

export const SubmissionConfirmationPage: React.FC = () => {
  const { sessionId } = useParams<{ sessionId: string }>();

  const { data: session, isLoading } = useQuery({
    queryKey: ['session', sessionId],
    queryFn: () => sessionsApi.get(sessionId!),
    enabled: Boolean(sessionId),
  });

  if (isLoading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="max-w-xl mx-auto mt-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-4">
      <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
        Viva Examination Submitted
      </h1>
      {session && (
        <div className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
          <p className="font-medium text-slate-900 dark:text-white">{session.examination.title}</p>
          <div className="flex justify-center">
            <StatusBadge value={session.status} />
          </div>
          <p>Submitted at: {formatLocalDateTime(session.submittedAt)}</p>
          <p className="text-xs">
            Results become visible in your Published Results portal once faculty evaluation and result publication are complete.
          </p>
        </div>
      )}
      <div className="pt-4 flex justify-center gap-3">
        <Link
          to="/student/history"
          className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium"
        >
          Examination History
        </Link>
        <Link
          to="/student"
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
        >
          Back to Dashboard
        </Link>
      </div>
    </div>
  );
};
