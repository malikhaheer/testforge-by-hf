import { useState } from 'react';
import {
  X,
  Copy,
  Check,
  Globe,
  Lock,
  ExternalLink,
  Share2,
  Hash,
} from 'lucide-react';
import { QuizMeta } from '../types/quiz';
import { buildShareUrl } from '../lib/validation';

interface ShareModalProps {
  quiz: QuizMeta | null;
  onClose: () => void;
  onToggleShare: (quizId: string, isShared: boolean) => Promise<void>;
  onOpenPreview: (quizId: string) => void;
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}

export function ShareModal({
  quiz,
  onClose,
  onToggleShare,
  onOpenPreview,
  onNotify,
}: ShareModalProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [updating, setUpdating] = useState(false);

  if (!quiz) return null;

  const shareUrl = buildShareUrl(quiz.id);
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      onNotify('success', 'Shareable quiz link copied.');
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      onNotify('error', 'Could not copy automatically. Select and copy the link manually.');
    }
  }

  async function handleCopyCode() {
    if (!quiz) return;
    try {
      await navigator.clipboard.writeText(quiz.id);
      setCopiedCode(true);
      onNotify('success', 'Test code copied. Others can paste it in Join Test.');
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      onNotify('error', 'Could not copy code automatically.');
    }
  }

  async function handleNativeShare() {
    if (!quiz || !canNativeShare) return;
    try {
      await navigator.share({
        title: quiz.title,
        text: `Attempt this timed CBT test on TestForge by Hf (${quiz.questionCount} MCQs · ${quiz.durationMinutes} min). Code: ${quiz.id}`,
        url: shareUrl,
      });
    } catch (err) {
      // Ignore user cancellation
      if ((err as { name?: string })?.name !== 'AbortError') {
        handleCopyLink();
      }
    }
  }

  async function handleToggle() {
    if (!quiz) return;
    setUpdating(true);
    try {
      await onToggleShare(quiz.id, !quiz.isShared);
    } finally {
      setUpdating(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white border-t sm:border border-slate-200 rounded-t-2xl sm:rounded-xl p-5 sm:p-6 pb-safe shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="sm:hidden w-10 h-1 bg-slate-300 rounded-full mx-auto -mt-1"
        />

        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="share-modal-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Share CBT Quiz
            </h2>
            <p className="text-sm text-slate-600 mt-0.5 line-clamp-1">{quiz.title}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close share dialog"
            className="p-2 -mr-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 py-3.5 px-4 rounded-xl bg-slate-50 border border-slate-200">
          <div className="flex items-start gap-2.5 min-w-0">
            {quiz.isShared ? (
              <Globe className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
            ) : (
              <Lock className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
            )}
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">
                {quiz.isShared ? 'Public sharing enabled' : 'Private draft'}
              </p>
              <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                {quiz.isShared
                  ? 'Other users can open this link or code to attempt the test.'
                  : 'Enable sharing so others can take this test for preparation.'}
              </p>
            </div>
          </div>
          <button
            onClick={handleToggle}
            disabled={updating}
            className={`px-3 py-2 min-h-[40px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              quiz.isShared
                ? 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                : 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
            }`}
          >
            {updating ? 'Saving...' : quiz.isShared ? 'Make Private' : 'Enable'}
          </button>
        </div>

        {/* Direct Link */}
        <div className="space-y-1.5">
          <label
            htmlFor="share-link-input"
            className="block text-xs font-medium text-slate-700"
          >
            Shareable link
          </label>
          <div className="flex items-stretch gap-2">
            <input
              id="share-link-input"
              type="text"
              readOnly
              value={shareUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="flex-1 min-w-0 px-3 py-2.5 text-xs font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30"
            />
            <button
              onClick={handleCopyLink}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
            >
              {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedLink ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>

        {/* Short Test Code for Join Test */}
        <div className="space-y-1.5">
          <label
            htmlFor="share-code-input"
            className="block text-xs font-medium text-slate-700"
          >
            Test code (paste in Join Test)
          </label>
          <div className="flex items-stretch gap-2">
            <div className="relative flex-1 min-w-0">
              <Hash className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="share-code-input"
                type="text"
                readOnly
                value={quiz.id}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full pl-8 pr-3 py-2.5 text-xs font-mono font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none"
              />
            </div>
            <button
              onClick={handleCopyCode}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] text-sm font-medium text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              {copiedCode ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
              {copiedCode ? 'Copied' : 'Code'}
            </button>
          </div>
        </div>

        {canNativeShare && quiz.isShared && (
          <button
            type="button"
            onClick={handleNativeShare}
            className="w-full inline-flex items-center justify-center gap-2 py-3 text-sm font-semibold text-[#1D4ED8] bg-[#1D4ED8]/8 hover:bg-[#1D4ED8]/14 rounded-xl transition-colors"
          >
            <Share2 className="w-4 h-4" />
            Share via WhatsApp, Messages, or Apps
          </button>
        )}

        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
          <button
            onClick={() => {
              onClose();
              onOpenPreview(quiz.id);
            }}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1D4ED8] hover:text-[#1E40AF] py-2"
          >
            <ExternalLink className="w-4 h-4" />
            Preview test
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
