import { useState, useMemo } from 'react';
import {
  Search,
  Play,
  Share2,
  Trash2,
  Globe,
  Lock,
  Plus,
  BookOpen,
  RotateCcw,
} from 'lucide-react';
import { QuizMeta } from '../types/quiz';

const EMPTY_IMAGE = '/src/assets/images/library_empty_desk_1797787231324.jpg';

interface LibraryViewProps {
  isSignedIn: boolean;
  loading: boolean;
  quizzes: QuizMeta[];
  attemptCountsByQuiz: Record<string, number>;
  bestScoreByQuiz: Record<string, number>;
  onSignIn: () => void;
  onGoToStudio: () => void;
  onStartQuiz: (quizId: string) => void;
  onOpenShare: (quiz: QuizMeta) => void;
  onDeleteQuiz: (quizId: string) => Promise<void>;
}

export function LibraryView({
  isSignedIn,
  loading,
  quizzes,
  attemptCountsByQuiz,
  bestScoreByQuiz,
  onSignIn,
  onGoToStudio,
  onStartQuiz,
  onOpenShare,
  onDeleteQuiz,
}: LibraryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [shareFilter, setShareFilter] = useState<'all' | 'shared' | 'private'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [emptyImgFailed, setEmptyImgFailed] = useState(false);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return quizzes.filter((quiz) => {
      if (shareFilter === 'shared' && !quiz.isShared) return false;
      if (shareFilter === 'private' && quiz.isShared) return false;
      if (!q) return true;
      return (
        quiz.title.toLowerCase().includes(q) ||
        quiz.subject.toLowerCase().includes(q) ||
        quiz.description.toLowerCase().includes(q)
      );
    });
  }, [quizzes, searchQuery, shareFilter]);

  async function handleConfirmDelete() {
    if (!confirmDeleteId) return;
    setDeleting(true);
    try {
      await onDeleteQuiz(confirmDeleteId);
    } finally {
      setDeleting(false);
      setConfirmDeleteId(null);
    }
  }

  if (!isSignedIn) {
    return (
      <div className="max-w-4xl mx-auto px-3.5 sm:px-6 lg:px-8 py-8 sm:py-16">
        <div className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
          <div className="md:col-span-5 bg-slate-100">
            {!emptyImgFailed ? (
              <img
                src={EMPTY_IMAGE}
                alt="Neatly aligned study notebooks and index cards"
                referrerPolicy="no-referrer"
                onError={() => setEmptyImgFailed(true)}
                className="w-full h-56 md:h-full object-cover"
              />
            ) : (
              <div className="w-full h-56 md:h-full flex items-center justify-center text-slate-400">
                <BookOpen className="w-10 h-10" />
              </div>
            )}
          </div>
          <div className="md:col-span-7 p-8 flex flex-col justify-center space-y-4">
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Your Quiz Library
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Sign in with Google to save generated CBT tests, manage public share links,
              and sync your test library across devices.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                onClick={onSignIn}
                className="px-4 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors"
              >
                Sign in with Google
              </button>
              <button
                onClick={onGoToStudio}
                className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
              >
                Create a test first
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-8 lg:py-10 space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4 pb-4 sm:pb-6 border-b border-slate-200">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Test Library
          </h1>
          <p className="text-sm text-slate-600 mt-1 tabular-nums">
            {quizzes.length} saved {quizzes.length === 1 ? 'assessment' : 'assessments'}
          </p>
        </div>
        <button
          onClick={onGoToStudio}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          New Test
        </button>
      </div>

      {/* Filters & search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="relative flex-1 w-full sm:max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title or subject..."
            className="w-full min-h-[42px] pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-xl sm:rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'shared', label: 'Shared' },
              { id: 'private', label: 'Private' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setShareFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                shareFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-52 bg-white border border-slate-200 rounded-xl p-6 animate-pulse space-y-4"
            >
              <div className="h-4 w-24 bg-slate-200 rounded" />
              <div className="h-6 w-3/4 bg-slate-200 rounded" />
              <div className="h-4 w-full bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <div className="max-w-xs mx-auto rounded-lg overflow-hidden border border-slate-200">
            {!emptyImgFailed ? (
              <img
                src={EMPTY_IMAGE}
                alt="Study desk with notebooks"
                referrerPolicy="no-referrer"
                onError={() => setEmptyImgFailed(true)}
                className="w-full h-40 object-cover"
              />
            ) : (
              <div className="h-40 bg-slate-100 flex items-center justify-center">
                <BookOpen className="w-8 h-8 text-slate-400" />
              </div>
            )}
          </div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            {quizzes.length === 0 ? 'No saved CBT tests yet' : 'No matching tests found'}
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            {quizzes.length === 0
              ? 'Upload a book PDF or paste assignment MCQs in the Studio to generate your first shareable test.'
              : 'Try adjusting your search keywords or visibility filter.'}
          </p>
          {quizzes.length === 0 && (
            <button
              onClick={onGoToStudio}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors"
            >
              <Plus className="w-4 h-4" />
              Create First Test
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((quiz) => {
            const attempts = attemptCountsByQuiz[quiz.id] ?? 0;
            const best = bestScoreByQuiz[quiz.id];

            return (
              <article
                key={quiz.id}
                className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5 hover:border-slate-300 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="truncate font-medium text-slate-700">{quiz.subject}</span>
                    <span className="inline-flex items-center gap-1 shrink-0">
                      {quiz.isShared ? (
                        <>
                          <Globe className="w-3.5 h-3.5 text-emerald-700" />
                          <span className="text-emerald-800">Shared</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5 text-slate-400" />
                          <span>Private</span>
                        </>
                      )}
                    </span>
                  </div>

                  <h3 className="font-display text-lg font-semibold text-slate-900 leading-snug line-clamp-2">
                    {quiz.title}
                  </h3>

                  {quiz.description && (
                    <p className="text-sm text-slate-600 line-clamp-2 leading-relaxed">
                      {quiz.description}
                    </p>
                  )}

                  <div className="pt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
                    <span>{quiz.questionCount} questions</span>
                    <span aria-hidden="true">·</span>
                    <span>{quiz.durationMinutes} min</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{quiz.difficulty}</span>
                  </div>
                  {(quiz.projectName || quiz.paperPatternSummary) && (
                    <p className="text-[11px] text-[#1D4ED8] truncate tabular-nums">
                      {[quiz.projectName, quiz.paperPatternSummary].filter(Boolean).join(' · ')}
                    </p>
                  )}

                  {attempts > 0 && (
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 tabular-nums">
                      <span>
                        {attempts} {attempts === 1 ? 'attempt' : 'attempts'}
                      </span>
                      {typeof best === 'number' && (
                        <span className="font-mono font-medium text-slate-900">
                          Best {best}%
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                  <button
                    onClick={() => onStartQuiz(quiz.id)}
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-xl sm:rounded-lg hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
                  >
                    {attempts > 0 ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    {attempts > 0 ? 'Retry Test' : 'Start Test'}
                  </button>
                  <button
                    onClick={() => onOpenShare(quiz)}
                    title="Share quiz link"
                    aria-label={`Share ${quiz.title}`}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center p-2 rounded-xl sm:rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-[#1D4ED8] transition-colors"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setConfirmDeleteId(quiz.id)}
                    title="Delete quiz"
                    aria-label={`Delete ${quiz.title}`}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center p-2 rounded-xl sm:rounded-lg border border-slate-200 text-slate-500 hover:bg-red-50 hover:border-red-200 hover:text-red-700 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Inline delete confirmation modal (bottom sheet on mobile) */}
      {confirmDeleteId && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmDeleteId(null)}
        >
          <div
            className="max-w-sm w-full bg-white border-t sm:border border-slate-200 rounded-t-2xl sm:rounded-xl p-5 sm:p-6 pb-safe shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden flex justify-center -mt-2">
              <div className="w-10 h-1 rounded-full bg-slate-300" />
            </div>
            <h3 className="font-display text-lg font-semibold text-slate-900">
              Delete this CBT test?
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              The question bank and share link will stop working immediately. Past score records
              in your history will remain.
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                onClick={() => setConfirmDeleteId(null)}
                disabled={deleting}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="px-4 py-2 text-sm font-medium text-white bg-red-700 rounded-lg hover:bg-red-800 transition-colors disabled:opacity-60"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
