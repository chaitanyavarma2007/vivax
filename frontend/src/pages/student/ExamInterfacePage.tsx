import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Mic,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { sessionsApi } from '../../services/endpoints';
import { getApiErrorMessage } from '../../services/apiClient';
import { useToast } from '../../components/ui/Toast';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorState } from '../../components/ui/ErrorState';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { formatCountdown } from '../../utils/format';

export const ExamInterfacePage: React.FC = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answersDraft, setAnswersDraft] = useState<
    Record<string, { answerText?: string; selectedOptionId?: string }>
  >({});
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [lastSavedLabel, setLastSavedLabel] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);

  // Speech synthesis
  const speechAvailable =
    typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  const [isSpeaking, setIsSpeaking] = useState(false);

  // MediaRecorder for oral responses
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [micUnavailableReason, setMicUnavailableReason] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  const sessionQuery = useQuery({
    queryKey: ['session', sessionId],
    queryFn: () => sessionsApi.get(sessionId!),
    enabled: Boolean(sessionId),
  });

  // Hydrate saved drafts on load / page refresh
  useEffect(() => {
    if (!sessionQuery.data) return;
    const session = sessionQuery.data;

    if (
      session.status === 'SUBMITTED' ||
      session.status === 'UNDER_REVIEW' ||
      session.status === 'EVALUATED' ||
      session.status === 'EXPIRED'
    ) {
      navigate(`/student/sessions/${session.id}/submitted`, { replace: true });
      return;
    }

    const hydrated: Record<string, { answerText?: string; selectedOptionId?: string }> = {};
    for (const sq of session.sessionQuestions) {
      hydrated[sq.id] = {
        answerText: sq.answer?.answerText ?? '',
        selectedOptionId: sq.answer?.selectedOptionId ?? undefined,
      };
    }
    setAnswersDraft(hydrated);

    const secs = Math.max(
      0,
      Math.floor((new Date(session.expiresAt).getTime() - Date.now()) / 1000)
    );
    setRemainingSeconds(secs);
  }, [sessionQuery.data, navigate]);

  // Server-authoritative status sync every 20s + 1s local tick
  useEffect(() => {
    if (!sessionId) return;
    const syncStatus = async () => {
      try {
        const status = await sessionsApi.status(sessionId);
        setRemainingSeconds(status.remainingSeconds);
        if (status.status !== 'CREATED' && status.status !== 'IN_PROGRESS') {
          navigate(`/student/sessions/${sessionId}/submitted`, { replace: true });
        }
      } catch {
        // Ignore transient network errors during polling
      }
    };

    const pollInterval = window.setInterval(syncStatus, 20000);
    const tickInterval = window.setInterval(() => {
      setRemainingSeconds((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
    }, 1000);

    return () => {
      window.clearInterval(pollInterval);
      window.clearInterval(tickInterval);
    };
  }, [sessionId, navigate]);

  const saveAnswerToServer = useCallback(
    async (questionId: string, draft: { answerText?: string; selectedOptionId?: string }) => {
      if (!sessionId) return;
      setSaveState('saving');
      try {
        await sessionsApi.saveAnswer(sessionId, questionId, {
          answerText: draft.answerText ?? null,
          selectedOptionId: draft.selectedOptionId ?? null,
        });
        setSaveState('saved');
        setLastSavedLabel(new Date().toLocaleTimeString());
      } catch (err) {
        setSaveState('error');
        showToast('Auto-save failed', 'error', getApiErrorMessage(err));
      }
    },
    [sessionId, showToast]
  );

  // Debounced auto-save when current answer draft changes
  const session = sessionQuery.data;
  const currentQuestion = session?.sessionQuestions[currentIndex];
  const currentDraft = currentQuestion ? answersDraft[currentQuestion.id] : undefined;

  useEffect(() => {
    if (!currentQuestion || !currentDraft) return;
    const timeout = window.setTimeout(() => {
      void saveAnswerToServer(currentQuestion.id, currentDraft);
    }, 700);
    return () => window.clearTimeout(timeout);
  }, [currentQuestion?.id, currentDraft?.answerText, currentDraft?.selectedOptionId, saveAnswerToServer]);

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (currentQuestion && currentDraft) {
        await sessionsApi.saveAnswer(sessionId!, currentQuestion.id, {
          answerText: currentDraft.answerText ?? null,
          selectedOptionId: currentDraft.selectedOptionId ?? null,
        });
      }
      return sessionsApi.submit(sessionId!);
    },
    onSuccess: () => {
      showToast('Examination submitted successfully', 'success');
      navigate(`/student/sessions/${sessionId}/submitted`, { replace: true });
    },
    onError: (err) => {
      showToast('Submission failed', 'error', getApiErrorMessage(err));
    },
  });

  const speakQuestion = (text: string) => {
    if (!speechAvailable) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.98;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  const stopSpeaking = () => {
    if (!speechAvailable) return;
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  };

  const startRecording = async () => {
    if (!currentQuestion || !sessionId) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicUnavailableReason('Audio recording is not supported in this browser. Please type your response below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordedChunksRef.current = [];
      setRecordingSeconds(0);

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
        const blob = new Blob(recordedChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size > 10 * 1024 * 1024) {
          showToast('Recording exceeds 10 MB limit', 'error');
          return;
        }
        try {
          await sessionsApi.uploadRecording(sessionId, currentQuestion.id, blob, recordingSeconds);
          showToast('Oral recording uploaded securely', 'success');
          void sessionQuery.refetch();
        } catch (err) {
          showToast('Recording upload failed', 'error', getApiErrorMessage(err));
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((sec) => {
          if (sec + 1 >= 300) {
            recorder.stop();
            setIsRecording(false);
          }
          return sec + 1;
        });
      }, 1000);
    } catch {
      setMicUnavailableReason(
        'Microphone permission denied or unavailable. Please provide a typed response below.'
      );
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  // Keyboard shortcuts: Alt+ArrowRight / Alt+ArrowLeft
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!session) return;
      const allowBack = session.examination.configuration?.allowBacktracking !== false;
      if (e.altKey && e.key === 'ArrowRight' && currentIndex < session.sessionQuestions.length - 1) {
        setCurrentIndex((i) => i + 1);
      } else if (e.altKey && e.key === 'ArrowLeft' && allowBack && currentIndex > 0) {
        setCurrentIndex((i) => i - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [session, currentIndex]);

  if (sessionQuery.isLoading) {
    return (
      <div className="max-w-3xl mx-auto p-8">
        <LoadingSkeleton rows={6} />
      </div>
    );
  }
  if (sessionQuery.error || !session || !currentQuestion) {
    return (
      <div className="max-w-3xl mx-auto p-8">
        <ErrorState message="Unable to load examination session" onRetry={sessionQuery.refetch} />
      </div>
    );
  }

  const totalQuestions = session.sessionQuestions.length;
  const allowBacktracking = session.examination.configuration?.allowBacktracking !== false;
  const qSnap = currentQuestion.questionSnapshot;
  const draft = answersDraft[currentQuestion.id] ?? { answerText: '', selectedOptionId: undefined };

  const answeredCount = session.sessionQuestions.filter((sq) => {
    const d = answersDraft[sq.id];
    return Boolean(d?.selectedOptionId || (d?.answerText && d.answerText.trim().length > 0) || sq.answer?.recordingReference);
  }).length;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      {/* Top Distraction-Free Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-8 py-3">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {session.examination.title}
            </h1>
            <p className="text-xs text-slate-500">
              Question {currentIndex + 1} of {totalQuestions} &bull; {answeredCount}/{totalQuestions}{' '}
              answered
            </p>
          </div>

          <div className="flex items-center gap-4">
            <span className="text-xs text-slate-500" aria-live="polite">
              {saveState === 'saving' && 'Saving answer...'}
              {saveState === 'saved' && (
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Saved {lastSavedLabel}
                </span>
              )}
              {saveState === 'error' && <span className="text-rose-600">Save failed</span>}
            </span>

            <div
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-sm font-semibold ${
                remainingSeconds !== null && remainingSeconds < 120
                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                  : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <Clock className="h-4 w-4" />
              <span>{remainingSeconds !== null ? formatCountdown(remainingSeconds) : '--:--'}</span>
            </div>

            <button
              type="button"
              onClick={() => setConfirmSubmitOpen(true)}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Submit Viva
            </button>
          </div>
        </div>
      </header>

      {/* Progress bar */}
      <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800">
        <div
          className="h-full bg-brand-600 transition-all duration-200"
          style={{ width: `${((currentIndex + 1) / totalQuestions) * 100}%` }}
        />
      </div>

      <main className="flex-1 max-w-5xl w-full mx-auto p-4 sm:p-8 grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Question Navigator */}
        <aside className="lg:col-span-1">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
              Questions
            </h2>
            <div className="grid grid-cols-5 lg:grid-cols-3 gap-2">
              {session.sessionQuestions.map((sq, idx) => {
                const d = answersDraft[sq.id];
                const isAnswered = Boolean(
                  d?.selectedOptionId ||
                    (d?.answerText && d.answerText.trim().length > 0) ||
                    sq.answer?.recordingReference
                );
                const disabled = !allowBacktracking && idx < currentIndex;
                return (
                  <button
                    key={sq.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setCurrentIndex(idx)}
                    className={`rounded-lg py-2 text-xs font-semibold border transition-colors ${
                      idx === currentIndex
                        ? 'border-brand-600 bg-brand-600 text-white'
                        : isAnswered
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    } disabled:opacity-40`}
                  >
                    Q{idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Active Question Workspace */}
        <section className="lg:col-span-3 space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-medium">
                  {qSnap.topic}
                </span>
                <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-medium">
                  {qSnap.difficulty}
                </span>
                <span className="text-slate-500">{currentQuestion.maximumMarks} marks</span>
              </div>

              {speechAvailable ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      isSpeaking ? stopSpeaking() : speakQuestion(qSnap.questionText)
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {isSpeaking ? (
                      <>
                        <VolumeX className="h-3.5 w-3.5" />
                        Stop Audio
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5" />
                        Read Question Aloud
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <span className="text-xs text-slate-400">Text-only mode (Speech API unavailable)</span>
              )}
            </div>

            <h2 className="text-lg font-semibold text-slate-900 dark:text-white leading-relaxed">
              {qSnap.questionText}
            </h2>

            {/* Answer Input by Question Type */}
            {qSnap.questionType === 'MULTIPLE_CHOICE' && (
              <div className="space-y-2.5" role="radiogroup" aria-label="Multiple choice options">
                {qSnap.options?.map((opt) => (
                  <label
                    key={opt.id}
                    className={`flex items-center gap-3 rounded-lg border p-3.5 cursor-pointer transition-colors ${
                      draft.selectedOptionId === opt.id
                        ? 'border-brand-600 bg-brand-50/70 dark:bg-brand-950/40'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <input
                      type="radio"
                      name={`mcq-${currentQuestion.id}`}
                      checked={draft.selectedOptionId === opt.id}
                      onChange={() =>
                        setAnswersDraft((prev) => ({
                          ...prev,
                          [currentQuestion.id]: {
                            ...prev[currentQuestion.id],
                            selectedOptionId: opt.id,
                          },
                        }))
                      }
                    />
                    <span className="font-semibold text-sm">{opt.label}.</span>
                    <span className="text-sm">{opt.optionText}</span>
                  </label>
                ))}
              </div>
            )}

            {qSnap.questionType === 'TRUE_FALSE' && (
              <div className="flex gap-4">
                {['true', 'false'].map((val) => (
                  <label
                    key={val}
                    className={`flex-1 flex items-center justify-center gap-2 rounded-lg border p-3.5 cursor-pointer font-medium text-sm ${
                      draft.answerText === val
                        ? 'border-brand-600 bg-brand-50/70 dark:bg-brand-950/40'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name={`tf-${currentQuestion.id}`}
                      checked={draft.answerText === val}
                      onChange={() =>
                        setAnswersDraft((prev) => ({
                          ...prev,
                          [currentQuestion.id]: { answerText: val },
                        }))
                      }
                    />
                    {val === 'true' ? 'True' : 'False'}
                  </label>
                ))}
              </div>
            )}

            {qSnap.questionType === 'NUMERICAL' && (
              <div>
                <label htmlFor="num-ans" className="block text-xs font-medium text-slate-500 mb-1">
                  Enter numerical value
                </label>
                <input
                  id="num-ans"
                  type="text"
                  inputMode="decimal"
                  value={draft.answerText ?? ''}
                  onChange={(e) =>
                    setAnswersDraft((prev) => ({
                      ...prev,
                      [currentQuestion.id]: { answerText: e.target.value },
                    }))
                  }
                  placeholder="e.g., 42 or 3.14"
                  className="w-full max-w-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
                />
              </div>
            )}

            {(qSnap.questionType === 'EXACT_ANSWER' ||
              qSnap.questionType === 'KEYWORD_SHORT_ANSWER' ||
              qSnap.questionType === 'DESCRIPTIVE') && (
              <div>
                <label htmlFor="text-ans" className="block text-xs font-medium text-slate-500 mb-1">
                  Your Answer
                </label>
                <textarea
                  id="text-ans"
                  rows={qSnap.questionType === 'EXACT_ANSWER' ? 2 : 5}
                  value={draft.answerText ?? ''}
                  onChange={(e) =>
                    setAnswersDraft((prev) => ({
                      ...prev,
                      [currentQuestion.id]: { answerText: e.target.value },
                    }))
                  }
                  placeholder="Type your response clearly..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3.5 text-sm"
                />
              </div>
            )}

            {qSnap.questionType === 'ORAL_RESPONSE' && (
              <div className="space-y-4">
                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold">Oral Audio Response</p>
                      <p className="text-xs text-slate-500">
                        Max 5 minutes / 10 MB. Stored securely for faculty review.
                      </p>
                    </div>
                    {!isRecording ? (
                      <button
                        type="button"
                        onClick={() => void startRecording()}
                        className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                      >
                        <Mic className="h-4 w-4" />
                        Start Recording
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="inline-flex items-center gap-2 rounded-lg bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-900"
                      >
                        <Square className="h-3.5 w-3.5" />
                        Stop Recording ({formatCountdown(recordingSeconds)})
                      </button>
                    )}
                  </div>
                  {micUnavailableReason && (
                    <p className="text-xs text-amber-700 dark:text-amber-400">
                      {micUnavailableReason}
                    </p>
                  )}
                  {currentQuestion.answer?.recordingReference && (
                    <p className="text-xs text-emerald-600 font-medium">
                      Audio recording saved on server.
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="oral-fallback" className="block text-xs font-medium text-slate-500 mb-1">
                    Written / Typed Alternative (optional or fallback if microphone unavailable)
                  </label>
                  <textarea
                    id="oral-fallback"
                    rows={4}
                    value={draft.answerText ?? ''}
                    onChange={(e) =>
                      setAnswersDraft((prev) => ({
                        ...prev,
                        [currentQuestion.id]: { answerText: e.target.value },
                      }))
                    }
                    placeholder="Type your response here..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3.5 text-sm"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Prev / Next Navigation */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              disabled={!allowBacktracking || currentIndex === 0}
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </button>

            {currentIndex < totalQuestions - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentIndex((i) => Math.min(totalQuestions - 1, i + 1))}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(true)}
                className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700"
              >
                Review &amp; Submit
              </button>
            )}
          </div>
        </section>
      </main>

      <ConfirmDialog
        open={confirmSubmitOpen}
        title="Submit Viva Examination"
        description={`You have answered ${answeredCount} of ${totalQuestions} questions. After final submission, answers are locked and evaluated.`}
        confirmLabel="Confirm Submission"
        loading={submitMutation.isPending}
        onConfirm={() => submitMutation.mutate()}
        onCancel={() => setConfirmSubmitOpen(false)}
      />
    </div>
  );
};
