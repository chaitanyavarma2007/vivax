import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Archive, Edit, Plus, Upload } from 'lucide-react';
import { academicApi, questionsApi } from '../../services/endpoints';
import { getApiErrorMessage } from '../../services/apiClient';
import { useToast } from '../../components/ui/Toast';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorState } from '../../components/ui/ErrorState';
import { EmptyState } from '../../components/ui/EmptyState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Question } from '../../types/api';

export const QuestionBankPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [page, setPage] = useState(1);
  const [subjectId, setSubjectId] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [questionType, setQuestionType] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [targetToDelete, setTargetToDelete] = useState<Question | null>(null);

  const subjectsQuery = useQuery({
    queryKey: ['subjects'],
    queryFn: () => academicApi.listSubjects({ page: 1, limit: 100 }),
  });

  const questionsQuery = useQuery({
    queryKey: ['questions', page, subjectId, difficulty, questionType, search, sortBy],
    queryFn: () =>
      questionsApi.list({
        page,
        limit: 12,
        ...(subjectId ? { subjectId } : {}),
        ...(difficulty ? { difficulty } : {}),
        ...(questionType ? { questionType } : {}),
        ...(search ? { search } : {}),
        sortBy,
        sortOrder: 'desc',
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => questionsApi.deleteOrArchive(id),
    onSuccess: (res) => {
      showToast(
        res.action === 'archived'
          ? 'Question archived (historical exam references preserved)'
          : 'Question deleted',
        'success'
      );
      setTargetToDelete(null);
      void qc.invalidateQueries({ queryKey: ['questions'] });
    },
    onError: (err) => showToast('Action failed', 'error', getApiErrorMessage(err)),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Question Bank</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Create, filter, import, and manage deterministic viva questions.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/faculty/questions/import"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Upload className="h-4 w-4" />
            Import JSON/CSV
          </Link>
          <Link
            to="/faculty/questions/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" />
            New Question
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <input
          placeholder="Search question text or topic..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        />
        <select
          value={subjectId}
          onChange={(e) => {
            setSubjectId(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        >
          <option value="">All Assigned Subjects</option>
          {subjectsQuery.data?.items.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} – {s.name}
            </option>
          ))}
        </select>
        <select
          value={questionType}
          onChange={(e) => {
            setQuestionType(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        >
          <option value="">All Question Types</option>
          <option value="MULTIPLE_CHOICE">Multiple Choice</option>
          <option value="TRUE_FALSE">True / False</option>
          <option value="EXACT_ANSWER">Exact Answer</option>
          <option value="NUMERICAL">Numerical</option>
          <option value="KEYWORD_SHORT_ANSWER">Keyword Short Answer</option>
          <option value="DESCRIPTIVE">Descriptive (Manual)</option>
          <option value="ORAL_RESPONSE">Oral Response (Manual)</option>
        </select>
        <select
          value={difficulty}
          onChange={(e) => {
            setDifficulty(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        >
          <option value="">All Difficulties</option>
          <option value="EASY">Easy</option>
          <option value="MEDIUM">Medium</option>
          <option value="HARD">Hard</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        >
          <option value="createdAt">Sort: Newest</option>
          <option value="updatedAt">Sort: Recently Updated</option>
          <option value="difficulty">Sort: Difficulty</option>
          <option value="topic">Sort: Topic</option>
        </select>
      </div>

      {questionsQuery.isLoading ? (
        <LoadingSkeleton rows={6} />
      ) : questionsQuery.error ? (
        <ErrorState message="Failed to load question bank" onRetry={questionsQuery.refetch} />
      ) : questionsQuery.data && questionsQuery.data.items.length === 0 ? (
        <EmptyState
          title="No questions found"
          description="Try clearing your filters or create a new question for your assigned subjects."
        />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {questionsQuery.data?.items.map((q) => (
              <div key={q.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-brand-600 dark:text-brand-400">
                      {q.subject?.code}
                    </span>
                    <span className="text-xs text-slate-500">&bull; {q.topic}</span>
                    <StatusBadge value={q.difficulty} />
                    <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium">
                      {q.questionType.replace(/_/g, ' ')}
                    </span>
                    <span className="text-xs text-slate-500">{q.maximumMarks} marks</span>
                    {!q.isActive && (
                      <span className="rounded bg-rose-100 text-rose-800 px-2 py-0.5 text-[11px] font-medium">
                        Archived
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {q.questionText}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    to={`/faculty/questions/${q.id}/edit`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Edit className="h-3.5 w-3.5" />
                    Edit
                  </Link>
                  <button
                    type="button"
                    onClick={() => setTargetToDelete(q)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-300 dark:border-rose-800 px-2.5 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    Archive
                  </button>
                </div>
              </div>
            ))}
          </div>

          {questionsQuery.data?.meta && (
            <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 px-4 py-3 text-xs text-slate-500">
              <span>
                Page {questionsQuery.data.meta.page} of {questionsQuery.data.meta.totalPages} (
                {questionsQuery.data.meta.total} questions)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded border px-2.5 py-1 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= questionsQuery.data.meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded border px-2.5 py-1 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(targetToDelete)}
        title="Archive or Delete Question"
        description="If this question has already been used in examination sessions, it will be archived to preserve historical exam integrity; otherwise it will be permanently deleted."
        confirmLabel="Proceed"
        danger
        loading={deleteMutation.isPending}
        onConfirm={() => targetToDelete && deleteMutation.mutate(targetToDelete.id)}
        onCancel={() => setTargetToDelete(null)}
      />
    </div>
  );
};
