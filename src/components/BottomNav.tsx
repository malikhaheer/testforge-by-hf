import { FilePlus2, FolderOpen, BookMarked, BarChart3, Settings, Lock } from 'lucide-react';
import { AppView } from '../types/quiz';

interface BottomNavProps {
  currentView: AppView;
  locked?: boolean;
  onNavigate: (view: Exclude<AppView, 'exam' | 'results'>) => void;
}

const TABS: {
  id: Exclude<AppView, 'exam' | 'results'>;
  label: string;
  Icon: typeof FilePlus2;
  alwaysOpen?: boolean;
}[] = [
  { id: 'studio', label: 'Studio', Icon: FilePlus2 },
  { id: 'projects', label: 'Projects', Icon: FolderOpen },
  { id: 'library', label: 'Library', Icon: BookMarked },
  { id: 'records', label: 'Records', Icon: BarChart3 },
  { id: 'settings', label: 'Settings', Icon: Settings, alwaysOpen: true },
];

export function BottomNav({ currentView, locked = false, onNavigate }: BottomNavProps) {
  const activeTab =
    currentView === 'exam' || currentView === 'results' ? 'library' : currentView;

  return (
    <nav
      aria-label="Primary navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
    >
      <div className="max-w-xl mx-auto grid grid-cols-5 h-16">
        {TABS.map(({ id, label, Icon, alwaysOpen }) => {
          const isLocked = locked && !alwaysOpen;
          const isActive = !isLocked && activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#1D4ED8] ${
                isActive ? 'text-[#1D4ED8]' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/4 right-1/4 h-0.5 rounded-full bg-[#1D4ED8]"
                />
              )}
              <span className="relative">
                <Icon className="w-5 h-5" strokeWidth={isActive ? 2.25 : 1.75} />
                {isLocked && (
                  <Lock className="w-2.5 h-2.5 text-slate-400 absolute -top-0.5 -right-2" />
                )}
              </span>
              <span
                className={`text-[10px] leading-none tracking-tight whitespace-nowrap ${
                  isActive ? 'font-semibold' : 'font-medium'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
