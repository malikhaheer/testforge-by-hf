import { useState, useRef, useEffect } from 'react';
import { User } from 'firebase/auth';
import { LogOut, ChevronDown, Link2, Menu, Sun, BookOpen, Moon, Headphones, Bell } from 'lucide-react';
import { AppView } from '../types/quiz';
import { AppTheme } from '../lib/theme';

interface HeaderProps {
  onNavigate: (view: AppView) => void;
  onOpenJoin: () => void;
  onOpenMenu: () => void;
  user: User | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  theme: AppTheme;
  onCycleTheme: () => void;
  soundPlaying: boolean;
  onOpenFocusSounds: () => void;
  unreadNotifications: number;
  onOpenNotifications: () => void;
}

export function Header({
  onNavigate,
  onOpenJoin,
  onOpenMenu,
  user,
  authLoading,
  onSignIn,
  onSignOut,
  theme,
  onCycleTheme,
  soundPlaying,
  onOpenFocusSounds,
  unreadNotifications,
  onOpenNotifications,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 pt-safe">
      <div className="max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-2 sm:gap-3">
        {/* Left: Side menu toggle (mobile/tablet) + full-size wordmark */}
        <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 shrink-0">
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Open side menu"
            className="lg:hidden w-8 h-8 sm:min-w-[42px] sm:min-h-[42px] -ml-1 flex items-center justify-center rounded-lg text-slate-700 hover:text-slate-900 hover:bg-slate-100 active:bg-slate-200 transition-colors shrink-0"
          >
            <Menu className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
          </button>
          <button
            onClick={() => onNavigate('studio')}
            className="lg:hidden font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 min-h-[44px] flex items-center gap-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] rounded"
          >
            <span>TestForge</span>
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 font-sans">
              by Hf
            </span>
          </button>
        </div>

        {/* Right: Notifications, Focus Sounds, Theme, Join Shared (sm+), Account / Sign in */}
        <div className="flex items-center gap-0.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label={
              unreadNotifications > 0
                ? `Notifications (${unreadNotifications} unread)`
                : 'Open notifications'
            }
            title="Notifications"
            className="relative w-7 h-7 sm:min-w-[40px] sm:min-h-[40px] inline-flex items-center justify-center rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors shrink-0"
          >
            <Bell className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            {unreadNotifications > 0 && (
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-red-600 ring-[1.5px] sm:ring-2 ring-white absolute top-1.5 right-1.5 sm:top-2 sm:right-2"
              />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenFocusSounds}
            aria-label={soundPlaying ? 'Focus sounds playing — open controls' : 'Open focus sounds'}
            title="Focus sounds"
            className={`w-7 h-7 sm:min-w-[40px] sm:min-h-[40px] inline-flex items-center justify-center rounded-lg transition-colors shrink-0 ${
              soundPlaying
                ? 'bg-[#1D4ED8]/10 text-[#1D4ED8]'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Headphones className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>

          <button
            type="button"
            onClick={onCycleTheme}
            aria-label={`Switch theme (current: ${theme})`}
            title={`Theme: ${theme}`}
            className="w-7 h-7 sm:min-w-[40px] sm:min-h-[40px] inline-flex items-center justify-center rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors shrink-0"
          >
            {theme === 'dark' ? (
              <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            ) : theme === 'paper' ? (
              <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            ) : (
              <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenJoin}
            className="hidden sm:inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] text-sm font-medium text-[#1D4ED8] bg-[#1D4ED8]/8 hover:bg-[#1D4ED8]/14 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Link2 className="w-4 h-4 shrink-0" />
            <span>Join Shared</span>
          </button>

          <div className="relative flex items-center" ref={menuRef}>
            {authLoading ? (
              <div className="h-7 w-7 sm:h-9 sm:w-20 rounded-lg bg-slate-100 animate-pulse" />
            ) : user ? (
              <>
                <button
                  onClick={() => setMenuOpen((prev) => !prev)}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  aria-label="Account menu"
                  className="inline-flex items-center gap-1 p-0.5 sm:px-2.5 sm:py-1.5 h-7 sm:min-h-[40px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#1D4ED8] text-white text-[10px] sm:text-xs font-semibold flex items-center justify-center shrink-0">
                    {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                  </span>
                  <span className="hidden sm:inline max-w-[110px] truncate">
                    {user.displayName || 'Account'}
                  </span>
                  <ChevronDown className="hidden sm:inline w-3.5 h-3.5 text-slate-500" />
                </button>
                {menuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full mt-2 w-56 rounded-xl bg-white border border-slate-200 shadow-lg py-2 z-40"
                  >
                    <div className="px-3.5 py-2 border-b border-slate-100">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {user.displayName || 'Signed in'}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {user.email || ''}
                      </p>
                    </div>
                    <button
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onSignOut();
                      }}
                      className="w-full flex items-center gap-2 px-3.5 py-2.5 text-sm text-red-700 hover:bg-red-50 transition-colors text-left"
                    >
                      <LogOut className="w-4 h-4" />
                      Sign out
                    </button>
                  </div>
                )}
              </>
            ) : (
              <button
                onClick={onSignIn}
                className="px-2 sm:px-3.5 h-7 sm:min-h-[40px] text-[11px] sm:text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
