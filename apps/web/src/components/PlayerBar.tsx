import {useState} from 'react';
import {Pause, Play} from 'lucide-react';

interface PlayerBarProps {
  ready: boolean;
  playing: boolean;
  positionMs: number;
  durationMs: number;
  following: boolean;
  showFollowToggle?: boolean;
  onTogglePlay: () => void;
  onSeek: (seconds: number) => void;
  onToggleFollow: (value: boolean) => void;
}

function formatClock(ms: number): string {
  const safe = Math.max(0, ms || 0);
  const mins = Math.floor(safe / 60000);
  const secs = String(Math.floor(safe / 1000) % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export function PlayerBar({
  ready,
  playing,
  positionMs,
  durationMs,
  following,
  showFollowToggle = true,
  onTogglePlay,
  onSeek,
  onToggleFollow
}: PlayerBarProps) {
  const [scrubValue, setScrubValue] = useState<number | null>(null);
  const displayPos = scrubValue ?? positionMs;
  const max = durationMs || 1000;

  return (
    <div className="flex-none flex flex-wrap sm:flex-nowrap items-center gap-2.5 sm:gap-4 bg-white border border-slate-200/90 rounded-2xl px-3 sm:px-4 py-2 shadow-sm">
      <button
        type="button"
        disabled={!ready}
        onClick={onTogglePlay}
        aria-label={playing ? 'Pausar' : 'Tocar'}
        className="flex-none h-11 w-11 rounded-full bg-brand-royal hover:bg-brand-ocean disabled:opacity-50 text-white grid place-items-center cursor-pointer shadow-sm shadow-brand-royal/25 transition-colors"
      >
        {playing ? (
          <Pause className="h-5 w-5 fill-current" aria-hidden="true" />
        ) : (
          <Play className="h-5 w-5 fill-current ml-0.5" aria-hidden="true" />
        )}
      </button>

      <div
        className={`flex-1 min-w-0 ${
          showFollowToggle ? 'order-3 sm:order-2 basis-full sm:basis-auto' : ''
        } flex items-center gap-2.5 text-xs font-semibold text-brand-slate`}
      >
        <span className="tabular-nums w-9 text-right">{formatClock(displayPos)}</span>
        <input
          type="range"
          name="trackPosition"
          min={0}
          max={max}
          step={100}
          value={Math.min(displayPos, max)}
          aria-label="Posição da faixa"
          onChange={e => setScrubValue(Number(e.target.value))}
          onMouseUp={() => {
            if (scrubValue != null) {
              onSeek(scrubValue / 1000);
              setScrubValue(null);
            }
          }}
          onTouchEnd={() => {
            if (scrubValue != null) {
              onSeek(scrubValue / 1000);
              setScrubValue(null);
            }
          }}
          onKeyUp={() => {
            if (scrubValue != null) {
              onSeek(scrubValue / 1000);
              setScrubValue(null);
            }
          }}
          className="lyric-scrub flex-1 min-w-0 h-5 cursor-pointer"
        />
        <span className="tabular-nums w-9">{formatClock(durationMs)}</span>
      </div>

      {showFollowToggle && (
        <label className="order-2 sm:order-3 ml-auto sm:ml-0 min-h-11 inline-flex items-center gap-2 text-xs font-bold text-brand-slate cursor-pointer select-none whitespace-nowrap">
          <input
            type="checkbox"
            checked={following}
            onChange={e => onToggleFollow(e.target.checked)}
            className="sr-only peer"
          />
          <span className="relative w-9 h-5 rounded-full bg-slate-200 peer-checked:bg-brand-deep-teal peer-focus-visible:ring-2 peer-focus-visible:ring-brand-royal peer-focus-visible:ring-offset-2 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-4 after:h-4 after:rounded-full after:bg-white after:shadow-xs after:transition-transform peer-checked:after:translate-x-4" />
          <span>Acompanhar</span>
        </label>
      )}
    </div>
  );
}
