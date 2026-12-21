import { Bell, X } from 'lucide-react';

interface NotificationPromptBannerProps {
  open: boolean;
  onAllow: () => void;
  onDismiss: () => void;
}

export function NotificationPromptBanner({
  open,
  onAllow,
  onDismiss,
}: NotificationPromptBannerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-x-0 bottom-20 lg:bottom-6 z-40 px-3.5 sm:px-6 pointer-events-none flex justify-center lg:justify-end"
      role="region"
      aria-label="Enable notifications prompt"
    >
      <div className="pointer-events-auto w-full max-w-sm bg-white border border-slate-200 rounded-2xl p-4 shadow-xl space-y-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#1D4ED8]/10 text-[#1D4ED8] flex items-center justify-center shrink-0 mt-0.5">
            <Bell className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Allow Notifications?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed mt-0.5">
              Get instant mobile alerts when your permission request is approved or when the admin
              shares a note with everyone.
            </p>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification prompt"
            className="min-w-[34px] min-h-[34px] -mt-1 -mr-1 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onDismiss}
            className="min-h-[40px] px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors"
          >
            Not Now
          </button>
          <button
            type="button"
            onClick={onAllow}
            className="min-h-[40px] px-3 py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors"
          >
            Allow
          </button>
        </div>
      </div>
    </div>
  );
}
