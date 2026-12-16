import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Award, BookOpen, Clock, GraduationCap } from 'lucide-react';
import { reportsApi } from '../../services/endpoints';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorState } from '../../components/ui/ErrorState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatLocalDateTime } from '../../utils/format';

export const StudentDashboardPage: React.FC = () => {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['dashboard', 'student'],
    queryFn: reportsApi.dashboard,
  });

  if (isLoading) return <LoadingSkeleton rows={5} />;
  if (error) return <ErrorState message="Failed to load student dashboard" onRetry={refetch} />;

  const metrics = data.metrics;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Student Dashboard</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          View upcoming viva examinations, active attempts, and published results.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Enrolled Subjects</span>
            <BookOpen className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold">{metrics.enrolledSubjectsCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Upcoming Exams</span>
            <Clock className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2 text-2xl font-bold">{metrics.upcomingExamsCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Completed Attempts</span>
            <GraduationCap className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold">{metrics.completedSessionsCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Average Score</span>
            <Award className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold">
            {metrics.averageScorePercent !== null ? `${metrics.averageScorePercent}%` : '—'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Upcoming &amp; Active Examinations</h2>
            <Link to="/student/exams" className="text-xs font-medium text-brand-600 hover:underline">
              View all
            </Link>
          </div>
          {data.upcomingExams.length === 0 ? (
            <p className="text-sm text-slate-500">No upcoming viva examinations at this time.</p>
          ) : (
            data.upcomingExams.map((exam: any) => (
              <div
                key={exam.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 p-3"
              >
                <div>
                  <p className="font-medium text-sm">{exam.title}</p>
                  <p className="text-xs text-slate-500">
                    {exam.subject.code} &middot; {exam.duration} min &middot; Ends{' '}
                    {formatLocalDateTime(exam.endTime)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge value={exam.status} />
                  <Link
                    to={`/student/exams/${exam.id}/instructions`}
                    className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-700"
                  >
                    Open
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Recent Published Results</h2>
            <Link to="/student/results" className="text-xs font-medium text-brand-600 hover:underline">
              View all
            </Link>
          </div>
          {data.recentPublishedResults.length === 0 ? (
            <p className="text-sm text-slate-500">No published examination results yet.</p>
          ) : (
            data.recentPublishedResults.map((s: any) => (
              <div
                key={s.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 p-3"
              >
                <div>
                  <p className="font-medium text-sm">{s.examination.title}</p>
                  <p className="text-xs text-slate-500">{s.examination.subject.code}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold">
                    {s.totalScore} / {s.examination.maximumMarks}
                  </p>
                  <span
                    className={`text-xs font-semibold ${
                      s.totalScore >= s.examination.passingMarks
                        ? 'text-emerald-600'
                        : 'text-rose-600'
                    }`}
                  >
                    {s.totalScore >= s.examination.passingMarks ? 'PASS' : 'FAIL'}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
