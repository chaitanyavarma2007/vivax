import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { reportsApi, sessionsApi } from '../../services/endpoints';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorState } from '../../components/ui/ErrorState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatLocalDateTime } from '../../utils/format';

export const AdminDashboardPage: React.FC = () => {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['dashboard', 'admin'],
    queryFn: reportsApi.dashboard,
  });

  const activeSessionsQuery = useQuery({
    queryKey: ['sessions', 'active'],
    queryFn: sessionsApi.active,
  });

  if (isLoading) return <LoadingSkeleton rows={6} />;
  if (error) return <ErrorState message="Failed to load administrator dashboard" onRetry={refetch} />;

  const metrics = data.metrics;
  const statCards = [
    { label: 'Total Users', value: metrics.totalUsers },
    { label: 'Active Students', value: metrics.activeStudents },
    { label: 'Active Faculty', value: metrics.activeFaculty },
    { label: 'Subjects', value: metrics.totalSubjects },
    { label: 'Active Questions', value: metrics.totalQuestions },
    { label: 'Live Sessions', value: metrics.activeSessionsCount },
    { label: 'Pending Reviews', value: metrics.pendingReviewsCount },
    { label: 'Departments', value: metrics.totalDepartments },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Administrator Dashboard</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Institution-wide examination metrics, live session monitoring, and recent audit activity.
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {statCards.map((c) => (
          <div
            key={c.label}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{c.label}</p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{c.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
            Examinations by Lifecycle Status
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.examsByStatus}>
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" />
                <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#4f46e5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
            Active Examination Sessions ({activeSessionsQuery.data?.length ?? 0})
          </h2>
          {activeSessionsQuery.data && activeSessionsQuery.data.length > 0 ? (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {activeSessionsQuery.data.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{s.student?.name}</p>
                    <p className="text-xs text-slate-500">{s.examination.title}</p>
                  </div>
                  <div className="text-right">
                    <StatusBadge value={s.status} />
                    <p className="text-xs text-slate-500 mt-1">
                      Expires {formatLocalDateTime(s.expiresAt)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">No students are currently in an active exam session.</p>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-3">
          Recent Audit Activity
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2 pr-4">Action</th>
                <th className="py-2 pr-4">Actor</th>
                <th className="py-2 pr-4">Entity</th>
                <th className="py-2">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.recentAuditLogs.map((log: any) => (
                <tr key={log.id}>
                  <td className="py-2 pr-4 font-mono text-xs">{log.action}</td>
                  <td className="py-2 pr-4">{log.user?.name ?? 'System'}</td>
                  <td className="py-2 pr-4">{log.entityType}</td>
                  <td className="py-2 text-slate-500">{formatLocalDateTime(log.timestamp)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
