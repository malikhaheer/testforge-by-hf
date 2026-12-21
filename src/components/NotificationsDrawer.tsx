import { useEffect } from 'react';
import {
  Bell,
  X,
  CheckCircle2,
  Megaphone,
  Info,
  CheckCheck,
  Trash2,
  Settings,
  ArrowDownToLine,
} from 'lucide-react';
import { AppNotificationItem, DeviceNotificationPermission } from '../lib/notifications';
import { isSafeHttpsUrl } from '../lib/appVersion';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  items: AppNotificationItem[];
  devicePermission: DeviceNotificationPermission;
  notificationsEnabled: boolean;
  onEnableNotifications: () => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
  onOpenSettings: () => void;
}

function formatTimeLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMin = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function NotificationsDrawer({
  open,
  onClose,
  items,
  devicePermission,
  notificationsEnabled,
  onEnableNotifications,
  onMarkAllRead,
  onClearAll,
  onOpenSettings,
}: NotificationsDrawerProps) {
  useEffect(() => {
    if (!open) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const unreadCount = items.filter((i) => !i.read).length;
  const needsPermission =
    devicePermission === 'default' || (devicePermission === 'granted' && !notificationsEnabled);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notifications-dialog-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[85vh] flex flex-col bg-white border-t sm:border border-slate-200 rounded-t-2xl sm:rounded-xl shadow-2xl overflow-hidden pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="sm:hidden w-10 h-1 bg-slate-300 rounded-full mx-auto mt-2.5 shrink-0"
        />

        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Bell className="w-4 h-4 text-[#1D4ED8] shrink-0" />
            <h2
              id="notifications-dialog-title"
              className="font-display text-base font-semibold text-slate-900 truncate"
            >
              Notifications
            </h2>
            {unreadCount > 0 && (
              <span className="text-xs font-mono font-semibold text-[#1D4ED8]">
                ({unreadCount})
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              aria-label="Notification settings"
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Permission banner */}
        {needsPermission && (
          <div className="px-5 py-3 bg-[#1D4ED8]/6 border-b border-[#1D4ED8]/15 flex items-center justify-between gap-3 shrink-0">
            <p className="text-xs text-slate-700 leading-snug">
              Enable mobile alerts for approvals and admin notes.
            </p>
            <button
              type="button"
              onClick={onEnableNotifications}
              className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] shrink-0 transition-colors"
            >
              Allow
            </button>
          </div>
        )}

        {devicePermission === 'denied' && (
          <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 shrink-0">
            Device notifications are blocked in your browser settings. You will still see all alerts
            right here in the app.
          </div>
        )}

        {/* List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {items.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-2">
              <Bell className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-700">No notifications yet</p>
              <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                You will be notified here and on your device when your permission is approved or
                when the admin posts a note.
              </p>
            </div>
          ) : (
            items.map((item) => {
              const Icon =
                item.kind === 'approval'
                  ? CheckCircle2
                  : item.kind === 'update'
                    ? ArrowDownToLine
                    : item.kind === 'announcement'
                      ? Megaphone
                      : Info;
              const iconColor =
                item.kind === 'approval'
                  ? 'text-emerald-700 bg-emerald-50'
                  : item.kind === 'update'
                    ? 'text-amber-800 bg-amber-50'
                    : item.kind === 'announcement'
                      ? 'text-[#1D4ED8] bg-[#1D4ED8]/10'
                      : 'text-slate-600 bg-slate-100';
              const safeActionUrl = isSafeHttpsUrl(item.actionUrl) ? item.actionUrl : '';

              return (
                <div
                  key={item.id}
                  className={`px-5 py-3.5 flex items-start gap-3 ${
                    item.read ? 'bg-white' : 'bg-[#1D4ED8]/[0.03]'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${iconColor}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={`text-sm leading-snug ${
                          item.read ? 'font-medium text-slate-800' : 'font-semibold text-slate-900'
                        }`}
                      >
                        {item.title}
                      </p>
                      <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                        {formatTimeLabel(item.createdAtIso)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 whitespace-pre-wrap break-words leading-relaxed">
                      {item.body}
                    </p>
                    {safeActionUrl && (
                      <a
                        href={safeActionUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors"
                      >
                        <ArrowDownToLine className="w-3.5 h-3.5" />
                        {item.actionLabel || 'Download APK'}
                      </a>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer actions */}
        {items.length > 0 && (
          <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={onMarkAllRead}
              disabled={unreadCount === 0}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg disabled:opacity-40 transition-colors"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Mark all read
            </button>
            <button
              type="button"
              onClick={onClearAll}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear all
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
