import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { academicApi, examsApi } from '../../services/endpoints';
import { getApiErrorMessage } from '../../services/apiClient';
import { useToast } from '../../components/ui/Toast';
import { toDatetimeLocalInput } from '../../utils/format';

export const CreateExamPage: React.FC = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { showToast } = useToast();

  const now = new Date();
  const later = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const [subjectId, setSubjectId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState(
    'Read each question carefully. Answers auto-save continuously until you submit.'
  );
  const [startTime, setStartTime] = useState(toDatetimeLocalInput(now.toISOString()));
  const [endTime, setEndTime] = useState(toDatetimeLocalInput(later.toISOString()));
  const [duration, setDuration] = useState(20);
  const [questionCount, setQuestionCount] = useState(5);
  const [maximumMarks, setMaximumMarks] = useState(10);
  const [passingMarks, setPassingMarks] = useState(4);
  const [maximumAttempts, setMaximumAttempts] = useState(1);
  const [easyCount, setEasyCount] = useState(2);
  const [mediumCount, setMediumCount] = useState(2);
  const [hardCount, setHardCount] = useState(1);
  const [allowBacktracking, setAllowBacktracking] = useState(true);
  const [enrollAllSubjectStudents, setEnrollAllSubjectStudents] = useState(true);

  const subjectsQuery = useQuery({
    queryKey: ['subjects'],
    queryFn: () => academicApi.listSubjects({ page: 1, limit: 100 }),
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      let studentIds: string[] = [];
      if (enrollAllSubjectStudents && subjectId) {
        const enrollments = await academicApi.listEnrollments({ subjectId });
        studentIds = enrollments.map((e) => e.studentId);
      }

      return examsApi.create({
        subjectId,
        title,
        description: description || null,
        instructions: instructions || null,
        startTime: new Date(startTime).toISOString(),
        endTime: new Date(endTime).toISOString(),
        duration: Number(duration),
        questionCount: Number(questionCount),
        maximumMarks: Number(maximumMarks),
        passingMarks: Number(passingMarks),
        maximumAttempts: Number(maximumAttempts),
        studentIds,
        configuration: {
          difficultyDistribution: {
            EASY: Number(easyCount),
            MEDIUM: Number(mediumCount),
            HARD: Number(hardCount),
          },
          allowBacktracking,
          randomizeOrder: true,
        },
      });
    },
    onSuccess: () => {
      showToast('Examination created in DRAFT status', 'success');
      void qc.invalidateQueries({ queryKey: ['exams'] });
      navigate('/faculty/exams');
    },
    onError: (err) => showToast('Create failed', 'error', getApiErrorMessage(err)),
  });

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Create Examination</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Configure examination schedule, randomized selection constraints, and marking thresholds.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          createMutation.mutate();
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
            <label className="block text-sm font-medium mb-1">Title</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., CS301 End-Term Viva"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Start Time (Local)</label>
            <input
              required
              type="datetime-local"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">End Time (Local)</label>
            <input
              required
              type="datetime-local"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Duration (minutes)</label>
            <input
              type="number"
              min={1}
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Questions per Viva</label>
            <input
              type="number"
              min={1}
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Maximum Marks</label>
            <input
              type="number"
              min={1}
              value={maximumMarks}
              onChange={(e) => setMaximumMarks(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Passing Marks</label>
            <input
              type="number"
              min={0}
              value={passingMarks}
              onChange={(e) => setPassingMarks(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Max Attempts</label>
            <input
              type="number"
              min={1}
              value={maximumAttempts}
              onChange={(e) => setMaximumAttempts(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
          <p className="text-sm font-semibold mb-2">Difficulty Distribution</p>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Easy</label>
              <input
                type="number"
                min={0}
                value={easyCount}
                onChange={(e) => setEasyCount(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Medium</label>
              <input
                type="number"
                min={0}
                value={mediumCount}
                onChange={(e) => setMediumCount(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Hard</label>
              <input
                type="number"
                min={0}
                value={hardCount}
                onChange={(e) => setHardCount(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Description</label>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Student Instructions</label>
          <textarea
            rows={2}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
          />
        </div>

        <div className="flex flex-wrap gap-6 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={allowBacktracking}
              onChange={(e) => setAllowBacktracking(e.target.checked)}
            />
            Allow backtracking between questions
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={enrollAllSubjectStudents}
              onChange={(e) => setEnrollAllSubjectStudents(e.target.checked)}
            />
            Enroll all students registered in subject
          </label>
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate('/faculty/exams')}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            {createMutation.isPending ? 'Creating...' : 'Create Examination'}
          </button>
        </div>
      </form>
    </div>
  );
};
