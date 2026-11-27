import {Compass, Flame, LogOut, Sparkles} from 'lucide-react';
import {levelFromXp, type UserProfile} from '@lyricflow/shared';

interface HeaderProps {
  connected: boolean;
  showBackToHub: boolean;
  profile: UserProfile;
  onBackToHub: () => void;
  onLogout: () => void;
}

export function Header({connected, showBackToHub, profile, onBackToHub, onLogout}: HeaderProps) {
  const info = levelFromXp(profile.xp);

  return (
    <header className="flex-none min-h-[64px] px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 bg-brand-navy text-white border-b border-white/10 shadow-sm">
      <button
        type="button"
        onClick={connected && showBackToHub ? onBackToHub : undefined}
        className={`flex items-center gap-2.5 font-extrabold text-lg tracking-tight text-white ${
          connected && showBackToHub ? 'cursor-pointer hover:opacity-90' : 'cursor-default'
        }`}
      >
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-brand-royal via-brand-azure to-brand-aqua text-white shadow-sm">
          <Sparkles className="h-4 w-4" />
        </span>
        <span>
          LyricFlow <span className="text-xs font-extrabold uppercase tracking-widest text-brand-aqua">AI</span>
        </span>
      </button>

      {connected && (
        <div
          className="flex items-center gap-2.5 ml-auto order-3 sm:order-2 w-full sm:w-auto justify-between sm:justify-end"
          aria-label="Seu progresso"
        >
          <span
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-amber-300 text-xs font-bold whitespace-nowrap"
            title="Dias seguidos estudando"
          >
            <Flame className="h-3.5 w-3.5 text-amber-400" />
            {profile.streak} {profile.streak === 1 ? 'dia' : 'dias'}
          </span>

          <div
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-white text-xs font-bold whitespace-nowrap"
            title="Nível e experiência acumulada"
          >
            <span className="text-brand-aqua">Nv. {info.level}</span>
            <span className="inline-block w-16 h-1.5 rounded-full bg-white/20 overflow-hidden">
              <span
                className="block h-full rounded-full bg-gradient-to-r from-brand-aqua to-brand-mint transition-all duration-300"
                style={{width: `${info.pct}%`}}
              />
            </span>
            <span className="text-white/90">{info.xp} XP</span>
          </div>
        </div>
      )}

      {connected && (
        <div className="flex items-center gap-2 order-2 sm:order-3">
          {showBackToHub && (
            <button
              type="button"
              onClick={onBackToHub}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
            >
              <Compass className="h-4 w-4 text-brand-aqua" />
              <span className="hidden sm:inline">Hub / Trilhas</span>
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/15 border border-white/15 text-white/80 hover:text-white text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
          >
            <LogOut className="h-4 w-4" />
            <span>Sair</span>
          </button>
        </div>
      )}
    </header>
  );
}
