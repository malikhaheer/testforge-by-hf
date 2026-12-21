import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Clock,
  Flag,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Check,
  CheckSquare,
  X,
  Grid2x2,
  Headphones,
} from 'lucide-react';
import { ActiveExamSession, AttemptAnswer } from '../types/quiz';
import {
  formatDurationClock,
  getCorrectIndices,
  isMultiSelectQuestion,
  gradeQuestionResponse,
} from '../lib/validation';

interface ExamViewProps {
  session: ActiveExamSession;
  submitting: boolean;
  onSubmitExam: (answers: AttemptAnswer[], timeTakenSeconds: number) => void;
  onExitExam: () => void;
  soundPlaying?: boolean;
  onOpenFocusSounds?: () => void;
}

export function ExamView({
  session,
  submitting,
  onSubmitExam,
  onExitExam,
  soundPlaying = false,
  onOpenFocusSounds,
}: ExamViewProps) {
  const { quiz, questions } = session;
  const totalQuestions = questions.length;

  const [currentIndex, setCurrentIndex] = useState(0);
  // Store selectedIndices array per questionId for both single and multi-select
  const [selectedMap, setSelectedMap] = useState<Record<string, number[]>>({});
  const [flaggedMap, setFlaggedMap] = useState<Record<string, boolean>>({});
  const [secondsLeft, setSecondsLeft] = useState(session.durationSeconds);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showPaletteSheet, setShowPaletteSheet] = useState(false);
  const autoSubmittedRef = useRef(false);

  const marksSingle = quiz.marksPerQuestion ?? 1;
  const marksMulti = quiz.marksPerMulti ?? marksSingle * 2;
  const multiPartialCredit = quiz.multiPartialCredit ?? true;

  const buildAnswers = useCallback((): AttemptAnswer[] => {
    return questions.map((q) => {
      const selList = (selectedMap[q.id] ?? []).slice().sort((a, b) => a - b);
      const corList = getCorrectIndices(q);
      const graded = gradeQuestionResponse({
        question: q,
        selectedIndices: selList,
        marksSingle,
        marksMulti,
        negativeMarking: quiz.negativeMarking,
        multiPartialCredit,
      });

      return {
        questionId: q.id,
        selectedIndex: selList.length > 0 ? selList[0] : -1,
        selectedIndices: selList,
        correctIndex: corList[0],
        correctIndices: corList,
        isCorrect: graded.isCorrect,
        flagged: Boolean(flaggedMap[q.id]),
        scoreEarned: graded.scoreEarned,
      };
    });
  }, [questions, selectedMap, flaggedMap, marksSingle, marksMulti, quiz.negativeMarking, multiPartialCredit]);

  const finishExam = useCallback(() => {
    if (autoSubmittedRef.current) return;
    autoSubmittedRef.current = true;
    const elapsed = Math.max(
      1,
      Math.min(session.durationSeconds, Math.round((Date.now() - session.startedAtMs) / 1000))
    );
    onSubmitExam(buildAnswers(), elapsed);
  }, [buildAnswers, onSubmitExam, session.durationSeconds, session.startedAtMs]);

  // Live countdown timer
  useEffect(() => {
    const interval = window.setInterval(() => {
      const elapsedSec = Math.floor((Date.now() - session.startedAtMs) / 1000);
      const remaining = Math.max(0, session.durationSeconds - elapsedSec);
      setSecondsLeft(remaining);
      if (remaining === 0 && !autoSubmittedRef.current) {
        window.clearInterval(interval);
        finishExam();
      }
    }, 500);
    return () => window.clearInterval(interval);
  }, [session.durationSeconds, session.startedAtMs, finishExam]);

  const currentQuestion = questions[currentIndex];
  const isCurrentMulti = currentQuestion ? isMultiSelectQuestion(currentQuestion) : false;
  const currentSelections = currentQuestion ? (selectedMap[currentQuestion.id] ?? []) : [];
  const isCurrentFlagged = currentQuestion ? Boolean(flaggedMap[currentQuestion.id]) : false;

  const answeredCount = questions.filter((q) => (selectedMap[q.id]?.length ?? 0) > 0).length;
  const flaggedCount = questions.filter((q) => flaggedMap[q.id]).length;
  const unansweredCount = totalQuestions - answeredCount;
  const progressPercent = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  const handleToggleOption = useCallback(
    (optIndex: number) => {
      if (!currentQuestion) return;
      const multi = isMultiSelectQuestion(currentQuestion);
      setSelectedMap((prev) => {
        const existing = prev[currentQuestion.id] ?? [];
        if (!multi) {
          return { ...prev, [currentQuestion.id]: [optIndex] };
        }
        const exists = existing.includes(optIndex);
        const next = exists
          ? existing.filter((i) => i !== optIndex)
          : [...existing, optIndex].sort((a, b) => a - b);
        return { ...prev, [currentQuestion.id]: next };
      });
    },
    [currentQuestion]
  );

  // Keyboard shortcuts: 1-4 / A-D select or toggle option, Arrows navigate, F flag
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (showSubmitConfirm || showExitConfirm || showPaletteSheet) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (!currentQuestion) return;

      const key = e.key.toLowerCase();
      if (key === '1' || key === 'a') handleToggleOption(0);
      else if (key === '2' || key === 'b') handleToggleOption(1);
      else if (key === '3' || key === 'c') handleToggleOption(2);
      else if (key === '4' || key === 'd') handleToggleOption(3);
      else if (e.key === 'ArrowRight' && currentIndex < totalQuestions - 1) {
        setCurrentIndex((prev) => prev + 1);
      } else if (e.key === 'ArrowLeft' && currentIndex > 0) {
        setCurrentIndex((prev) => prev - 1);
      } else if (key === 'f') {
        setFlaggedMap((prev) => ({
          ...prev,
          [currentQuestion.id]: !prev[currentQuestion.id],
        }));
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentQuestion, currentIndex, totalQuestions, showSubmitConfirm, showExitConfirm, showPaletteSheet, handleToggleOption]);

  const isLowTime = secondsLeft <= 60;
  const isWarningTime = !isLowTime && secondsLeft <= 120;

  function clearResponse() {
    if (!currentQuestion) return;
    setSelectedMap((prev) => {
      const next = { ...prev };
      delete next[currentQuestion.id];
      return next;
    });
  }

  function toggleFlag() {
    if (!currentQuestion) return;
    setFlaggedMap((prev) => ({
      ...prev,
      [currentQuestion.id]: !prev[currentQuestion.id],
    }));
  }

  if (!currentQuestion) return null;

  return (
    <div className="min-h-screen min-h-[100dvh] bg-[#F6F8FB] pb-28 lg:pb-12">
      {/* Single Compact Sticky Exam Header */}
      <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-200 pt-safe">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-2 sm:gap-4">
          <div className="min-w-0 flex items-center gap-2 sm:gap-3">
            <button
              onClick={() => setShowExitConfirm(true)}
              aria-label="Exit exam"
              className="min-w-[40px] min-h-[40px] -ml-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors shrink-0 flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-sm font-semibold text-slate-900 truncate">
                {quiz.title}
              </h1>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate tabular-nums">
                Q{currentIndex + 1}/{totalQuestions}
                {session.isRetry
                  ? session.retryMode === 'incorrect_only'
                    ? ' · Retry Missed'
                    : ' · Retry'
                  : ''}
                <span className="hidden sm:inline">
                  {' · Attempt #'}
                  {session.attemptNumber}
                  {' · '}
                  {session.participantName}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {onOpenFocusSounds && (
              <button
                type="button"
                onClick={onOpenFocusSounds}
                aria-label={soundPlaying ? 'Focus sounds playing — open controls' : 'Open focus sounds'}
                title="Focus sounds"
                className={`min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-lg border transition-colors shrink-0 ${
                  soundPlaying
                    ? 'bg-[#1D4ED8]/10 border-[#1D4ED8]/30 text-[#1D4ED8]'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Headphones className="w-4 h-4" />
              </button>
            )}

            <div
              aria-live="polite"
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border font-mono text-xs sm:text-sm font-semibold tabular-nums ${
                isLowTime
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : isWarningTime
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            >
              {isLowTime ? (
                <AlertTriangle className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              ) : (
                <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-500" />
              )}
              <span>{formatDurationClock(secondsLeft)}</span>
              {isLowTime && <span className="hidden sm:inline text-xs font-sans font-medium">Low</span>}
            </div>

            <button
              onClick={() => setShowSubmitConfirm(true)}
              disabled={submitting}
              className="min-h-[38px] px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-semibold text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors whitespace-nowrap disabled:opacity-60"
            >
              Submit
            </button>
          </div>
        </div>

        {/* Thin top progress rail on mobile */}
        <div className="h-0.5 w-full bg-slate-100 lg:hidden">
          <div
            className="h-full bg-[#1D4ED8] transition-[transform] duration-200 origin-left"
            style={{ transform: `scaleX(${totalQuestions > 0 ? answeredCount / totalQuestions : 0})` }}
          />
        </div>
      </div>

      {/* Main 2-column CBT Stage */}
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-4 sm:pt-6 lg:pt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl sm:rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-500 flex items-center gap-1.5 sm:gap-2 flex-wrap tabular-nums">
              <span className="font-mono font-semibold text-slate-900">
                Question {currentIndex + 1} of {totalQuestions}
              </span>
              <span aria-hidden="true">·</span>
              <span>{currentQuestion.topic}</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{currentQuestion.difficulty}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                +{isCurrentMulti ? marksMulti : marksSingle}
                {quiz.negativeMarking > 0 ? ` / −${quiz.negativeMarking}` : ''}
              </span>
            </div>

            <button
              onClick={toggleFlag}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                isCurrentFlagged
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {isCurrentFlagged ? 'Marked for Review' : 'Mark for Review'}
              </span>
              <span className="sm:hidden">{isCurrentFlagged ? 'Marked' : 'Mark'}</span>
            </button>
          </div>

          <div className="p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6">
            <div className="space-y-2">
              {isCurrentMulti && (
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8]">
                  <CheckSquare className="w-3.5 h-3.5" />
                  Multiple answers — select all options that apply ({currentSelections.length}{' '}
                  selected)
                </p>
              )}
              <h2 className="font-display text-lg sm:text-xl font-semibold text-slate-900 leading-relaxed">
                {currentQuestion.prompt}
              </h2>
            </div>

            <div
              className="space-y-3"
              role={isCurrentMulti ? 'group' : 'radiogroup'}
              aria-label="Answer options"
            >
              {currentQuestion.options.map((option, optIdx) => {
                const isSelected = currentSelections.includes(optIdx);
                const letter = String.fromCharCode(65 + optIdx);

                return (
                  <button
                    key={optIdx}
                    type="button"
                    role={isCurrentMulti ? 'checkbox' : 'radio'}
                    aria-checked={isSelected}
                    onClick={() => handleToggleOption(optIdx)}
                    className={`w-full min-h-[52px] flex items-start gap-3.5 p-4 rounded-xl border text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
                      isSelected
                        ? 'bg-[#1D4ED8]/5 border-[#1D4ED8] text-slate-900'
                        : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50 hover:border-slate-300'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                        isCurrentMulti ? 'rounded-md' : 'rounded-full'
                      } ${
                        isSelected
                          ? 'bg-[#1D4ED8] text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {isSelected ? <Check className="w-3.5 h-3.5" /> : letter}
                    </span>
                    <span className="text-[15px] leading-relaxed flex-1 pt-0.5">
                      {option}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="px-4 sm:px-6 py-3 sm:py-4 bg-slate-50/70 border-t border-slate-200 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={clearResponse}
              disabled={currentSelections.length === 0}
              className="min-h-[40px] px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 disabled:opacity-40 transition-colors"
            >
              Clear response
            </button>

            <div className="hidden lg:flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
                disabled={currentIndex === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
                Previous
              </button>

              {currentIndex < totalQuestions - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIndex((prev) => Math.min(totalQuestions - 1, prev + 1))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors"
                >
                  Next
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowSubmitConfirm(true)}
                  className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors"
                >
                  Review &amp; Submit
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Desktop Inline Question Palette */}
        <aside className="hidden lg:block lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-5 lg:sticky lg:top-20">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="font-medium text-slate-900">Progress</span>
              <span className="font-mono tabular-nums">
                {answeredCount}/{totalQuestions} ({progressPercent}%)
              </span>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#1D4ED8] transition-[transform] duration-200 origin-left"
                style={{ transform: `scaleX(${totalQuestions > 0 ? answeredCount / totalQuestions : 0})` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 py-3 border-y border-slate-100 text-center">
            <div>
              <p className="font-mono text-lg font-semibold text-emerald-700 tabular-nums">
                {answeredCount}
              </p>
              <p className="text-[11px] text-slate-500">Answered</p>
            </div>
            <div>
              <p className="font-mono text-lg font-semibold text-amber-700 tabular-nums">
                {flaggedCount}
              </p>
              <p className="text-[11px] text-slate-500">Marked</p>
            </div>
            <div>
              <p className="font-mono text-lg font-semibold text-slate-700 tabular-nums">
                {unansweredCount}
              </p>
              <p className="text-[11px] text-slate-500">Remaining</p>
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-700 mb-3">Question Palette</p>
            <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const isAnswered = (selectedMap[q.id]?.length ?? 0) > 0;
                const isFlagged = Boolean(flaggedMap[q.id]);
                const isMulti = isMultiSelectQuestion(q);

                let cls = 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100';
                if (isFlagged) {
                  cls = 'bg-amber-50 border-amber-300 text-amber-900 font-semibold';
                } else if (isAnswered) {
                  cls = 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold';
                }
                if (isCurrent) {
                  cls += ' ring-2 ring-[#1D4ED8] ring-offset-1';
                }

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    aria-label={`Question ${idx + 1}${isMulti ? ', multiple answers' : ''}${isAnswered ? ', answered' : ''}${isFlagged ? ', marked for review' : ''}`}
                    className={`relative h-10 rounded-lg border font-mono text-xs tabular-nums transition-colors ${cls}`}
                  >
                    {idx + 1}
                    {isMulti && !isFlagged && (
                      <span
                        title="Multi-select"
                        className="text-[9px] font-sans font-bold text-[#1D4ED8] absolute bottom-0.5 right-1"
                      >
                        M
                      </span>
                    )}
                    {isFlagged && (
                      <Flag className="w-2.5 h-2.5 text-amber-700 absolute top-1 right-1" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-[11px] text-slate-400 pt-2 border-t border-slate-100">
            M marks multi-select questions. Shortcuts: 1–4 or A–D to answer/toggle, Arrows to move,
            F to mark for review.
          </p>
        </aside>
      </div>

      {/* Fixed Mobile Bottom Exam Action Bar */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-sm border-t border-slate-200 pb-safe">
        <div className="px-3 py-2.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
            disabled={currentIndex === 0}
            className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1 px-3 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl active:bg-slate-100 disabled:opacity-40 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            Prev
          </button>

          <button
            type="button"
            onClick={() => setShowPaletteSheet(true)}
            aria-label="Open question palette"
            className="min-h-[44px] px-3.5 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-200 rounded-xl active:bg-slate-200 transition-colors tabular-nums shrink-0"
          >
            <Grid2x2 className="w-4 h-4 text-[#1D4ED8]" />
            <span>
              {answeredCount}/{totalQuestions}
            </span>
          </button>

          {currentIndex < totalQuestions - 1 ? (
            <button
              type="button"
              onClick={() => setCurrentIndex((prev) => Math.min(totalQuestions - 1, prev + 1))}
              className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1 px-3 text-sm font-semibold text-white bg-[#1D4ED8] rounded-xl active:bg-[#1E40AF] transition-colors"
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowSubmitConfirm(true)}
              className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1 px-3 text-sm font-semibold text-white bg-emerald-700 rounded-xl active:bg-emerald-800 transition-colors"
            >
              Finish
            </button>
          )}
        </div>
      </div>

      {/* Mobile Slide-Up Question Palette Sheet */}
      {showPaletteSheet && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label="Question Palette"
          onClick={() => setShowPaletteSheet(false)}
        >
          <div
            className="w-full max-h-[78vh] bg-white rounded-t-2xl border-t border-slate-200 shadow-2xl flex flex-col pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pt-2.5 flex justify-center">
              <div className="w-10 h-1 rounded-full bg-slate-300" />
            </div>
            <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Question Palette
              </h3>
              <button
                type="button"
                onClick={() => setShowPaletteSheet(false)}
                aria-label="Close palette"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-5">
              <div className="grid grid-cols-3 gap-2 py-2.5 px-2 rounded-xl bg-slate-50 border border-slate-200 text-center tabular-nums">
                <div>
                  <p className="font-mono text-base font-semibold text-emerald-700">
                    {answeredCount}
                  </p>
                  <p className="text-[11px] text-slate-500">Answered</p>
                </div>
                <div>
                  <p className="font-mono text-base font-semibold text-amber-700">
                    {flaggedCount}
                  </p>
                  <p className="text-[11px] text-slate-500">Marked</p>
                </div>
                <div>
                  <p className="font-mono text-base font-semibold text-slate-700">
                    {unansweredCount}
                  </p>
                  <p className="text-[11px] text-slate-500">Remaining</p>
                </div>
              </div>

              <div className="grid grid-cols-5 gap-2.5">
                {questions.map((q, idx) => {
                  const isCurrent = idx === currentIndex;
                  const isAnswered = (selectedMap[q.id]?.length ?? 0) > 0;
                  const isFlagged = Boolean(flaggedMap[q.id]);
                  const isMulti = isMultiSelectQuestion(q);

                  let cls = 'bg-slate-50 border-slate-200 text-slate-700';
                  if (isFlagged) {
                    cls = 'bg-amber-50 border-amber-300 text-amber-900 font-semibold';
                  } else if (isAnswered) {
                    cls = 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold';
                  }
                  if (isCurrent) {
                    cls += ' ring-2 ring-[#1D4ED8] ring-offset-1';
                  }

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        setCurrentIndex(idx);
                        setShowPaletteSheet(false);
                      }}
                      className={`relative min-h-[44px] rounded-xl border font-mono text-xs tabular-nums transition-colors ${cls}`}
                    >
                      {idx + 1}
                      {isMulti && !isFlagged && (
                        <span className="text-[9px] font-sans font-bold text-[#1D4ED8] absolute bottom-0.5 right-1">
                          M
                        </span>
                      )}
                      {isFlagged && (
                        <Flag className="w-2.5 h-2.5 text-amber-700 absolute top-1 right-1" />
                      )}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-400 text-center">
                M indicates multi-select questions with 2+ correct answers.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Inline Submit Confirmation (Bottom Sheet on mobile) */}
      {showSubmitConfirm && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowSubmitConfirm(false)}
        >
          <div
            className="max-w-md w-full bg-white border-t sm:border border-slate-200 rounded-t-2xl sm:rounded-xl p-5 sm:p-6 pb-safe shadow-xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden flex justify-center -mt-2">
              <div className="w-10 h-1 rounded-full bg-slate-300" />
            </div>
            <div>
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Submit your CBT test?
              </h3>
              <p className="text-sm text-slate-600 mt-1">
                Once submitted, your score and explanations will be revealed and saved to records.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3 py-3.5 px-4 rounded-lg bg-slate-50 border border-slate-200 text-center tabular-nums">
              <div>
                <p className="font-mono text-base font-semibold text-emerald-700">{answeredCount}</p>
                <p className="text-[11px] text-slate-500">Answered</p>
              </div>
              <div>
                <p className="font-mono text-base font-semibold text-amber-700">{flaggedCount}</p>
                <p className="text-[11px] text-slate-500">Marked</p>
              </div>
              <div>
                <p className="font-mono text-base font-semibold text-slate-700">{unansweredCount}</p>
                <p className="text-[11px] text-slate-500">Unanswered</p>
              </div>
            </div>
            <div className="flex justify-end gap-2.5">
              <button
                onClick={() => setShowSubmitConfirm(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
              >
                Keep Reviewing
              </button>
              <button
                onClick={() => {
                  setShowSubmitConfirm(false);
                  finishExam();
                }}
                disabled={submitting}
                className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors disabled:opacity-60"
              >
                {submitting ? 'Grading...' : 'Confirm Submit'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Exit Confirmation (Bottom Sheet on mobile) */}
      {showExitConfirm && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowExitConfirm(false)}
        >
          <div
            className="max-w-sm w-full bg-white border-t sm:border border-slate-200 rounded-t-2xl sm:rounded-xl p-5 sm:p-6 pb-safe shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden flex justify-center -mt-2">
              <div className="w-10 h-1 rounded-full bg-slate-300" />
            </div>
            <h3 className="font-display text-lg font-semibold text-slate-900">
              Leave this test?
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Your current responses and countdown progress will not be saved as an attempt.
            </p>
            <div className="flex justify-end gap-2.5 pt-1">
              <button
                onClick={() => setShowExitConfirm(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
              >
                Resume Test
              </button>
              <button
                onClick={onExitExam}
                className="px-4 py-2 text-sm font-medium text-white bg-red-700 rounded-lg hover:bg-red-800 transition-colors"
              >
                Exit Test
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
