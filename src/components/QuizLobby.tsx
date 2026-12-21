import { useState } from 'react';
import {
  Clock,
  FileQuestion,
  Award,
  RotateCcw,
  Play,
  ArrowLeft,
  AlertCircle,
  Share2,
} from 'lucide-react';
import { QuizFull, AttemptRecord } from '../types/quiz';

interface QuizLobbyProps {
  quiz: QuizFull;
  defaultName: string;
  previousAttempts: AttemptRecord[];
  onStartFull: (participantName: string) => void;
  onStartRetryMissed: (participantName: string, missedQuestionIds: string[]) => void;
  onOpenShare?: () => void;
  onBack: () => void;
}

export function QuizLobby({
  quiz,
  defaultName,
  previousAttempts,
  onStartFull,
  onStartRetryMissed,
  onOpenShare,
  onBack,
}: QuizLobbyProps) {
  const [participantName, setParticipantName] = useState(defaultName || 'Student');
  const [error, setError] = useState('');

  const latestAttempt = previousAttempts[0] ?? null;
  const missedIds = latestAttempt
    ? latestAttempt.answers.filter((a) => !a.isCorrect).map((a) => a.questionId)
    : [];
  const bestScore =
    previousAttempts.length > 0
      ? Math.max(...previousAttempts.map((a) => a.scorePercent))
      : null;

  function validateAndRun(cb: (name: string) => void) {
    const clean = participantName.trim();
    if (clean.length < 1) {
      setError('Please enter your name before starting the test.');
      return;
    }
    setError('');
    cb(clean.slice(0, 80));
  }

  return (
    <div className="max-w-3xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-10 lg:py-14">
      <div className="flex items-center justify-between gap-3 mb-4 sm:mb-6">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 min-h-[40px] text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        {onOpenShare && quiz.isShared && (
          <button
            onClick={onOpenShare}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs sm:text-sm font-medium text-[#1D4ED8] bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
          >
            <Share2 className="w-4 h-4" />
            Share Link &amp; Code
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl p-5 sm:p-8 space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-medium text-[#1D4ED8]">
            {quiz.subject} · Created by {quiz.creatorDisplayName}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 leading-tight text-balance">
            {quiz.title}
          </h1>
          {quiz.description && (
            <p className="text-sm text-slate-600 leading-relaxed pt-1">
              {quiz.description}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-5 border-y border-slate-100 tabular-nums">
          <div className="space-y-1">
            <p className="text-xs text-slate-500 inline-flex items-center gap-1">
              <FileQuestion className="w-3.5 h-3.5" />
              Questions
            </p>
            <p className="font-mono text-lg font-semibold text-slate-900">
              {quiz.questions.length}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-slate-500 inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              Time Limit
            </p>
            <p className="font-mono text-lg font-semibold text-slate-900">
              {quiz.durationMinutes} min
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-slate-500 inline-flex items-center gap-1">
              <Award className="w-3.5 h-3.5" />
              Pass Mark
            </p>
            <p className="font-mono text-lg font-semibold text-slate-900">
              {quiz.passingPercent}%
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-slate-500">Scoring</p>
            <p className="font-mono text-lg font-semibold text-slate-900">
              +{quiz.marksPerQuestion}
              {quiz.negativeMarking > 0 ? ` / −${quiz.negativeMarking}` : ''}
            </p>
          </div>
        </div>

        {previousAttempts.length > 0 && bestScore !== null && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 tabular-nums">
            <span>
              You have completed this test {previousAttempts.length}{' '}
              {previousAttempts.length === 1 ? 'time' : 'times'}.
            </span>
            <span className="font-mono font-semibold text-slate-900">
              Best score: {bestScore}%
            </span>
          </div>
        )}

        <div className="space-y-2">
          <label
            htmlFor="participant-name-input"
            className="block text-xs font-medium text-slate-700"
          >
            Your Name (for score records)
          </label>
          <input
            id="participant-name-input"
            type="text"
            maxLength={80}
            value={participantName}
            onChange={(e) => {
              setParticipantName(e.target.value);
              if (error) setError('');
            }}
            placeholder="Enter your full name"
            className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
          />
          {error && (
            <p className="text-xs text-red-700 inline-flex items-center gap-1 pt-1">
              <AlertCircle className="w-3.5 h-3.5" />
              {error}
            </p>
          )}
        </div>

        <ul className="text-xs text-slate-600 space-y-1.5 list-disc list-inside">
          <li>The timer starts as soon as you click Start Timed Test and auto-submits at 00:00.</li>
          <li>You can flag questions for review and move freely via the question palette.</li>
          <li>Full explanations and retry options appear immediately after submission.</li>
        </ul>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 pt-2">
          <button
            onClick={() => validateAndRun(onStartFull)}
            className="min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] rounded-xl sm:rounded-lg hover:bg-[#1E40AF] transition-colors"
          >
            {previousAttempts.length > 0 ? (
              <RotateCcw className="w-4 h-4" />
            ) : (
              <Play className="w-4 h-4" />
            )}
            {previousAttempts.length > 0 ? 'Retry Full Test' : 'Start Timed Test'}
          </button>

          {missedIds.length > 0 && (
            <button
              onClick={() => validateAndRun((name) => onStartRetryMissed(name, missedIds))}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-xl sm:rounded-lg hover:bg-slate-50 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Retry Last Missed ({missedIds.length})
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
