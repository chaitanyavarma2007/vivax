import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { academicApi, questionsApi } from '../../services/endpoints';
import { getApiErrorMessage } from '../../services/apiClient';
import { useToast } from '../../components/ui/Toast';

const SAMPLE_CSV = `topic,questionText,questionType,difficulty,maximumMarks,expectedAnswer,acceptedAlternatives
Trees,What is the height of a single-node binary tree?,NUMERICAL,EASY,2,0,
Hashing,Which probing technique uses step size h2(k) to resolve collisions?,EXACT_ANSWER,MEDIUM,2,Double Hashing,double hash`;

export const ImportQuestionsPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [subjectId, setSubjectId] = useState('');
  const [format, setFormat] = useState<'csv' | 'json'>('csv');
  const [rawContent, setRawContent] = useState(SAMPLE_CSV);
  const [report, setReport] = useState<Awaited<ReturnType<typeof questionsApi.importQuestions>> | null>(
    null
  );

  const subjectsQuery = useQuery({
    queryKey: ['subjects'],
    queryFn: () => academicApi.listSubjects({ page: 1, limit: 100 }),
  });

  const importMutation = useMutation({
    mutationFn: () => {
      if (format === 'csv') {
        return questionsApi.importQuestions({ subjectId, format: 'csv', csvContent: rawContent });
      }
      const parsed = JSON.parse(rawContent);
      return questionsApi.importQuestions({
        subjectId,
        format: 'json',
        questions: Array.isArray(parsed) ? parsed : parsed.questions,
      });
    },
    onSuccess: (res) => {
      setReport(res);
      showToast(`Imported ${res.importedCount} question(s)`, 'success');
      void qc.invalidateQueries({ queryKey: ['questions'] });
    },
    onError: (err) => showToast('Import failed', 'error', getApiErrorMessage(err)),
  });

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Import Questions</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Bulk-import validated questions from CSV or JSON with duplicate detection.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          importMutation.mutate();
        }}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Subject</label>
            <select
              required
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="">Select Subject</option>
              {subjectsQuery.data?.items.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} – {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Import Format</label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as 'csv' | 'json')}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="csv">CSV</option>
              <option value="json">JSON</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Payload ({format.toUpperCase()})</label>
          <textarea
            rows={10}
            required
            value={rawContent}
            onChange={(e) => setRawContent(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-xs font-mono"
          />
        </div>

        <button
          type="submit"
          disabled={importMutation.isPending}
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {importMutation.isPending ? 'Validating & Importing...' : 'Run Import'}
        </button>
      </form>

      {report && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-base font-semibold">Import Summary</h2>
          <div className="grid grid-cols-4 gap-3 text-center">
            <div className="rounded-lg bg-slate-100 dark:bg-slate-800 p-3">
              <div className="text-xs text-slate-500">Total Rows</div>
              <div className="text-lg font-bold">{report.totalRows}</div>
            </div>
            <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 p-3">
              <div className="text-xs text-emerald-700 dark:text-emerald-400">Imported</div>
              <div className="text-lg font-bold">{report.importedCount}</div>
            </div>
            <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 p-3">
              <div className="text-xs text-amber-700 dark:text-amber-400">Duplicates</div>
              <div className="text-lg font-bold">{report.duplicateCount}</div>
            </div>
            <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 p-3">
              <div className="text-xs text-rose-700 dark:text-rose-400">Invalid</div>
              <div className="text-lg font-bold">{report.invalidCount}</div>
            </div>
          </div>

          {report.duplicates.length > 0 && (
            <div className="text-xs text-amber-700 dark:text-amber-300 space-y-1">
              <p className="font-semibold">Duplicates skipped:</p>
              {report.duplicates.map((d) => (
                <p key={d.row}>
                  Row {d.row}: {d.questionText} ({d.reason})
                </p>
              ))}
            </div>
          )}

          {report.invalidRows.length > 0 && (
            <div className="text-xs text-rose-700 dark:text-rose-300 space-y-1">
              <p className="font-semibold">Invalid rows:</p>
              {report.invalidRows.map((r) => (
                <p key={r.row}>
                  Row {r.row}: {r.errors.join('; ')}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
