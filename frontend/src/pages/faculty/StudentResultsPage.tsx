import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { examsApi, reportsApi } from '../../services/endpoints';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorState } from '../../components/ui/ErrorState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatLocalDateTime } from '../../utils/format';

export const StudentResultsPage: React.FC = () => {
  const [selectedExamId, setSelectedExamId] = useState('');

  const examsQuery = useQuery({
    queryKey: ['exams', 'results-list'],
    queryFn: () => examsApi.list({ page: 1, limit: 100 }),
  });

  const activeExamId = selectedExamId || examsQuery.data?.items[0]?.id || '';

  const reportQuery = useQuery({
    queryKey: ['report', 'exam', activeExamId],
    queryFn: () => reportsApi.exam(activeExamId),
    enabled: Boolean(activeExamId),
  });

  if (examsQuery.isLoading) return <LoadingSkeleton rows={5} />;
  if (examsQuery.error) return <ErrorState message="Failed to load examinations" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Student Results</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Inspect individual student submissions and scores per examination.
          </p>
        </div>

        <select
          value={activeExamId}
          onChange={(e) => setSelectedExamId(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        >
          {examsQuery.data?.items.map((ex) => (
            <option key={ex.id} value={ex.id}>
              {ex.subject?.code} – {ex.title} ({ex.status})
            </option>
          ))}
        </select>
      </div>

      {reportQuery.isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : reportQuery.data ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Attempt</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Score</th>
                <th className="px-4 py-3">Outcome</th>
                <th className="px-4 py-3">Submitted</th>
                <th className="px-4 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {reportQuery.data.studentResults.map((r: any) => (
                <tr key={r.sessionId}>
                  <td className="px-4 py-3">
                    <div className="font-medium">{r.student.name}</div>
                    <div className="text-xs text-slate-500">{r.student.email}</div>
                  </td>
                  <td className="px-4 py-3">#{r.attemptNumber}</td>
                  <td className="px-4 py-3">
                    <StatusBadge value={r.status} />
                  </td>
                  <td className="px-4 py-3 font-semibold">
                    {r.totalScore !== null ? `${r.totalScore} / ${r.maximumMarks}` : 'Pending'}
                  </td>
                  <td className="px-4 py-3">
                    {r.passed === null ? (
                      <span className="text-xs text-slate-500">Pending</span>
                    ) : r.passed ? (
                      <span className="text-xs font-semibold text-emerald-600">PASS</span>
                    ) : (
                      <span className="text-xs font-semibold text-rose-600">FAIL</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {formatLocalDateTime(r.submittedAt)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      to={`/faculty/evaluations/${r.sessionId}`}
                      className="text-xs font-medium text-brand-600 hover:underline"
                    >
                      View Answers
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
};
