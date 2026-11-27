import {Flame, LogOut, Music2, Sparkles} from 'lucide-react';
import {levelFromXp, type UserProfile} from '@lyricflow/shared';

interface HeaderProps {
  connected: boolean;
  showChangeTrack: boolean;
  profile: UserProfile;
  onChangeTrack: () => void;
  onLogout: () => void;
}

export function Header({connected, showChangeTrack, profile, onChangeTrack, onLogout}: HeaderProps) {
  const info = levelFromXp(profile.xp);

  return (
    <header className="flex-none min-h-[60px] px-4 sm:px-8 py-2 flex flex-wrap items-center justify-between gap-3 bg-white border-b border-slate-200">
      <div className="flex items-center gap-2 font-bold text-lg tracking-tight text-slate-900">
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
          <Sparkles className="h-4 w-4" />
        </span>
        <span>
          LyricFlow <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-600">AI</span>
        </span>
      </div>

      {connected && (
        <div
          className="flex items-center gap-2.5 ml-auto order-3 sm:order-2 w-full sm:w-auto justify-between sm:justify-end"
          aria-label="Seu progresso"
        >
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold whitespace-nowrap"
            title="Dias seguidos estudando"
          >
            <Flame className="h-3.5 w-3.5 text-amber-500" />
            {profile.streak} {profile.streak === 1 ? 'dia' : 'dias'}
          </span>

          <div
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold whitespace-nowrap"
            title="Nível e experiência acumulada"
          >
            <span>Nv. {info.level}</span>
            <span className="inline-block w-16 h-1.5 rounded-full bg-indigo-200 overflow-hidden">
              <span
                className="block h-full rounded-full bg-indigo-600 transition-all duration-300"
                style={{width: `${info.pct}%`}}
              />
            </span>
            <span>{info.xp} XP</span>
          </div>
        </div>
      )}

      {connected && (
        <div className="flex items-center gap-2 order-2 sm:order-3">
          {showChangeTrack && (
            <button
              type="button"
              onClick={onChangeTrack}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300 text-sm font-semibold cursor-pointer transition-colors"
            >
              <Music2 className="h-4 w-4" />
              <span className="hidden sm:inline">Trocar de música</span>
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300 text-sm font-semibold cursor-pointer transition-colors"
          >
            <LogOut className="h-4 w-4" />
            <span>Sair</span>
          </button>
        </div>
      )}
    </header>
  );
}
