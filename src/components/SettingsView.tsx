import { User } from 'firebase/auth';
import {
  Bell,
  BellOff,
  Sun,
  BookOpen,
  Moon,
  Headphones,
  Play,
  Square,
  Volume2,
  ShieldCheck,
  Lock,
  LogOut,
  Megaphone,
  Send,
  CheckCircle2,
  Download,
  ArrowDownToLine,
} from 'lucide-react';
import { AdminNoteRecord, AppReleaseConfig } from '../types/quiz';
import { AppTheme, THEME_OPTIONS } from '../lib/theme';
import { FOCUS_SOUND_OPTIONS, FocusSoundId } from '../lib/focusAudio';
import { DeviceNotificationPermission } from '../lib/notifications';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { APP_VERSION_CODE, APP_VERSION_NAME, isSafeHttpsUrl } from '../lib/appVersion';

interface SettingsViewProps {
  theme: AppTheme;
  onChangeTheme: (theme: AppTheme) => void;
  devicePermission: DeviceNotificationPermission;
  notificationsEnabled: boolean;
  onToggleNotificationsEnabled: (enabled: boolean) => void;
  onRequestNotificationPermission: () => void;
  onSendTestNotification: () => void;
  soundPlaying: boolean;
  soundId: FocusSoundId;
  soundVolume: number;
  onToggleSound: () => void;
  onSelectSound: (id: FocusSoundId) => void;
  onChangeVolume: (vol: number) => void;
  user: User | null;
  hasFullAccess: boolean;
  isAdmin: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onRequestPermission: (featureLabel?: string) => void;
  onOpenApprovals: () => void;
  adminNotes: AdminNoteRecord[];
  releaseConfig: AppReleaseConfig;
}

export function SettingsView({
  theme,
  onChangeTheme,
  devicePermission,
  notificationsEnabled,
  onToggleNotificationsEnabled,
  onRequestNotificationPermission,
  onSendTestNotification,
  soundPlaying,
  soundId,
  soundVolume,
  onToggleSound,
  onSelectSound,
  onChangeVolume,
  user,
  hasFullAccess,
  isAdmin,
  onSignIn,
  onSignOut,
  onRequestPermission,
  onOpenApprovals,
  adminNotes,
  releaseConfig,
}: SettingsViewProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const permissionText =
    devicePermission === 'granted'
      ? notificationsEnabled
        ? 'Allowed & Active'
        : 'Paused in App'
      : devicePermission === 'denied'
        ? 'Blocked in Settings'
        : devicePermission === 'unsupported'
          ? 'Not Supported on This Device'
          : 'Not Enabled Yet';

  return (
    <div className="max-w-3xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-8 lg:py-10 space-y-6">
      <div className="pb-4 sm:pb-5 border-b border-slate-200 space-y-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">Settings</h1>
          <span className="text-xs font-mono text-slate-500">
            v{APP_VERSION_NAME} (Build #{APP_VERSION_CODE})
          </span>
        </div>
        <p className="text-sm text-slate-600">
          Manage notifications, theme, focus audio, account access, and admin notes for TestForge
          by Hf.
        </p>
        {releaseConfig.versionCode > APP_VERSION_CODE && isSafeHttpsUrl(releaseConfig.apkUrl) && (
          <div className="pt-2">
            <a
              href={releaseConfig.apkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              Download New Version (v{releaseConfig.versionName})
            </a>
          </div>
        )}
      </div>

      {/* Install App (Mobile / Desktop) */}
      {!isInstalled && (isInstallable || isIOS) && (
        <section className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-[#1D4ED8]/10 text-[#1D4ED8] flex items-center justify-center shrink-0">
              <Download className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Install TestForge by Hf
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                {isInstallable
                  ? 'Add TestForge by Hf to your home screen for full-screen mobile access.'
                  : 'In Safari, tap Share and choose "Add to Home Screen" to install.'}
              </p>
            </div>
          </div>
          {isInstallable && (
            <button
              type="button"
              onClick={() => install()}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors shrink-0"
            >
              <Download className="w-4 h-4" />
              Install App
            </button>
          )}
        </section>
      )}

      {/* Notifications */}
      <section className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#1D4ED8]/10 text-[#1D4ED8] flex items-center justify-center shrink-0">
              {notificationsEnabled && devicePermission === 'granted' ? (
                <Bell className="w-5 h-5" />
              ) : (
                <BellOff className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Notifications
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Get notified when your access is approved or when the admin shares a note.
              </p>
            </div>
          </div>
          <span
            className={`text-xs font-medium shrink-0 ${
              devicePermission === 'granted' && notificationsEnabled
                ? 'text-emerald-700'
                : devicePermission === 'denied'
                  ? 'text-red-700'
                  : 'text-slate-500'
            }`}
          >
            {permissionText}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {devicePermission === 'default' && (
            <button
              type="button"
              onClick={onRequestNotificationPermission}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors"
            >
              <Bell className="w-4 h-4" />
              Allow Mobile Notifications
            </button>
          )}

          {devicePermission === 'granted' && (
            <>
              <button
                type="button"
                onClick={() => onToggleNotificationsEnabled(!notificationsEnabled)}
                className={`min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl border transition-colors ${
                  notificationsEnabled
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                    : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                }`}
              >
                {notificationsEnabled ? 'Alerts On' : 'Turn Alerts On'}
              </button>

              {notificationsEnabled && (
                <button
                  type="button"
                  onClick={onSendTestNotification}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send Test Notification
                </button>
              )}
            </>
          )}

          {devicePermission === 'denied' && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5 leading-relaxed">
              Notifications are blocked in your browser or app settings. To re-enable them, open
              your device or browser settings for TestForge by Hf and switch Notifications to Allow.
            </p>
          )}
        </div>
      </section>

      {/* Appearance / Theme */}
      <section className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">Appearance</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Choose the reading surface that feels most comfortable for long study sessions.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {THEME_OPTIONS.map((opt) => {
            const active = theme === opt.id;
            const Icon = opt.id === 'light' ? Sun : opt.id === 'paper' ? BookOpen : Moon;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeTheme(opt.id)}
                aria-pressed={active}
                className={`min-h-[56px] flex flex-col items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#1D4ED8]/8 border-[#1D4ED8] text-[#1D4ED8]'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Focus Sounds */}
      <section className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#1D4ED8]/10 text-[#1D4ED8] flex items-center justify-center shrink-0">
              <Headphones className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">Focus Sounds</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Slow ambient background sounds while preparing or taking tests.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleSound}
            className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl transition-colors shrink-0 ${
              soundPlaying
                ? 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
                : 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
            }`}
          >
            {soundPlaying ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                Play
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {FOCUS_SOUND_OPTIONS.map((opt) => {
            const active = soundId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelectSound(opt.id)}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#1D4ED8]/8 border-[#1D4ED8] text-[#1D4ED8]'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 pt-1">
          <Volume2 className="w-4 h-4 text-slate-500 shrink-0" />
          <input
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={soundVolume}
            onChange={(e) => onChangeVolume(Number(e.target.value))}
            aria-label="Focus sound volume"
            className="flex-1 accent-[#1D4ED8]"
          />
          <span className="text-xs font-mono text-slate-500 w-9 text-right tabular-nums">
            {Math.round(soundVolume * 100)}%
          </span>
        </div>
      </section>

      {/* Account & Access */}
      <section className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Account &amp; Access
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              TestForge by Hf is completely free — no payment is required.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
              isAdmin
                ? 'text-[#1D4ED8]'
                : hasFullAccess
                  ? 'text-emerald-700'
                  : 'text-amber-700'
            }`}
          >
            {isAdmin ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5" />
                Admin
              </>
            ) : hasFullAccess ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                Approved
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" />
                Join-Only
              </>
            )}
          </span>
        </div>

        {user ? (
          <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <span className="w-9 h-9 rounded-full bg-[#1D4ED8] text-white text-sm font-semibold flex items-center justify-center shrink-0">
              {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 truncate">
                {user.displayName || 'Account'}
              </p>
              <p className="text-xs font-mono text-slate-500 truncate">{user.email || ''}</p>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-600 leading-relaxed">
            Sign in with Google to sync your saved projects, test history, and approved access.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          {!user && (
            <button
              type="button"
              onClick={onSignIn}
              className="min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors"
            >
              Sign in with Google
            </button>
          )}
          {!hasFullAccess && (
            <button
              type="button"
              onClick={() => onRequestPermission('Full Studio Access')}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-xl hover:bg-amber-100 transition-colors"
            >
              <Lock className="w-4 h-4" />
              Ask Permission
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenApprovals}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              Open Approvals &amp; Admin Notes
            </button>
          )}
          {user && (
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-red-700 bg-white border border-red-200 rounded-xl hover:bg-red-50 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
          )}
        </div>
      </section>

      {/* Admin Broadcast Notes */}
      <section className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <Megaphone className="w-4 h-4 text-[#1D4ED8]" />
          <h2 className="font-display text-base font-semibold text-slate-900">
            Notes from Admin ({adminNotes.length})
          </h2>
        </div>

        {adminNotes.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-slate-500">
            No announcements from the admin yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {adminNotes.map((note) => {
              const safeApk = isSafeHttpsUrl(note.apkUrl) ? note.apkUrl : '';
              return (
                <div key={note.id} className="px-5 py-4 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">
                      {note.title}
                      {note.versionName ? (
                        <span className="ml-2 text-[11px] font-mono font-medium text-[#1D4ED8]">
                          v{note.versionName}
                        </span>
                      ) : null}
                    </p>
                    {note.createdAt && (
                      <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                        {note.createdAt.toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 whitespace-pre-wrap break-words leading-relaxed">
                    {note.message}
                  </p>
                  {safeApk && (
                    <a
                      href={safeApk}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors"
                    >
                      <ArrowDownToLine className="w-3.5 h-3.5" />
                      Download APK{note.versionName ? ` (v${note.versionName})` : ''}
                    </a>
                  )}
                  <p className="text-[11px] text-slate-400">— {note.authorName}</p>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
