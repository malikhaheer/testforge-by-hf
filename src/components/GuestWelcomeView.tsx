import { useState, FormEvent } from 'react';
import {
  Link2,
  ArrowRight,
  Lock,
  FilePlus2,
  FolderOpen,
  BookMarked,
  BarChart3,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { extractShareTargetFromInput } from '../lib/validation';

interface GuestWelcomeViewProps {
  loadingJoin: boolean;
  isSignedIn: boolean;
  userEmail: string | null;
  onJoinQuiz: (quizId: string) => Promise<string | null>;
  onJoinProject: (projectId: string) => Promise<string | null>;
  onRequestPermission: (featureLabel?: string) => void;
  onSignIn: () => void;
}

export function GuestWelcomeView({
  loadingJoin,
  isSignedIn,
  userEmail,
  onJoinQuiz,
  onJoinProject,
  onRequestPermission,
  onSignIn,
}: GuestWelcomeViewProps) {
  const [inputValue, setInputValue] = useState('');
  const [error, setError] = useState('');

  async function handleJoinSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    const target = extractShareTargetFromInput(inputValue);
    if (!target) {
      setError('Paste a valid shared link or code (e.g., qz_... or prj_...).');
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
    }
  }

  const lockedFeatures = [
    { label: 'Studio', desc: 'Generate timed CBT tests from PDFs', Icon: FilePlus2 },
    { label: 'Projects', desc: 'Save books, papers & patterns', Icon: FolderOpen },
    { label: 'Library', desc: 'Manage & share your tests', Icon: BookMarked },
    { label: 'Records', desc: 'Track attempts & smart retries', Icon: BarChart3 },
  ];

  return (
    <div className="max-w-3xl mx-auto px-3.5 sm:px-6 lg:px-8 py-6 sm:py-12 space-y-6">
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-8 space-y-5">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
            TestForge by Hf
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 leading-tight">
            Join a Shared CBT Test
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed max-w-xl">
            Paste a link or code someone shared with you to attempt a test right away — no
            permission needed.
          </p>
        </div>

        <form onSubmit={handleJoinSubmit} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Link2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={inputValue}
                onChange={(e) => {
                  setInputValue(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Paste test/project link or code (qz_...)"
                className="w-full min-h-[48px] pl-10 pr-3.5 py-2.5 text-sm font-mono text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
              />
            </div>
            <button
              type="submit"
              disabled={loadingJoin || !inputValue.trim()}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {loadingJoin ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Opening...
                </>
              ) : (
                <>
                  {inputValue.includes('prj_') || inputValue.includes('project=')
                    ? 'Open Project'
                    : 'Start Test'}
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
          {error && (
            <p className="text-xs text-red-700 flex items-start gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>{error}</span>
            </p>
          )}
        </form>
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-slate-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-slate-500" />
              Full Studio Features
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              {isSignedIn && userEmail
                ? `Signed in as ${userEmail}. Ask permission from the developer to unlock creating tests, projects, and saved records.`
                : 'Ask permission from the developer first to unlock creating your own tests, projects, and saved records.'}{' '}
              <span className="font-medium text-emerald-700">
                Completely free — no payment required.
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => onRequestPermission('Full Studio Access')}
            className="min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
          >
            Ask Permission
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {lockedFeatures.map(({ label, desc, Icon }) => (
            <button
              key={label}
              type="button"
              onClick={() => onRequestPermission(label)}
              className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-left hover:border-[#1D4ED8]/40 transition-colors space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <Icon className="w-4 h-4 text-slate-500" />
                <Lock className="w-3 h-3 text-slate-400" />
              </div>
              <p className="text-xs font-semibold text-slate-900">{label}</p>
              <p className="text-[11px] text-slate-500 leading-snug">{desc}</p>
            </button>
          ))}
        </div>

        {!isSignedIn && (
          <div className="pt-2 border-t border-slate-100 text-center">
            <button
              type="button"
              onClick={onSignIn}
              className="text-xs font-medium text-[#1D4ED8] hover:underline min-h-[36px]"
            >
              Already approved? Sign in with Google
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
