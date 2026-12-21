import { useEffect } from 'react';
import { User } from 'firebase/auth';
import {
  FilePlus2,
  FolderOpen,
  BookMarked,
  BarChart3,
  Link2,
  LogOut,
  X,
  Sun,
  BookOpen,
  Moon,
  Headphones,
  Lock,
  ShieldCheck,
  Settings,
} from 'lucide-react';
import { AppView } from '../types/quiz';
import { AppTheme, THEME_OPTIONS } from '../lib/theme';

interface SideMenuProps {
  open: boolean;
  onClose: () => void;
  currentView: AppView;
  onNavigate: (view: Exclude<AppView, 'exam' | 'results'>) => void;
  onOpenJoin: () => void;
  onOpenPermission: (featureLabel?: string) => void;
  hasFullAccess: boolean;
  isAdmin: boolean;
  user: User | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  counts: {
    projects: number;
    quizzes: number;
    attempts: number;
  };
  theme: AppTheme;
  onChangeTheme: (theme: AppTheme) => void;
  soundPlaying: boolean;
  soundLabel: string;
  onOpenFocusSounds: () => void;
}

const NAV_ITEMS: {
  id: Exclude<AppView, 'exam' | 'results'>;
  label: string;
  description: string;
  Icon: typeof FilePlus2;
}[] = [
  { id: 'studio', label: 'Studio', description: 'Quick CBT generator', Icon: FilePlus2 },
  { id: 'projects', label: 'Projects', description: 'Books & paper patterns', Icon: FolderOpen },
  { id: 'library', label: 'Library', description: 'Saved & shared tests', Icon: BookMarked },
  { id: 'records', label: 'Records', description: 'Scores & retries', Icon: BarChart3 },
];

export function SideMenu({
  open,
  onClose,
  currentView,
  onNavigate,
  onOpenJoin,
  onOpenPermission,
  hasFullAccess,
  isAdmin,
  user,
  authLoading,
  onSignIn,
  onSignOut,
  counts,
  theme,
  onChangeTheme,
  soundPlaying,
  soundLabel,
  onOpenFocusSounds,
}: SideMenuProps) {
  const activeTab =
    currentView === 'exam' || currentView === 'results' ? 'library' : currentView;

  useEffect(() => {
    if (!open) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  function countFor(id: Exclude<AppView, 'exam' | 'results'>): number | null {
    if (!user) return id === 'records' && counts.attempts > 0 ? counts.attempts : null;
    if (id === 'projects' && counts.projects > 0) return counts.projects;
    if (id === 'library' && counts.quizzes > 0) return counts.quizzes;
    if (id === 'records' && counts.attempts > 0) return counts.attempts;
    return null;
  }

  function handleSelectView(id: Exclude<AppView, 'exam' | 'results'>) {
    onNavigate(id);
    onClose();
  }

  function handleJoinClick() {
    onClose();
    onOpenJoin();
  }

  const menuContent = (showClose: boolean) => (
    <div className="flex flex-col h-full bg-white">
      {/* Brand header */}
      <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 pt-safe box-content">
        <button
          type="button"
          onClick={() => handleSelectView('studio')}
          className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] rounded flex items-baseline gap-1"
        >
          <span>TestForge</span>
          <span className="text-xs font-medium text-slate-500 font-sans">by Hf</span>
        </button>
        {showClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close side menu"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Navigation items */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Workspace
          </p>
          {NAV_ITEMS.map(({ id, label, description, Icon }) => {
            const isActive = activeTab === id;
            const count = countFor(id);

            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectView(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full min-h-[46px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                  isActive
                    ? 'bg-[#1D4ED8]/8 text-[#1D4ED8]'
                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className="w-5 h-5 shrink-0"
                  strokeWidth={isActive ? 2.2 : 1.8}
                />
                <span className="flex-1 min-w-0">
                  <span
                    className={`block text-sm leading-tight ${
                      isActive ? 'font-semibold' : 'font-medium'
                    }`}
                  >
                    {label}
                  </span>
                  <span className="block text-[11px] text-slate-400 truncate mt-0.5">
                    {description}
                  </span>
                </span>
                {!hasFullAccess ? (
                  <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                ) : (
                  count !== null && (
                    <span className="text-xs font-mono text-slate-400 tabular-nums shrink-0">
                      {count}
                    </span>
                  )
                )}
              </button>
            );
          })}

          {isAdmin && (
            <button
              type="button"
              onClick={() => handleSelectView('approvals')}
              aria-current={activeTab === 'approvals' ? 'page' : undefined}
              className={`w-full min-h-[46px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                activeTab === 'approvals'
                  ? 'bg-[#1D4ED8]/8 text-[#1D4ED8]'
                  : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <ShieldCheck
                className="w-5 h-5 shrink-0"
                strokeWidth={activeTab === 'approvals' ? 2.2 : 1.8}
              />
              <span className="flex-1 min-w-0">
                <span
                  className={`block text-sm leading-tight ${
                    activeTab === 'approvals' ? 'font-semibold' : 'font-medium'
                  }`}
                >
                  Approvals
                </span>
                <span className="block text-[11px] text-slate-400 truncate mt-0.5">
                  Manage user access
                </span>
              </span>
            </button>
          )}
        </div>

        <div className="pt-4 border-t border-slate-100 space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Shared &amp; Tools
          </p>
          <button
            type="button"
            onClick={handleJoinClick}
            className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-[#1D4ED8] bg-[#1D4ED8]/6 hover:bg-[#1D4ED8]/12 transition-colors"
          >
            <Link2 className="w-4 h-4 shrink-0" />
            <span className="text-sm font-medium whitespace-nowrap">Join Test or Project</span>
          </button>

          {!hasFullAccess && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPermission('Full Studio Access');
              }}
              className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-amber-800 bg-amber-50 hover:bg-amber-100 transition-colors"
            >
              <Lock className="w-4 h-4 shrink-0" />
              <span className="text-sm font-medium whitespace-nowrap">Ask Permission</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenFocusSounds();
            }}
            className={`w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
              soundPlaying
                ? 'bg-[#1D4ED8]/8 text-[#1D4ED8]'
                : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Headphones className="w-4 h-4 shrink-0" />
            <span className="flex-1 min-w-0 text-sm font-medium truncate">Focus Sounds</span>
            <span className="text-[11px] font-medium text-slate-500 shrink-0">
              {soundPlaying ? soundLabel : 'Off'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectView('settings')}
            aria-current={activeTab === 'settings' ? 'page' : undefined}
            className={`w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
              activeTab === 'settings'
                ? 'bg-[#1D4ED8]/8 text-[#1D4ED8]'
                : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span className="flex-1 min-w-0 text-sm font-medium truncate">Settings</span>
          </button>
        </div>

        <div className="pt-4 border-t border-slate-100 space-y-2">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Appearance
          </p>
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl">
            {THEME_OPTIONS.map((opt) => {
              const active = theme === opt.id;
              const Icon = opt.id === 'light' ? Sun : opt.id === 'paper' ? BookOpen : Moon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeTheme(opt.id)}
                  aria-pressed={active}
                  className={`min-h-[38px] flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Account footer */}
      <div className="p-3 border-t border-slate-200 pb-safe shrink-0">
        {authLoading ? (
          <div className="h-12 rounded-xl bg-slate-100 animate-pulse" />
        ) : user ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200/80">
              <span className="w-8 h-8 rounded-full bg-[#1D4ED8] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-900 truncate">
                  {user.displayName || 'Account'}
                </p>
                <p className="text-[11px] text-slate-500 truncate">{user.email || ''}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onSignOut();
              }}
              className="w-full min-h-[40px] flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-red-700 hover:bg-red-50 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              onClose();
              onSignIn();
            }}
            className="w-full min-h-[44px] flex items-center justify-center px-3.5 py-2.5 rounded-xl text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] transition-colors"
          >
            Sign in with Google
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Persistent Left Sidebar (Desktop lg+) */}
      <aside
        aria-label="Side menu"
        className="hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 lg:w-60 border-r border-slate-200 bg-white z-30"
      >
        {menuContent(false)}
      </aside>

      {/* Slide-Over Side Drawer (Mobile & Tablet < lg) */}
      <div
        className={`lg:hidden fixed inset-0 z-50 transition-opacity duration-200 ${
          open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden={!open}
      >
        <div
          className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px]"
          onClick={onClose}
        />
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Side navigation menu"
          className={`relative h-full w-72 max-w-[82vw] border-r border-slate-200 shadow-2xl transition-transform duration-200 ease-out ${
            open ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {menuContent(true)}
        </aside>
      </div>
    </>
  );
}
