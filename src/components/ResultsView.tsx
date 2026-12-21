import { useState, useMemo } from 'react';
import {
  CheckCircle2,
  XCircle,
  MinusCircle,
  RotateCcw,
  Share2,
  ArrowRight,
  Clock,
  Award,
  AlertCircle,
  CheckSquare,
} from 'lucide-react';
import { AttemptRecord, McqQuestion, QuizFull } from '../types/quiz';
import {
  formatDurationHuman,
  getCorrectIndices,
  isMultiSelectQuestion,
} from '../lib/validation';

interface ResultsViewProps {
  attempt: AttemptRecord;
  quiz: QuizFull;
  questions: McqQuestion[];
  previousScorePercent: number | null;
  canShare: boolean;
  onRetryFull: () => void;
  onRetryMissed: () => void;
  onShare: () => void;
  onViewRecords: () => void;
}

type ReviewFilter = 'all' | 'incorrect' | 'unanswered' | 'correct';

export function ResultsView({
  attempt,
  quiz,
  questions,
  previousScorePercent,
  canShare,
  onRetryFull,
  onRetryMissed,
  onShare,
  onViewRecords,
}: ResultsViewProps) {
  const [filter, setFilter] = useState<ReviewFilter>('all');

  const answerByQuestionId = useMemo(() => {
    const map: Record<string, (typeof attempt.answers)[number]> = {};
    for (const a of attempt.answers) {
      map[a.questionId] = a;
    }
    return map;
  }, [attempt.answers]);

  const missedCount = attempt.incorrectCount + attempt.unansweredCount;
  const delta =
    previousScorePercent !== null
      ? Number((attempt.scorePercent - previousScorePercent).toFixed(1))
      : null;

  const reviewItems = useMemo(() => {
    return questions
      .map((q, index) => {
        const ans = answerByQuestionId[q.id];
        const selectedList = ans
          ? Array.isArray(ans.selectedIndices) && ans.selectedIndices.length > 0
            ? ans.selectedIndices
            : ans.selectedIndex >= 0
              ? [ans.selectedIndex]
              : []
          : [];
        const status: 'correct' | 'incorrect' | 'unanswered' =
          selectedList.length === 0
            ? 'unanswered'
            : ans?.isCorrect
              ? 'correct'
              : 'incorrect';
        return {
          q,
          index,
          selectedList,
          correctList: getCorrectIndices(q),
          scoreEarned: ans?.scoreEarned,
          status,
        };
      })
      .filter((item) => (filter === 'all' ? true : item.status === filter));
  }, [questions, answerByQuestionId, filter]);

  return (
    <div className="max-w-5xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-8 lg:py-10 space-y-6 sm:space-y-8">
      <section className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl p-5 sm:p-6 lg:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-sm font-semibold">
              {attempt.passed ? (
                <>
                  <Award className="w-4 h-4 text-emerald-700" />
                  <span className="text-emerald-800">Passed</span>
                </>
              ) : (
                <>
                  <AlertCircle className="w-4 h-4 text-amber-700" />
                  <span className="text-amber-800">Needs Review</span>
                </>
              )}
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="text-xs font-normal text-slate-500 tabular-nums">
                Attempt #{attempt.attemptNumber}
                {attempt.isRetry
                  ? attempt.retryMode === 'incorrect_only'
                    ? ' (Retry Missed)'
                    : ' (Retry Full)'
                  : ''}
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              {attempt.quizTitle}
            </h1>
            <p className="text-sm text-slate-600">
              {attempt.quizSubject} · Completed by {attempt.participantName} · Pass mark{' '}
              {attempt.passingPercent}%
              {quiz.paperPatternSummary ? ` · ${quiz.paperPatternSummary}` : ''}
            </p>
          </div>

          <div className="text-left sm:text-right">
            <p className="font-mono text-4xl sm:text-5xl font-bold text-slate-900 tabular-nums">
              {attempt.scorePercent}%
            </p>
            <p className="text-sm font-mono text-slate-600 mt-1 tabular-nums">
              {attempt.marksObtained} / {attempt.maxMarks} marks
            </p>
            {delta !== null && (
              <p
                className={`text-xs font-medium mt-1 tabular-nums ${
                  delta >= 0 ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {delta >= 0 ? `+${delta}%` : `${delta}%`} vs previous attempt
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 border-t border-slate-100 tabular-nums">
          <div>
            <p className="text-xs text-slate-500">Full Correct</p>
            <p className="font-mono text-xl font-semibold text-emerald-700 mt-0.5">
              {attempt.correctCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Incorrect / Partial</p>
            <p className="font-mono text-xl font-semibold text-red-700 mt-0.5">
              {attempt.incorrectCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Skipped</p>
            <p className="font-mono text-xl font-semibold text-slate-700 mt-0.5">
              {attempt.unansweredCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              Time Taken
            </p>
            <p className="font-mono text-xl font-semibold text-slate-900 mt-0.5">
              {formatDurationHuman(attempt.timeTakenSeconds)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-100">
          <button
            onClick={onRetryFull}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Retry Full Test
          </button>

          {missedCount > 0 && (
            <button
              onClick={onRetryMissed}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Retry Missed ({missedCount})
            </button>
          )}

          {canShare && quiz.isShared && (
            <button
              onClick={onShare}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
            >
              <Share2 className="w-4 h-4" />
              Share Link
            </button>
          )}

          <button
            onClick={onViewRecords}
            className="inline-flex items-center gap-1.5 ml-auto text-sm font-medium text-[#1D4ED8] hover:text-[#1E40AF] transition-colors"
          >
            View All Records
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Answer Review &amp; Explanations
          </h2>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
            {(
              [
                { id: 'all', label: `All (${questions.length})` },
                { id: 'incorrect', label: `Incorrect (${attempt.incorrectCount})` },
                { id: 'unanswered', label: `Skipped (${attempt.unansweredCount})` },
                { id: 'correct', label: `Correct (${attempt.correctCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums shrink-0 ${
                  filter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {reviewItems.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
            No questions match this filter.
          </div>
        ) : (
          <div className="space-y-4">
            {reviewItems.map(({ q, index, selectedList, correctList, scoreEarned, status }) => {
              const isMulti = isMultiSelectQuestion(q);
              const qMaxMarks = isMulti
                ? (quiz.marksPerMulti ?? quiz.marksPerQuestion * 2)
                : quiz.marksPerQuestion;

              return (
                <article
                  key={q.id}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="text-slate-500 flex items-center gap-2 flex-wrap tabular-nums">
                      <span className="font-mono font-semibold text-slate-900">
                        Q{index + 1}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{q.topic}</span>
                      {isMulti && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-[#1D4ED8] font-medium">
                            <CheckSquare className="w-3 h-3" />
                            Multi-Select ({correctList.length} answers)
                          </span>
                        </>
                      )}
                      {typeof scoreEarned === 'number' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-slate-700">
                            {scoreEarned} / {qMaxMarks} marks
                          </span>
                        </>
                      )}
                    </div>

                    <div
                      className={`inline-flex items-center gap-1.5 font-semibold ${
                        status === 'correct'
                          ? 'text-emerald-700'
                          : status === 'incorrect'
                            ? 'text-red-700'
                            : 'text-slate-600'
                      }`}
                    >
                      {status === 'correct' && <CheckCircle2 className="w-4 h-4" />}
                      {status === 'incorrect' && <XCircle className="w-4 h-4" />}
                      {status === 'unanswered' && <MinusCircle className="w-4 h-4" />}
                      <span className="capitalize">
                        {status === 'unanswered'
                          ? 'Skipped'
                          : isMulti && status === 'incorrect' && (scoreEarned ?? 0) > 0
                            ? 'Partial Credit'
                            : status}
                      </span>
                    </div>
                  </div>

                  <h3 className="font-display text-base font-semibold text-slate-900 leading-relaxed">
                    {q.prompt}
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, oIdx) => {
                      const isRightAnswer = correctList.includes(oIdx);
                      const isUserPick = selectedList.includes(oIdx);

                      let style = 'border-slate-200 bg-white text-slate-700';
                      if (isRightAnswer && isUserPick) {
                        style = 'border-emerald-400 bg-emerald-50 text-emerald-950 font-medium';
                      } else if (isRightAnswer) {
                        style = 'border-emerald-300 border-dashed bg-emerald-50/50 text-emerald-950 font-medium';
                      } else if (isUserPick && !isRightAnswer) {
                        style = 'border-red-300 bg-red-50/70 text-red-950';
                      }

                      return (
                        <div
                          key={oIdx}
                          className={`flex items-start gap-2.5 p-3 rounded-lg border text-sm ${style}`}
                        >
                          <span className="font-mono text-xs font-semibold mt-0.5 shrink-0">
                            {String.fromCharCode(65 + oIdx)}.
                          </span>
                          <span className="flex-1 leading-snug">{opt}</span>
                          {isRightAnswer && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                          )}
                          {isUserPick && !isRightAnswer && (
                            <XCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {q.explanation && (
                    <p className="text-sm text-slate-600 bg-slate-50 border border-slate-200/80 rounded-lg px-4 py-3 leading-relaxed">
                      <span className="font-semibold text-slate-900">Explanation: </span>
                      {q.explanation}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
