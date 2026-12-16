import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../features/auth/AuthContext';
import { reportsApi, sessionsApi } from '../../services/endpoints';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorState } from '../../components/ui/ErrorState';
import { EmptyState } from '../../components/ui/EmptyState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatLocalDateTime } from '../../utils/format';

export const PublishedResultsPage: React.FC = () => {
  const { user } = useAuth();
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

  const reportQuery = useQuery({
    queryKey: ['report', 'student', user?.id],
    queryFn: () => reportsApi.student(user!.id),
    enabled: Boolean(user?.id),
  });

  const detailQuery = useQuery({
    queryKey: ['session', 'detail', selectedSessionId],
    queryFn: () => sessionsApi.get(selectedSessionId!),
    enabled: Boolean(selectedSessionId),
  });

  if (reportQuery.isLoading) return <LoadingSkeleton rows={5} />;
  if (reportQuery.error) return <ErrorState message="Failed to load published results" onRetry={reportQuery.refetch} />;

  const scorecard = reportQuery.data?.scorecard ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Published Results</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Official viva scores and question-level evaluation explanations.
        </p>
      </div>

      {scorecard.length === 0 ? (
        <EmptyState
          title="No published results yet"
          description="Your scores will appear here once faculty evaluates and publishes an examination."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-3 lg:col-span-1">
            {scorecard.map((item: any) => (
              <button
                key={item.sessionId}
                type="button"
                onClick={() => setSelectedSessionId(item.sessionId)}
                className={`w-full text-left rounded-xl border p-4 transition-colors ${
                  selectedSessionId === item.sessionId
                    ? 'border-brand-600 bg-brand-50/50 dark:bg-brand-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-brand-400'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-brand-600">{item.subject.code}</span>
                  <span
                    className={`text-xs font-bold ${
                      item.passed ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {item.passed ? 'PASS' : 'FAIL'}
                  </span>
                </div>
                <p className="mt-1 font-semibold text-sm">{item.examinationTitle}</p>
                <p className="mt-1 text-xs text-slate-500">
                  Score: {item.totalScore} / {item.maximumMarks} ({item.percentage}%)
                </p>
              </button>
            ))}
          </div>

          <div className="lg:col-span-2">
            {!selectedSessionId ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-500">
                Select a published examination on the left to inspect question-by-question feedback.
              </div>
            ) : detailQuery.isLoading ? (
              <LoadingSkeleton rows={4} />
            ) : detailQuery.data ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <h2 className="text-lg font-bold">{detailQuery.data.examination.title}</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Submitted {formatLocalDateTime(detailQuery.data.submittedAt)} &bull; Total:{' '}
                    <strong>
                      {detailQuery.data.totalScore} / {detailQuery.data.examination.maximumMarks}
                    </strong>
                  </p>
                </div>

                {detailQuery.data.sessionQuestions.map((sq) => {
                  const er = sq.answer?.evaluationResult;
                  return (
                    <div
                      key={sq.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500">
                          Q{sq.questionOrder} &bull; {sq.questionSnapshot.topic}
                        </span>
                        {er && (
                          <div className="flex items-center gap-2">
                            <StatusBadge value={er.evaluationStatus} />
                            <span className="text-sm font-bold">
                              {er.awardedMarks} / {er.maximumMarks}
                            </span>
                          </div>
                        )}
                      </div>
                      <p className="text-sm font-medium">{sq.questionSnapshot.questionText}</p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        <strong>Your answer:</strong> {sq.answer?.answerText || sq.answer?.selectedOptionId || '—'}
                      </p>
                      {er && (
                        <p className="text-xs text-slate-500 bg-slate-50 dark:bg-slate-950 rounded p-2">
                          {er.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
