import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Printer } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { examsApi, reportsApi } from '../../services/endpoints';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorState } from '../../components/ui/ErrorState';

const PIE_COLORS = ['#4f46e5', '#10b981', '#f59e0b', '#ef4444'];

export const ReportsAnalyticsPage: React.FC = () => {
  const [selectedExamId, setSelectedExamId] = useState('');

  const examsQuery = useQuery({
    queryKey: ['exams', 'reports'],
    queryFn: () => examsApi.list({ page: 1, limit: 100 }),
  });

  const activeExamId = selectedExamId || examsQuery.data?.items[0]?.id || '';

  const reportQuery = useQuery({
    queryKey: ['report', 'analytics', activeExamId],
    queryFn: () => reportsApi.exam(activeExamId),
    enabled: Boolean(activeExamId),
  });

  const handleDownloadExport = async (format: 'csv' | 'html') => {
    if (!activeExamId) return;
    const res = await apiClient.get(`/reports/exam/${activeExamId}/export?format=${format}`, {
      responseType: 'blob',
    });
    const url = URL.createObjectURL(res.data as Blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vivax-exam-${activeExamId}-report.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (examsQuery.isLoading) return <LoadingSkeleton rows={5} />;
  if (examsQuery.error) return <ErrorState message="Failed to load examinations" />;

  const report = reportQuery.data;

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Reports &amp; Analytics</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Deterministic score distributions, topic accuracy, and exportable academic reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          >
            {examsQuery.data?.items.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.subject?.code} – {ex.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void handleDownloadExport('csv')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            <Printer className="h-4 w-4" />
            Print / PDF
          </button>
        </div>
      </div>

      {reportQuery.isLoading ? (
        <LoadingSkeleton rows={6} />
      ) : report ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500">Evaluated</p>
              <p className="text-2xl font-bold mt-1">{report.completionStats.evaluatedSessions}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500">Pending Review</p>
              <p className="text-2xl font-bold mt-1">
                {report.completionStats.pendingEvaluationCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500">Average Score</p>
              <p className="text-2xl font-bold mt-1">{report.summaryStats.averageScore}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500">Pass Percentage</p>
              <p className="text-2xl font-bold mt-1">{report.summaryStats.passPercentage}%</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500">High / Low</p>
              <p className="text-2xl font-bold mt-1">
                {report.summaryStats.highestScore} / {report.summaryStats.lowestScore}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h2 className="text-base font-semibold mb-4">Score Distribution</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.scoreDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" />
                    <XAxis dataKey="range" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h2 className="text-base font-semibold mb-4">Difficulty Performance (%)</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={report.difficultyPerformance}
                      dataKey="accuracyPercent"
                      nameKey="difficulty"
                      cx="50%"
                      cy="50%"
                      outerRadius={85}
                      label={(entry) => `${entry.difficulty}: ${entry.accuracyPercent}%`}
                    >
                      {report.difficultyPerformance.map((_: unknown, idx: number) => (
                        <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-base font-semibold mb-4">Topic-wise Accuracy (%)</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.topicPerformance}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" />
                  <XAxis dataKey="topic" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} />
                  <Tooltip />
                  <Bar dataKey="accuracyPercent" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
};
