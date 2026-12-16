import React from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { Clock, FileText, Play } from 'lucide-react';
import { examsApi } from '../../services/endpoints';
import { getApiErrorMessage } from '../../services/apiClient';
import { useToast } from '../../components/ui/Toast';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorState } from '../../components/ui/ErrorState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatLocalDateTime } from '../../utils/format';

export const ExamInstructionsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const { data: exam, isLoading, error, refetch } = useQuery({
    queryKey: ['exam', id],
    queryFn: () => examsApi.get(id!),
    enabled: Boolean(id),
  });

  const startMutation = useMutation({
    mutationFn: () => examsApi.start(id!),
    onSuccess: (session) => {
      navigate(`/student/sessions/${session.id}`);
    },
    onError: (err) => showToast('Cannot start examination', 'error', getApiErrorMessage(err)),
  });

  if (isLoading) return <LoadingSkeleton rows={5} />;
  if (error || !exam) return <ErrorState message="Failed to load examination instructions" onRetry={refetch} />;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-brand-600 dark:text-brand-400">
            {exam.subject?.code} &ndash; {exam.subject?.name}
          </span>
          <StatusBadge value={exam.status} />
        </div>

        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{exam.title}</h1>
        {exam.description && (
          <p className="text-sm text-slate-600 dark:text-slate-400">{exam.description}</p>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-3">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Clock className="h-3.5 w-3.5" />
              Duration
            </div>
            <p className="mt-1 font-semibold">{exam.duration} min</p>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-3">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <FileText className="h-3.5 w-3.5" />
              Questions
            </div>
            <p className="mt-1 font-semibold">{exam.questionCount}</p>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-3">
            <div className="text-xs text-slate-500">Maximum Marks</div>
            <p className="mt-1 font-semibold">{exam.maximumMarks}</p>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-3">
            <div className="text-xs text-slate-500">Passing Marks</div>
            <p className="mt-1 font-semibold">{exam.passingMarks}</p>
          </div>
        </div>

        <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2 text-sm">
          <h2 className="font-semibold">Examination Rules &amp; Instructions</h2>
          <p className="text-slate-600 dark:text-slate-400 whitespace-pre-wrap">
            {exam.instructions ||
              'Answer every question carefully. Your answers are auto-saved to the server. The server-enforced timer determines final submission eligibility.'}
          </p>
          <ul className="list-disc pl-5 text-xs text-slate-500 space-y-1 pt-2">
            <li>Window: {formatLocalDateTime(exam.startTime)} to {formatLocalDateTime(exam.endTime)}</li>
            <li>Maximum Attempts Allowed: {exam.maximumAttempts}</li>
            <li>
              Backtracking:{' '}
              {exam.configuration?.allowBacktracking !== false ? 'Allowed' : 'Sequential only'}
            </li>
            <li>Once submitted, answers cannot be modified.</li>
          </ul>
        </div>

        <div className="flex justify-end gap-3 pt-4">
          <button
            type="button"
            onClick={() => navigate('/student/exams')}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium"
          >
            Back
          </button>
          <button
            type="button"
            disabled={startMutation.isPending || (exam.status !== 'ACTIVE' && exam.status !== 'SCHEDULED')}
            onClick={() => startMutation.mutate()}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            {startMutation.isPending ? 'Starting Session...' : 'Start / Resume Viva'}
          </button>
        </div>
      </div>
    </div>
  );
};
