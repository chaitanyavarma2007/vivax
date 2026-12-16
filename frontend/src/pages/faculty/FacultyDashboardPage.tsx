import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ClipboardCheck, GraduationCap, ListChecks, Plus } from 'lucide-react';
import { reportsApi, sessionsApi } from '../../services/endpoints';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorState } from '../../components/ui/ErrorState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatLocalDateTime } from '../../utils/format';

export const FacultyDashboardPage: React.FC = () => {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['dashboard', 'faculty'],
    queryFn: reportsApi.dashboard,
  });

  const activeSessionsQuery = useQuery({
    queryKey: ['sessions', 'active'],
    queryFn: sessionsApi.active,
  });

  if (isLoading) return <LoadingSkeleton rows={5} />;
  if (error) return <ErrorState message="Failed to load faculty dashboard" onRetry={refetch} />;

  const metrics = data.metrics;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Faculty Dashboard</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Manage assigned subjects, question banks, live sessions, and manual reviews.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/faculty/questions/new"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            Add Question
          </Link>
          <Link
            to="/faculty/exams/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" />
            Create Exam
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Active Questions</span>
            <ListChecks className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold">{metrics.totalQuestions}</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Examinations</span>
            <GraduationCap className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold">{metrics.totalExams}</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Live Sessions</span>
            <GraduationCap className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold">{metrics.activeSessionsCount}</p>
        </div>
        <Link
          to="/faculty/evaluations"
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-brand-500 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Pending Reviews</span>
            <ClipboardCheck className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold">{metrics.pendingReviewsCount}</p>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-base font-semibold mb-3">Upcoming &amp; Active Examinations</h2>
          {data.upcomingExams.length === 0 ? (
            <p className="text-sm text-slate-500">No scheduled or active examinations.</p>
          ) : (
            <div className="space-y-3">
              {data.upcomingExams.map((exam: any) => (
                <div
                  key={exam.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 p-3"
                >
                  <div>
                    <p className="font-medium text-sm">{exam.title}</p>
                    <p className="text-xs text-slate-500">
                      {exam.subject.code} &middot; {formatLocalDateTime(exam.startTime)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge value={exam.status} />
                    <Link
                      to={`/faculty/exams/${exam.id}/monitor`}
                      className="text-xs font-medium text-brand-600 hover:underline"
                    >
                      Monitor
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-base font-semibold mb-3">
            Assigned Subjects &amp; Active Students ({activeSessionsQuery.data?.length ?? 0} live)
          </h2>
          <div className="flex flex-wrap gap-2 mb-4">
            {data.assignedSubjects.map((s: any) => (
              <span
                key={s.id}
                className="rounded-lg bg-brand-50 dark:bg-brand-950/60 px-3 py-1.5 text-xs font-medium text-brand-700 dark:text-brand-300"
              >
                {s.code} – {s.name}
              </span>
            ))}
          </div>
          {activeSessionsQuery.data && activeSessionsQuery.data.length > 0 ? (
            <div className="space-y-2">
              {activeSessionsQuery.data.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 text-xs"
                >
                  <span>
                    <strong>{s.student?.name}</strong> &middot; {s.examination.title}
                  </span>
                  <StatusBadge value={s.status} />
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">No students are currently taking a viva session.</p>
          )}
        </div>
      </div>
    </div>
  );
};
