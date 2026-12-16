import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { apiClient, getApiErrorMessage } from '../../services/apiClient';
import { evaluationsApi, examsApi } from '../../services/endpoints';
import { useToast } from '../../components/ui/Toast';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorState } from '../../components/ui/ErrorState';
import { EmptyState } from '../../components/ui/EmptyState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatLocalDateTime } from '../../utils/format';

const AuthenticatedAudioPlayer: React.FC<{ sessionId: string; questionId: string }> = ({
  sessionId,
  questionId,
}) => {
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let activeUrl: string | null = null;
    apiClient
      .get(`/sessions/${sessionId}/recordings/${questionId}`, { responseType: 'blob' })
      .then((res) => {
        activeUrl = URL.createObjectURL(res.data as Blob);
        setAudioUrl(activeUrl);
      })
      .catch(() => setErr('Unable to load audio recording'));

    return () => {
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [sessionId, questionId]);

  if (err) return <p className="text-xs text-rose-600">{err}</p>;
  if (!audioUrl) return <p className="text-xs text-slate-500">Loading audio recording...</p>;
  return <audio controls src={audioUrl} className="w-full max-w-md mt-2" />;
};

export const EvaluationDashboardPage: React.FC = () => {
  const { sessionId } = useParams<{ sessionId?: string }>();
  const qc = useQueryClient();
  const { showToast } = useToast();

  const [scoreDrafts, setScoreDrafts] = useState<Record<string, number>>({});
  const [reasonDrafts, setReasonDrafts] = useState<Record<string, string>>({});

  const pendingQuery = useQuery({
    queryKey: ['evaluations', 'pending'],
    queryFn: evaluationsApi.listPending,
    enabled: !sessionId,
  });

  const sessionQuery = useQuery({
    queryKey: ['evaluations', 'session', sessionId],
    queryFn: () => evaluationsApi.getSession(sessionId!),
    enabled: Boolean(sessionId),
  });

  const overrideMutation = useMutation({
    mutationFn: ({
      evalResultId,
      marks,
      reason,
    }: {
      evalResultId: string;
      marks: number;
      reason: string;
    }) => evaluationsApi.overrideScore(evalResultId, marks, reason),
    onSuccess: () => {
      showToast('Score updated and revision logged', 'success');
      void qc.invalidateQueries({ queryKey: ['evaluations'] });
    },
    onError: (err) => showToast('Update failed', 'error', getApiErrorMessage(err)),
  });

  const publishMutation = useMutation({
    mutationFn: (examId: string) => examsApi.publish(examId),
    onSuccess: () => {
      showToast('Examination results published', 'success');
      void qc.invalidateQueries({ queryKey: ['evaluations'] });
      void qc.invalidateQueries({ queryKey: ['exams'] });
    },
    onError: (err) => showToast('Publish blocked', 'error', getApiErrorMessage(err)),
  });

  if (!sessionId) {
    if (pendingQuery.isLoading) return <LoadingSkeleton rows={5} />;
    if (pendingQuery.error) {
      return <ErrorState message="Failed to load pending evaluations" onRetry={pendingQuery.refetch} />;
    }

    const pending = pendingQuery.data ?? [];
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Evaluation Dashboard</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Review descriptive and oral responses, inspect automated explanations, and override scores.
          </p>
        </div>

        {pending.length === 0 ? (
          <EmptyState
            title="No pending manual evaluations"
            description="All submitted viva sessions requiring manual rubric review have been evaluated."
          />
        ) : (
          <div className="space-y-3">
            {pending.map((s) => (
              <div
                key={s.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-sm">{s.student?.name}</h3>
                    <StatusBadge value={s.status} />
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {s.examination.subject?.code} &middot; {s.examination.title} &middot; Submitted{' '}
                    {formatLocalDateTime(s.submittedAt)}
                  </p>
                </div>
                <Link
                  to={`/faculty/evaluations/${s.id}`}
                  className="rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-brand-700"
                >
                  Review Submission
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (sessionQuery.isLoading) return <LoadingSkeleton rows={6} />;
  if (sessionQuery.error || !sessionQuery.data) {
    return <ErrorState message="Failed to load session evaluation" onRetry={sessionQuery.refetch} />;
  }

  const session = sessionQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link to="/faculty/evaluations" className="text-xs font-medium text-brand-600 hover:underline">
            &larr; Back to Evaluations
          </Link>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            Submission Review: {session.student?.name}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {session.examination.title} &middot; Attempt #{session.attemptNumber} &middot; Total Score:{' '}
            <strong>
              {session.totalScore ?? 0} / {session.examination.maximumMarks}
            </strong>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge value={session.status} />
          {session.examination.status !== 'PUBLISHED' && (
            <button
              type="button"
              onClick={() => publishMutation.mutate(session.examinationId)}
              disabled={publishMutation.isPending}
              className="rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-700"
            >
              Publish Exam Results
            </button>
          )}
        </div>
      </div>

      <div className="space-y-4">
        {session.sessionQuestions.map((sq) => {
          const er = sq.answer?.evaluationResult;
          const draftScore = er ? scoreDrafts[er.id] ?? er.awardedMarks : 0;
          const draftReason = er ? reasonDrafts[er.id] ?? '' : '';
          const rubric = sq.evaluationRuleSnapshot?.configuration?.rubric as
            | { guidelines?: string; sampleAnswer?: string }
            | undefined;

          return (
            <div
              key={sq.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500">Q{sq.questionOrder}</span>
                  <StatusBadge value={sq.questionSnapshot.difficulty} />
                  <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs">
                    {sq.questionSnapshot.questionType.replace(/_/g, ' ')}
                  </span>
                </div>
                {er && <StatusBadge value={er.evaluationStatus} />}
              </div>

              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {sq.questionSnapshot.questionText}
              </p>

              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-3 text-sm">
                <p className="text-xs font-semibold uppercase text-slate-500 mb-1">Student Response</p>
                <p className="whitespace-pre-wrap">
                  {sq.answer?.answerText ||
                    (sq.answer?.selectedOptionId
                      ? `Selected option: ${
                          sq.questionSnapshot.options?.find((o) => o.id === sq.answer?.selectedOptionId)
                            ?.label ?? sq.answer.selectedOptionId
                        }`
                      : 'No text response submitted')}
                </p>
                {sq.answer?.recordingReference && (
                  <AuthenticatedAudioPlayer sessionId={session.id} questionId={sq.id} />
                )}
              </div>

              {rubric?.guidelines && (
                <div className="rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50/60 dark:bg-indigo-950/30 p-3 text-xs">
                  <span className="font-semibold">Configured Rubric:</span> {rubric.guidelines}
                </div>
              )}

              {er && (
                <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    <span className="font-semibold">Automated Evaluation Explanation:</span>{' '}
                    {er.explanation}
                  </div>

                  <div className="flex flex-wrap items-end gap-3">
                    <div>
                      <label className="block text-xs font-medium mb-1">
                        Awarded Marks (Max {er.maximumMarks})
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={er.maximumMarks}
                        step={0.5}
                        value={draftScore}
                        onChange={(e) =>
                          setScoreDrafts({ ...scoreDrafts, [er.id]: Number(e.target.value) })
                        }
                        className="w-28 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div className="flex-1 min-w-[220px]">
                      <label className="block text-xs font-medium mb-1">
                        Mandatory Explanation / Override Reason
                      </label>
                      <input
                        value={draftReason}
                        onChange={(e) =>
                          setReasonDrafts({ ...reasonDrafts, [er.id]: e.target.value })
                        }
                        placeholder="Provide rubric justification for score..."
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={overrideMutation.isPending || draftReason.trim().length < 3}
                      onClick={() =>
                        overrideMutation.mutate({
                          evalResultId: er.id,
                          marks: draftScore,
                          reason: draftReason,
                        })
                      }
                      className="rounded-lg bg-brand-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
                    >
                      Save Score
                    </button>
                  </div>

                  {er.revisions && er.revisions.length > 0 && (
                    <div className="mt-2 space-y-1">
                      <p className="text-xs font-semibold text-slate-500">Revision History</p>
                      {er.revisions.map((rev) => (
                        <p key={rev.id} className="text-xs text-slate-500">
                          {formatLocalDateTime(rev.createdAt)}: {rev.previousScore} &rarr;{' '}
                          {rev.updatedScore} by {rev.modifier?.name ?? 'Faculty'} &mdash; &ldquo;
                          {rev.reason}&rdquo;
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
