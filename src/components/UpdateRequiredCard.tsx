import { ArrowDownToLine, RefreshCw, Link2, Bell } from 'lucide-react';
import { AppReleaseConfig } from '../types/quiz';
import { APP_VERSION_CODE, APP_VERSION_NAME, isSafeHttpsUrl } from '../lib/appVersion';

interface UpdateRequiredBannerProps {
  release: AppReleaseConfig;
  onOpenNotifications: () => void;
}

export function UpdateRequiredBanner({
  release,
  onOpenNotifications,
}: UpdateRequiredBannerProps) {
  const hasApk = isSafeHttpsUrl(release.apkUrl);
  return (
    <div className="bg-amber-50 border-b border-amber-200 px-3.5 sm:px-6 lg:px-8 py-2.5">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
          <RefreshCw className="w-4 h-4 text-amber-800 shrink-0 mt-0.5 sm:mt-0" />
          <p className="text-xs sm:text-sm text-amber-950 leading-snug">
            <span className="font-semibold">
              Update required (v{release.versionName}):
            </span>{' '}
            Your app is on v{APP_VERSION_NAME}. Extra features are paused until you update —
            joining shared tests still works.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {hasApk ? (
            <a
              href={release.apkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              Download APK
            </a>
          ) : (
            <button
              type="button"
              onClick={onOpenNotifications}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-950 bg-white border border-amber-300 rounded-lg hover:bg-amber-100 transition-colors whitespace-nowrap"
            >
              <Bell className="w-3.5 h-3.5" />
              Check Notes
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface UpdateRequiredViewProps {
  release: AppReleaseConfig;
  featureName?: string;
  onOpenJoin: () => void;
  onOpenNotifications: () => void;
}

export function UpdateRequiredView({
  release,
  featureName,
  onOpenJoin,
  onOpenNotifications,
}: UpdateRequiredViewProps) {
  const hasApk = isSafeHttpsUrl(release.apkUrl);
  return (
    <div className="max-w-lg mx-auto px-4 py-10 sm:py-16">
      <div className="bg-white border border-amber-200 rounded-2xl p-6 sm:p-8 text-center space-y-5 shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center mx-auto">
          <ArrowDownToLine className="w-6 h-6" />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">
            Update Required
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            New Version Available: v{release.versionName}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {featureName
              ? `${featureName} and other extra features are paused until you install the latest version of TestForge by Hf.`
              : 'Extra features are paused until you install the latest version of TestForge by Hf.'}{' '}
            You can still join and attempt shared tests anytime.
          </p>
        </div>

        <div className="text-xs font-mono text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 flex items-center justify-between gap-2">
          <span>Installed: v{APP_VERSION_NAME} (#{APP_VERSION_CODE})</span>
          <span className="text-[#1D4ED8] font-semibold">
            Latest: v{release.versionName} (#{release.versionCode})
          </span>
        </div>

        {release.releaseNotes && (
          <div className="text-left bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              What&apos;s New
            </p>
            <p className="text-xs text-slate-700 whitespace-pre-wrap break-words leading-relaxed">
              {release.releaseNotes}
            </p>
          </div>
        )}

        <div className="flex flex-col gap-2.5 pt-1">
          {hasApk ? (
            <a
              href={release.apkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors"
            >
              <ArrowDownToLine className="w-4 h-4" />
              Download New APK (v{release.versionName})
            </a>
          ) : (
            <button
              type="button"
              onClick={onOpenNotifications}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors"
            >
              <Bell className="w-4 h-4" />
              Open Announcements &amp; Notifications
            </button>
          )}

          <button
            type="button"
            onClick={onOpenJoin}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#1D4ED8] bg-[#1D4ED8]/8 rounded-xl hover:bg-[#1D4ED8]/14 transition-colors"
          >
            <Link2 className="w-4 h-4" />
            Join Shared Test or Project
          </button>
        </div>
      </div>
    </div>
  );
}
