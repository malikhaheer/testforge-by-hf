import { useState } from 'react';
import {
  ArrowLeft,
  Play,
  Share2,
  Loader2,
  Trash2,
  Check,
  Plus,
  CheckSquare,
  CircleDot,
} from 'lucide-react';
import {
  DifficultyLevel,
  GeneratedQuizDraft,
  McqQuestion,
  FIELD_LIMITS,
} from '../types/quiz';
import { CreateQuizInput } from '../lib/storage';
import { getCorrectIndices, isMultiSelectQuestion } from '../lib/validation';

interface DraftEditorViewProps {
  initialDraft: GeneratedQuizDraft;
  isSignedIn: boolean;
  onRequestSignIn: () => void;
  onBack: () => void;
  onSaveAndShare: (input: CreateQuizInput) => Promise<void>;
  onLaunchDraft: (draft: {
    title: string;
    subject: string;
    description: string;
    durationMinutes: number;
    marksPerQuestion: number;
    marksPerMulti: number;
    negativeMarking: number;
    multiPartialCredit: boolean;
    passingPercent: number;
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
    difficulty: DifficultyLevel;
    sourceType: 'pdf' | 'text' | 'mixed';
    sourceFileName: string;
    projectId?: string;
    projectName?: string;
    paperPatternSummary?: string;
    questions: McqQuestion[];
  }) => void;
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}

export function DraftEditorView({
  initialDraft,
  isSignedIn,
  onRequestSignIn,
  onBack,
  onSaveAndShare,
  onLaunchDraft,
  onNotify,
}: DraftEditorViewProps) {
  const [draft, setDraft] = useState<GeneratedQuizDraft>(initialDraft);

  const [durationMinutes, setDurationMinutes] = useState(
    initialDraft.durationMinutes ??
      Math.max(5, Math.min(240, Math.ceil(initialDraft.questions.length * 1.25)))
  );
  const [marksPerQuestion, setMarksPerQuestion] = useState(initialDraft.marksPerQuestion ?? 1);
  const [marksPerMulti, setMarksPerMulti] = useState(initialDraft.marksPerMulti ?? 2);
  const [negativeMarking, setNegativeMarking] = useState(initialDraft.negativeMarking ?? 0);
  const [multiPartialCredit, setMultiPartialCredit] = useState(
    initialDraft.multiPartialCredit ?? true
  );
  const [passingPercent, setPassingPercent] = useState(initialDraft.passingPercent ?? 60);
  const [difficulty] = useState<DifficultyLevel>(initialDraft.difficulty ?? 'mixed');
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(false);
  const [isShared, setIsShared] = useState(true);
  const [saving, setSaving] = useState(false);

  const singleCount = draft.questions.filter((q) => !isMultiSelectQuestion(q)).length;
  const multiCount = draft.questions.length - singleCount;

  function updateQuestion(index: number, patch: Partial<McqQuestion>) {
    setDraft((prev) => {
      const next = [...prev.questions];
      next[index] = { ...next[index], ...patch };
      return { ...prev, questions: next };
    });
  }

  function toggleQuestionType(index: number) {
    setDraft((prev) => {
      const next = [...prev.questions];
      const q = next[index];
      const currentlyMulti = isMultiSelectQuestion(q);
      if (currentlyMulti) {
        const first = getCorrectIndices(q)[0] ?? 0;
        next[index] = {
          ...q,
          questionType: 'single',
          correctIndex: first,
          correctIndices: [first],
        };
      } else {
        const first = getCorrectIndices(q)[0] ?? 0;
        const second = first === 0 ? 1 : 0;
        const sorted = [first, second].sort((a, b) => a - b);
        next[index] = {
          ...q,
          questionType: 'multi',
          correctIndex: sorted[0],
          correctIndices: sorted,
        };
      }
      return { ...prev, questions: next };
    });
  }

  function handleOptionCorrectClick(qIndex: number, optIndex: number) {
    setDraft((prev) => {
      const next = [...prev.questions];
      const q = next[qIndex];
      const isMulti = isMultiSelectQuestion(q);
      if (!isMulti) {
        next[qIndex] = {
          ...q,
          questionType: 'single',
          correctIndex: optIndex,
          correctIndices: [optIndex],
        };
      } else {
        const existing = getCorrectIndices(q);
        const has = existing.includes(optIndex);
        let updated: number[];
        if (has) {
          if (existing.length <= 2) {
            onNotify('info', 'Multi-select questions must keep at least 2 correct options. Switch to Single Choice if only 1 is correct.');
            return prev;
          }
          updated = existing.filter((i) => i !== optIndex);
        } else {
          updated = [...existing, optIndex].sort((a, b) => a - b);
        }
        next[qIndex] = {
          ...q,
          questionType: 'multi',
          correctIndex: updated[0],
          correctIndices: updated,
        };
      }
      return { ...prev, questions: next };
    });
  }

  function updateOptionText(qIndex: number, optIndex: number, value: string) {
    setDraft((prev) => {
      const next = [...prev.questions];
      const opts = [...next[qIndex].options];
      opts[optIndex] = value;
      next[qIndex] = { ...next[qIndex], options: opts };
      return { ...prev, questions: next };
    });
  }

  function removeQuestion(index: number) {
    setDraft((prev) => {
      if (prev.questions.length <= 1) return prev;
      return { ...prev, questions: prev.questions.filter((_, i) => i !== index) };
    });
  }

  function addManualQuestion(type: 'single' | 'multi') {
    setDraft((prev) => {
      if (prev.questions.length >= FIELD_LIMITS.maxQuestions) return prev;
      const nextQ: McqQuestion = {
        id: `q_manual_${Date.now().toString(36)}_${prev.questions.length + 1}`,
        prompt:
          type === 'multi'
            ? 'Select all statements that apply...'
            : 'Enter your question stem here...',
        options: ['Option 1', 'Option 2', 'Option 3', 'Option 4'],
        questionType: type,
        correctIndex: 0,
        correctIndices: type === 'multi' ? [0, 1] : [0],
        explanation: '',
        topic: 'Custom',
        difficulty: 'medium',
        origin: 'extracted',
      };
      return { ...prev, questions: [...prev.questions, nextQ] };
    });
  }

  async function handleSaveClick() {
    if (!isSignedIn) {
      onNotify('info', 'Sign in with Google to save your test and generate a shareable link.');
      onRequestSignIn();
      return;
    }
    setSaving(true);
    try {
      await onSaveAndShare({
        title: draft.title,
        subject: draft.subject,
        description: draft.description,
        sourceType: draft.sourceType,
        sourceFileName: draft.sourceFileName,
        durationMinutes,
        difficulty,
        marksPerQuestion,
        marksPerMulti,
        negativeMarking,
        multiPartialCredit,
        passingPercent,
        shuffleQuestions,
        shuffleOptions,
        isShared,
        projectId: draft.projectId,
        projectName: draft.projectName,
        paperPatternSummary:
          draft.paperPatternSummary ||
          `${singleCount} single-choice · ${multiCount} multi-select`,
        questions: draft.questions,
      });
    } finally {
      setSaving(false);
    }
  }

  function handleLaunchClick() {
    onLaunchDraft({
      title: draft.title,
      subject: draft.subject,
      description: draft.description,
      durationMinutes,
      marksPerQuestion,
      marksPerMulti,
      negativeMarking,
      multiPartialCredit,
      passingPercent,
      shuffleQuestions,
      shuffleOptions,
      difficulty,
      sourceType: draft.sourceType,
      sourceFileName: draft.sourceFileName,
      projectId: draft.projectId,
      projectName: draft.projectName,
      paperPatternSummary:
        draft.paperPatternSummary || `${singleCount} single-choice · ${multiCount} multi-select`,
      questions: draft.questions,
    });
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-200 mb-8">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Review Generated Test
            </h1>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {draft.questions.length} total ({singleCount} single · {multiCount} multi-select) ·{' '}
              {durationMinutes} min
              {draft.projectName ? ` · Project: ${draft.projectName}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={handleLaunchClick}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Play className="w-4 h-4" />
            Preview CBT
          </button>
          <button
            onClick={handleSaveClick}
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors whitespace-nowrap disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
            {saving ? 'Saving...' : isSignedIn ? 'Save & Share Link' : 'Sign in to Save & Share'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Settings Panel */}
        <aside className="lg:col-span-4 space-y-5 bg-white border border-slate-200 rounded-xl p-6 lg:sticky lg:top-24">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Paper &amp; Timer Settings
          </h2>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Test Title</label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.titleMax}
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Subject</label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.subjectMax}
                value={draft.subject}
                onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Description</label>
              <textarea
                rows={2}
                maxLength={FIELD_LIMITS.descriptionMax}
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8] resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Timer (min)
                </label>
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Pass Score (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={passingPercent}
                  onChange={(e) => setPassingPercent(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Single Marks
                </label>
                <input
                  type="number"
                  min={0.5}
                  max={20}
                  step={0.5}
                  value={marksPerQuestion}
                  onChange={(e) => setMarksPerQuestion(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Multi Marks
                </label>
                <input
                  type="number"
                  min={0.5}
                  max={20}
                  step={0.5}
                  value={marksPerMulti}
                  onChange={(e) => setMarksPerMulti(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Negative
                </label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  step={0.25}
                  value={negativeMarking}
                  onChange={(e) => setNegativeMarking(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-3">
              <label className="flex items-center justify-between gap-3 text-sm text-slate-700 cursor-pointer">
                <span>Partial credit for multi-select</span>
                <input
                  type="checkbox"
                  checked={multiPartialCredit}
                  onChange={(e) => setMultiPartialCredit(e.target.checked)}
                  className="w-4 h-4 accent-[#1D4ED8] rounded"
                />
              </label>
              <label className="flex items-center justify-between gap-3 text-sm text-slate-700 cursor-pointer">
                <span>Enable shareable link</span>
                <input
                  type="checkbox"
                  checked={isShared}
                  onChange={(e) => setIsShared(e.target.checked)}
                  className="w-4 h-4 accent-[#1D4ED8] rounded"
                />
              </label>
              <label className="flex items-center justify-between gap-3 text-sm text-slate-700 cursor-pointer">
                <span>Shuffle questions</span>
                <input
                  type="checkbox"
                  checked={shuffleQuestions}
                  onChange={(e) => setShuffleQuestions(e.target.checked)}
                  className="w-4 h-4 accent-[#1D4ED8] rounded"
                />
              </label>
              <label className="flex items-center justify-between gap-3 text-sm text-slate-700 cursor-pointer">
                <span>Shuffle answer options</span>
                <input
                  type="checkbox"
                  checked={shuffleOptions}
                  onChange={(e) => setShuffleOptions(e.target.checked)}
                  className="w-4 h-4 accent-[#1D4ED8] rounded"
                />
              </label>
            </div>
          </div>
        </aside>

        {/* Question Editor List */}
        <div className="lg:col-span-8 space-y-5">
          {draft.questions.map((q, qIdx) => {
            const isMulti = isMultiSelectQuestion(q);
            const correctList = getCorrectIndices(q);

            return (
              <div
                key={q.id}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-slate-500 flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-semibold text-slate-800 tabular-nums">
                      Q{qIdx + 1}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{q.topic || 'General'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{q.difficulty}</span>
                    <span aria-hidden="true">·</span>
                    <span>{q.origin === 'extracted' ? 'From saved paper/assignment' : 'Generated'}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleQuestionType(qIdx)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                        isMulti
                          ? 'bg-[#1D4ED8]/5 border-[#1D4ED8]/30 text-[#1D4ED8]'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {isMulti ? (
                        <>
                          <CheckSquare className="w-3.5 h-3.5" />
                          Multi-Select ({correctList.length})
                        </>
                      ) : (
                        <>
                          <CircleDot className="w-3.5 h-3.5" />
                          Single Choice
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => removeQuestion(qIdx)}
                      disabled={draft.questions.length <= 1}
                      title="Remove question"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50 transition-colors disabled:opacity-30"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS.promptMax}
                  value={q.prompt}
                  onChange={(e) => updateQuestion(qIdx, { prompt: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-medium text-slate-900 bg-slate-50/70 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8] resize-none"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {q.options.map((opt, oIdx) => {
                    const isCorrect = correctList.includes(oIdx);
                    return (
                      <div
                        key={oIdx}
                        className={`flex items-center gap-2.5 p-2 rounded-lg border transition-colors ${
                          isCorrect
                            ? 'border-emerald-300 bg-emerald-50/60'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleOptionCorrectClick(qIdx, oIdx)}
                          aria-label={`Toggle option ${String.fromCharCode(65 + oIdx)} as correct`}
                          className={`w-7 h-7 text-xs font-mono font-semibold flex items-center justify-center shrink-0 transition-colors ${
                            isMulti ? 'rounded-md' : 'rounded-full'
                          } ${
                            isCorrect
                              ? 'bg-emerald-700 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {isCorrect ? <Check className="w-3.5 h-3.5" /> : String.fromCharCode(65 + oIdx)}
                        </button>
                        <input
                          type="text"
                          maxLength={FIELD_LIMITS.optionMax}
                          value={opt}
                          onChange={(e) => updateOptionText(qIdx, oIdx, e.target.value)}
                          className="flex-1 min-w-0 text-sm text-slate-800 bg-transparent focus:outline-none"
                        />
                      </div>
                    );
                  })}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Explanation (shown after submission)
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.explanationMax}
                    value={q.explanation}
                    onChange={(e) => updateQuestion(qIdx, { explanation: e.target.value })}
                    placeholder="Concise rationale for the correct answer(s)..."
                    className="w-full px-3 py-2 text-xs text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
                  />
                </div>
              </div>
            );
          })}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => addManualQuestion('single')}
              disabled={draft.questions.length >= FIELD_LIMITS.maxQuestions}
              className="inline-flex items-center justify-center gap-2 py-3 text-sm font-medium text-slate-700 bg-white border border-dashed border-slate-300 rounded-xl hover:border-[#1D4ED8] hover:text-[#1D4ED8] transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Single-Choice MCQ
            </button>
            <button
              type="button"
              onClick={() => addManualQuestion('multi')}
              disabled={draft.questions.length >= FIELD_LIMITS.maxQuestions}
              className="inline-flex items-center justify-center gap-2 py-3 text-sm font-medium text-slate-700 bg-white border border-dashed border-slate-300 rounded-xl hover:border-[#1D4ED8] hover:text-[#1D4ED8] transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Multi-Select MCQ (2+)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
