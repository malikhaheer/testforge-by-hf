import { useState, FormEvent } from 'react';
import { X, Link2, ArrowRight, AlertCircle, Loader2 } from 'lucide-react';
import { extractShareTargetFromInput } from '../lib/validation';

interface JoinTestModalProps {
  open: boolean;
  loading: boolean;
  onClose: () => void;
  onJoinQuiz: (quizId: string) => Promise<string | null>;
  onJoinProject: (projectId: string) => Promise<string | null>;
}

export function JoinTestModal({
  open,
  loading,
  onClose,
  onJoinQuiz,
  onJoinProject,
}: JoinTestModalProps) {
  const [inputValue, setInputValue] = useState('');
  const [error, setError] = useState('');

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    const target = extractShareTargetFromInput(inputValue);
    if (!target) {
      setError('Paste a valid test or project link/code (e.g., qz_... or prj_...).');
      return;
    }

    const errMsg =
      target.kind === 'project'
        ? await onJoinProject(target.id)
        : await onJoinQuiz(target.id);
    if (errMsg) {
      setError(errMsg);
    } else {
      setInputValue('');
      setError('');
      onClose();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="join-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white border-t sm:border border-slate-200 rounded-t-2xl sm:rounded-xl p-5 sm:p-6 pb-safe shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="sm:hidden w-10 h-1 bg-slate-300 rounded-full mx-auto -mt-1"
        />

        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="join-modal-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Open Shared Test or Project
            </h2>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Paste a shared link or enter a test code (<span className="font-mono">qz_...</span>)
              or project code (<span className="font-mono">prj_...</span>).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close join dialog"
            className="p-2 -mr-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="join-quiz-input"
              className="block text-xs font-medium text-slate-700"
            >
              Shared Link or Code
            </label>
            <div className="relative">
              <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="join-quiz-input"
                type="text"
                autoFocus
                value={inputValue}
                onChange={(e) => {
                  setInputValue(e.target.value);
                  if (error) setError('');
                }}
                placeholder="qz_... / prj_... or shared URL"
                className="w-full pl-9 pr-3 py-3 text-sm font-mono text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
              />
            </div>
            {error && (
              <p className="text-xs text-red-700 flex items-start gap-1.5 pt-1">
                <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span>{error}</span>
              </p>
            )}
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none px-4 py-3 sm:py-2.5 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !inputValue.trim()}
              className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 sm:py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Opening...
                </>
              ) : (
                <>
                  {inputValue.includes('prj_') || inputValue.includes('project=')
                    ? 'Open Project'
                    : 'Open Test'}
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
