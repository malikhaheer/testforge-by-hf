import { useState } from 'react';
import {
  X,
  Copy,
  Check,
  Globe,
  Lock,
  Share2,
  FolderOpen,
} from 'lucide-react';
import { ProjectMeta } from '../types/quiz';
import { buildProjectShareUrl } from '../lib/validation';

interface ShareProjectModalProps {
  project: ProjectMeta | null;
  onClose: () => void;
  onToggleShare: (projectId: string, isShared: boolean) => Promise<void>;
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}

export function ShareProjectModal({
  project,
  onClose,
  onToggleShare,
  onNotify,
}: ShareProjectModalProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [toggling, setToggling] = useState(false);

  if (!project) return null;

  const shareUrl = buildProjectShareUrl(project.id);
  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      onNotify('success', 'Project share link copied.');
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      onNotify('error', 'Could not copy automatically. Please copy the link manually.');
    }
  }

  async function handleCopyCode() {
    try {
      await navigator.clipboard.writeText(project!.id);
      setCopiedCode(true);
      onNotify('success', 'Project code copied.');
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      onNotify('error', 'Could not copy code automatically.');
    }
  }

  async function handleNativeShare() {
    if (!project || !canNativeShare) return;
    try {
      await navigator.share({
        title: `${project.name} — TestForge by Hf`,
        text: `Open this shared ${project.subject} project on TestForge by Hf to study chapters and generate CBT tests (Code: ${project.id}).`,
        url: shareUrl,
      });
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        handleCopyLink();
      }
    }
  }

  async function handleToggle() {
    if (!project) return;
    setToggling(true);
    try {
      await onToggleShare(project.id, !project.isShared);
    } finally {
      setToggling(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-project-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white border-t sm:border border-slate-200 rounded-t-2xl sm:rounded-xl p-5 sm:p-6 pb-safe shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="sm:hidden w-10 h-1 bg-slate-300 rounded-full mx-auto -mt-1"
        />

        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="share-project-modal-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Share Subject Project
            </h2>
            <p className="text-sm text-slate-600 truncate mt-0.5">{project.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share project dialog"
            className="p-2 -mr-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Public toggle */}
        <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
          <div className="flex items-start gap-3 min-w-0">
            {project.isShared ? (
              <Globe className="w-5 h-5 text-emerald-700 mt-0.5 shrink-0" />
            ) : (
              <Lock className="w-5 h-5 text-slate-500 mt-0.5 shrink-0" />
            )}
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">
                {project.isShared ? 'Public sharing enabled' : 'Project is private'}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                {project.isShared
                  ? 'Anyone with this link or code can browse indexed chapters, generate tests, or save a copy.'
                  : 'Turn on sharing so classmates or students can open this project.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={toggling}
            onClick={handleToggle}
            className={`px-3.5 py-2 min-h-[40px] text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              project.isShared
                ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                : 'bg-[#1D4ED8] border-[#1D4ED8] text-white hover:bg-[#1E40AF]'
            } disabled:opacity-60`}
          >
            {toggling ? 'Saving...' : project.isShared ? 'Set Private' : 'Enable'}
          </button>
        </div>

        {/* Share URL */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-700">Shareable Project Link</label>
          <div className="flex items-stretch gap-2">
            <input
              type="text"
              readOnly
              value={shareUrl}
              aria-label="Shareable project URL"
              className="flex-1 min-w-0 px-3 py-2.5 text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none"
            />
            <button
              type="button"
              onClick={handleCopyLink}
              disabled={!project.isShared}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors whitespace-nowrap disabled:opacity-50"
            >
              {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedLink ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>

        {/* Project Code */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
              Project Code
            </p>
            <p className="font-mono text-sm font-semibold text-slate-900 truncate mt-0.5 select-all">
              {project.id}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyCode}
            disabled={!project.isShared}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors disabled:opacity-50 shrink-0"
          >
            {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedCode ? 'Copied' : 'Copy Code'}
          </button>
        </div>

        {/* Footer actions */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="tabular-nums">
              {project.materialCount} {project.materialCount === 1 ? 'material' : 'materials'} ·{' '}
              {project.defaultSingleCount} single / {project.defaultMultiCount} multi
            </span>
          </div>

          <div className="flex items-center gap-2">
            {canNativeShare && project.isShared && (
              <button
                type="button"
                onClick={handleNativeShare}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-sm font-medium text-[#1D4ED8] bg-[#1D4ED8]/8 rounded-xl hover:bg-[#1D4ED8]/14 transition-colors"
              >
                <Share2 className="w-4 h-4" />
                Share App
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none px-4 py-2.5 min-h-[44px] text-sm font-medium text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
