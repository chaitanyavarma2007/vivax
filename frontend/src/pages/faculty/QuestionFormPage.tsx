import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { academicApi, questionsApi } from '../../services/endpoints';
import { getApiErrorMessage } from '../../services/apiClient';
import { useToast } from '../../components/ui/Toast';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { DifficultyLevel, QuestionType } from '../../types/api';

export const QuestionFormPage: React.FC = () => {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { showToast } = useToast();

  const [subjectId, setSubjectId] = useState('');
  const [topic, setTopic] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [questionType, setQuestionType] = useState<QuestionType>('EXACT_ANSWER');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('MEDIUM');
  const [maximumMarks, setMaximumMarks] = useState(2);
  const [isActive, setIsActive] = useState(true);

  // Rule states
  const [expectedBoolean, setExpectedBoolean] = useState(true);
  const [expectedAnswer, setExpectedAnswer] = useState('');
  const [acceptedAlternativesText, setAcceptedAlternativesText] = useState('');
  const [expectedNumber, setExpectedNumber] = useState('0');
  const [toleranceType, setToleranceType] = useState<'ABSOLUTE' | 'RELATIVE'>('ABSOLUTE');
  const [tolerance, setTolerance] = useState('0');
  const [keywordGroupsText, setKeywordGroupsText] = useState('');
  const [prohibitedText, setProhibitedText] = useState('');
  const [rubricGuidelines, setRubricGuidelines] = useState('');
  const [options, setOptions] = useState([
    { label: 'A', optionText: '', isCorrect: true },
    { label: 'B', optionText: '', isCorrect: false },
    { label: 'C', optionText: '', isCorrect: false },
    { label: 'D', optionText: '', isCorrect: false },
  ]);

  const subjectsQuery = useQuery({
    queryKey: ['subjects'],
    queryFn: () => academicApi.listSubjects({ page: 1, limit: 100 }),
  });

  const existingQuery = useQuery({
    queryKey: ['question', id],
    queryFn: () => questionsApi.get(id!),
    enabled: isEdit,
  });

  useEffect(() => {
    if (!existingQuery.data) return;
    const q = existingQuery.data;
    setSubjectId(q.subjectId);
    setTopic(q.topic);
    setQuestionText(q.questionText);
    setQuestionType(q.questionType);
    setDifficulty(q.difficulty);
    setMaximumMarks(q.maximumMarks);
    setIsActive(q.isActive);

    const cfg = q.evaluationRule?.configuration ?? {};
    if (q.options && q.options.length > 0) {
      setOptions(
        q.options.map((o) => ({
          label: o.label,
          optionText: o.optionText,
          isCorrect: Boolean(o.isCorrect),
        }))
      );
    }
    if (typeof cfg.expectedBoolean === 'boolean') setExpectedBoolean(cfg.expectedBoolean);
    if (typeof cfg.expectedAnswer === 'string') setExpectedAnswer(cfg.expectedAnswer);
    if (Array.isArray(cfg.acceptedAlternatives)) {
      setAcceptedAlternativesText((cfg.acceptedAlternatives as string[]).join(', '));
    }
    if (typeof cfg.expectedNumber === 'number') setExpectedNumber(String(cfg.expectedNumber));
    if (cfg.toleranceType === 'RELATIVE' || cfg.toleranceType === 'ABSOLUTE') {
      setToleranceType(cfg.toleranceType);
    }
    if (typeof cfg.tolerance === 'number') setTolerance(String(cfg.tolerance));
    if (Array.isArray(cfg.requiredKeywordGroups)) {
      setKeywordGroupsText(
        (cfg.requiredKeywordGroups as Array<{ terms: string[] }>)
          .map((g) => g.terms.join(', '))
          .join('\n')
      );
    }
    if (Array.isArray(cfg.prohibitedExpressions)) {
      setProhibitedText((cfg.prohibitedExpressions as string[]).join(', '));
    }
    const rubric = cfg.rubric as { guidelines?: string } | undefined;
    if (rubric?.guidelines) setRubricGuidelines(rubric.guidelines);
  }, [existingQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () => {
      const configuration: Record<string, unknown> = {};
      if (questionType === 'TRUE_FALSE') {
        configuration.expectedBoolean = expectedBoolean;
      } else if (questionType === 'EXACT_ANSWER') {
        configuration.expectedAnswer = expectedAnswer;
        configuration.acceptedAlternatives = acceptedAlternativesText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      } else if (questionType === 'NUMERICAL') {
        configuration.expectedNumber = Number(expectedNumber);
        configuration.toleranceType = toleranceType;
        configuration.tolerance = Number(tolerance);
      } else if (questionType === 'KEYWORD_SHORT_ANSWER') {
        configuration.requiredKeywordGroups = keywordGroupsText
          .split('\n')
          .map((line, idx) => ({
            label: `Group ${idx + 1}`,
            terms: line
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean),
            weight: 1,
          }))
          .filter((g) => g.terms.length > 0);
        configuration.prohibitedExpressions = prohibitedText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        configuration.partialMarks = Math.round((maximumMarks / 2) * 100) / 100;
      } else if (questionType === 'DESCRIPTIVE' || questionType === 'ORAL_RESPONSE') {
        configuration.rubric = { guidelines: rubricGuidelines };
      }

      const payload: Record<string, unknown> = {
        ...(isEdit ? {} : { subjectId }),
        topic,
        questionText,
        questionType,
        difficulty,
        maximumMarks: Number(maximumMarks),
        isActive,
        ...(questionType === 'MULTIPLE_CHOICE'
          ? { options: options.filter((o) => o.optionText.trim()) }
          : {}),
        evaluationRule: { configuration },
      };

      return isEdit ? questionsApi.update(id!, payload) : questionsApi.create(payload);
    },
    onSuccess: () => {
      showToast(isEdit ? 'Question updated' : 'Question created', 'success');
      void qc.invalidateQueries({ queryKey: ['questions'] });
      navigate('/faculty/questions');
    },
    onError: (err) => showToast('Save failed', 'error', getApiErrorMessage(err)),
  });

  if (isEdit && existingQuery.isLoading) return <LoadingSkeleton rows={6} />;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          {isEdit ? 'Edit Question' : 'Create Question'}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Configure question metadata and deterministic evaluation rules.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveMutation.mutate();
        }}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {!isEdit && (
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
          )}
          <div>
            <label className="block text-sm font-medium mb-1">Topic</label>
            <input
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g., Binary Trees"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Question Type</label>
            <select
              value={questionType}
              onChange={(e) => setQuestionType(e.target.value as QuestionType)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="MULTIPLE_CHOICE">Multiple Choice</option>
              <option value="TRUE_FALSE">True / False</option>
              <option value="EXACT_ANSWER">Exact Answer</option>
              <option value="NUMERICAL">Numerical</option>
              <option value="KEYWORD_SHORT_ANSWER">Keyword Short Answer</option>
              <option value="DESCRIPTIVE">Descriptive (Manual Rubric)</option>
              <option value="ORAL_RESPONSE">Oral Response (Manual Rubric)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Difficulty</label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="EASY">Easy</option>
              <option value="MEDIUM">Medium</option>
              <option value="HARD">Hard</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Maximum Marks</label>
            <input
              type="number"
              min={0.5}
              step={0.5}
              value={maximumMarks}
              onChange={(e) => setMaximumMarks(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Question Text</label>
          <textarea
            required
            rows={3}
            value={questionText}
            onChange={(e) => setQuestionText(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
          />
        </div>

        {/* Strategy-specific rule configuration */}
        {questionType === 'MULTIPLE_CHOICE' && (
          <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-4">
            <label className="block text-sm font-semibold">Multiple Choice Options</label>
            {options.map((opt, idx) => (
              <div key={opt.label} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="correctOption"
                  checked={opt.isCorrect}
                  onChange={() =>
                    setOptions(options.map((o, i) => ({ ...o, isCorrect: i === idx })))
                  }
                />
                <span className="w-6 text-sm font-semibold">{opt.label}.</span>
                <input
                  required
                  value={opt.optionText}
                  onChange={(e) =>
                    setOptions(
                      options.map((o, i) =>
                        i === idx ? { ...o, optionText: e.target.value } : o
                      )
                    )
                  }
                  placeholder={`Option ${opt.label}`}
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm"
                />
              </div>
            ))}
          </div>
        )}

        {questionType === 'TRUE_FALSE' && (
          <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
            <label className="block text-sm font-semibold mb-2">Expected Boolean Value</label>
            <select
              value={String(expectedBoolean)}
              onChange={(e) => setExpectedBoolean(e.target.value === 'true')}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="true">True</option>
              <option value="false">False</option>
            </select>
          </div>
        )}

        {questionType === 'EXACT_ANSWER' && (
          <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-4">
            <div>
              <label className="block text-sm font-medium mb-1">Expected Answer</label>
              <input
                required
                value={expectedAnswer}
                onChange={(e) => setExpectedAnswer(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">
                Accepted Alternatives (comma-separated)
              </label>
              <input
                value={acceptedAlternativesText}
                onChange={(e) => setAcceptedAlternativesText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}

        {questionType === 'NUMERICAL' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-slate-200 dark:border-slate-800 pt-4">
            <div>
              <label className="block text-sm font-medium mb-1">Expected Number</label>
              <input
                required
                type="number"
                step="any"
                value={expectedNumber}
                onChange={(e) => setExpectedNumber(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Tolerance Type</label>
              <select
                value={toleranceType}
                onChange={(e) => setToleranceType(e.target.value as 'ABSOLUTE' | 'RELATIVE')}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              >
                <option value="ABSOLUTE">Absolute</option>
                <option value="RELATIVE">Relative (0.05 = 5%)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Tolerance</label>
              <input
                type="number"
                min={0}
                step="any"
                value={tolerance}
                onChange={(e) => setTolerance(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}

        {questionType === 'KEYWORD_SHORT_ANSWER' && (
          <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-4">
            <div>
              <label className="block text-sm font-medium mb-1">
                Required Keyword Groups (one group per line, comma-separated alternative terms)
              </label>
              <textarea
                rows={4}
                value={keywordGroupsText}
                onChange={(e) => setKeywordGroupsText(e.target.value)}
                placeholder={'linked list, bucket, chain\nhash, index, slot'}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">
                Prohibited / Contradiction Expressions (comma-separated, triggers manual review)
              </label>
              <input
                value={prohibitedText}
                onChange={(e) => setProhibitedText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}

        {(questionType === 'DESCRIPTIVE' || questionType === 'ORAL_RESPONSE') && (
          <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
            <label className="block text-sm font-medium mb-1">Faculty Evaluation Rubric Guidelines</label>
            <textarea
              rows={3}
              value={rubricGuidelines}
              onChange={(e) => setRubricGuidelines(e.target.value)}
              placeholder="Specify key rubric criteria for awarding 2, 1, or 0 marks..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate('/faculty/questions')}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {saveMutation.isPending ? 'Saving...' : isEdit ? 'Update Question' : 'Create Question'}
          </button>
        </div>
      </form>
    </div>
  );
};
