import { useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info';
  text: string;
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, 4200);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  const styles =
    toast.tone === 'success'
      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
      : toast.tone === 'error'
        ? 'bg-red-50 border-red-200 text-red-900'
        : 'bg-slate-900 border-slate-800 text-white';

  const Icon =
    toast.tone === 'success'
      ? CheckCircle2
      : toast.tone === 'error'
        ? AlertCircle
        : Info;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-6 left-3.5 right-3.5 sm:left-auto sm:right-5 z-50 sm:w-full sm:max-w-sm pb-safe"
    >
      <div
        className={`flex items-start gap-3 px-4 py-3 rounded-xl border shadow-sm ${styles}`}
      >
        <Icon className="w-4 h-4 mt-0.5 shrink-0" />
        <p className="text-sm font-medium leading-snug flex-1">{toast.text}</p>
        <button
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="opacity-70 hover:opacity-100 transition-opacity shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
