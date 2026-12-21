import { X, Play, Pause, Volume2, CloudRain, Waves, Radio, Wind } from 'lucide-react';
import { FOCUS_SOUND_OPTIONS, FocusSoundId } from '../lib/focusAudio';

interface FocusSoundModalProps {
  open: boolean;
  onClose: () => void;
  playing: boolean;
  soundId: FocusSoundId;
  volume: number;
  onTogglePlay: () => void;
  onSelectSound: (id: FocusSoundId) => void;
  onChangeVolume: (vol: number) => void;
}

const SOUND_ICONS: Record<FocusSoundId, typeof CloudRain> = {
  rain: CloudRain,
  brown: Radio,
  drone: Wind,
  waves: Waves,
};

export function FocusSoundModal({
  open,
  onClose,
  playing,
  soundId,
  volume,
  onTogglePlay,
  onSelectSound,
  onChangeVolume,
}: FocusSoundModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="focus-sound-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-sm bg-white border-t sm:border border-slate-200 rounded-t-2xl sm:rounded-xl p-5 sm:p-6 pb-safe shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="sm:hidden w-10 h-1 bg-slate-300 rounded-full mx-auto -mt-1"
        />

        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="focus-sound-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Focus Sounds
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Slow ambient background audio for deep study and timed tests.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close focus sounds"
            className="min-w-[40px] min-h-[40px] -mr-1 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {FOCUS_SOUND_OPTIONS.map((opt) => {
            const Icon = SOUND_ICONS[opt.id];
            const selected = soundId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelectSound(opt.id)}
                className={`p-3 rounded-xl border text-left transition-colors min-h-[68px] flex flex-col justify-between ${
                  selected
                    ? 'bg-[#1D4ED8]/8 border-[#1D4ED8] text-slate-900'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon
                  className={`w-4 h-4 ${selected ? 'text-[#1D4ED8]' : 'text-slate-500'}`}
                />
                <div className="mt-2">
                  <p className="text-xs font-semibold leading-tight">{opt.label}</p>
                  <p className="text-[10px] text-slate-500 leading-tight mt-0.5">
                    {opt.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Volume2 className="w-3.5 h-3.5" />
              Volume
            </span>
            <span className="font-mono">{Math.round(volume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(volume * 100)}
            onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
            aria-label="Focus sound volume"
            className="w-full accent-[#1D4ED8] h-2 rounded-lg cursor-pointer"
          />
        </div>

        <button
          type="button"
          onClick={onTogglePlay}
          className={`w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
            playing
              ? 'bg-slate-100 text-slate-900 hover:bg-slate-200 border border-slate-200'
              : 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
          }`}
        >
          {playing ? (
            <>
              <Pause className="w-4 h-4" />
              Pause Background Sound
            </>
          ) : (
            <>
              <Play className="w-4 h-4" />
              Play {FOCUS_SOUND_OPTIONS.find((o) => o.id === soundId)?.label}
            </>
          )}
        </button>
      </div>
    </div>
  );
}
