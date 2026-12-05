import {AudioLines, Compass, Flame, LogOut} from 'lucide-react';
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
  const canNavigateToHub = connected && showBackToHub;

  const brandContent = (
    <>
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-brand-royal via-brand-azure to-brand-aqua text-white shadow-sm">
        <AudioLines className="h-4 w-4" aria-hidden="true" />
      </span>
      <span>
        LyricFlow <span className="text-xs font-extrabold uppercase tracking-widest text-brand-aqua">AI</span>
      </span>
    </>
  );

  return (
    <header className="flex-none min-h-[56px] px-3 sm:px-8 py-1.5 sm:py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-3 bg-brand-navy text-white border-b border-white/10 shadow-sm">
      {canNavigateToHub ? (
        <button
          type="button"
          onClick={onBackToHub}
          aria-label="LyricFlow AI — Voltar ao Hub e Trilhas"
          className="inline-flex items-center gap-2.5 min-h-11 font-extrabold text-lg tracking-tight text-white cursor-pointer hover:opacity-90 rounded-xl"
        >
          {brandContent}
        </button>
      ) : (
        <div className="inline-flex items-center gap-2.5 min-h-11 font-extrabold text-lg tracking-tight text-white">
          {brandContent}
        </div>
      )}

      {connected && (
        <div
          className={`${
            showBackToHub ? 'hidden sm:flex' : 'flex'
          } items-center gap-2 sm:gap-2.5 ml-auto order-3 sm:order-2 w-full sm:w-auto justify-between sm:justify-end`}
          aria-label="Seu progresso"
        >
          <span
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full bg-white/10 border border-white/15 text-amber-300 text-xs font-bold whitespace-nowrap tabular-nums"
            title="Dias seguidos estudando"
          >
            <Flame className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            {profile.streak} {profile.streak === 1 ? 'dia' : 'dias'}
          </span>

          <div
            className="inline-flex items-center gap-2 px-2.5 sm:px-3 py-1 rounded-full bg-white/10 border border-white/15 text-white text-xs font-bold whitespace-nowrap tabular-nums"
            title="Nível e experiência acumulada"
          >
            <span className="text-brand-aqua">Nv. {info.level}</span>
            <span className="inline-block w-14 sm:w-16 h-1.5 rounded-full bg-white/20 overflow-hidden">
              <span
                className="block h-full rounded-full bg-gradient-to-r from-brand-aqua to-brand-mint motion-safe:transition-all motion-safe:duration-300"
                style={{width: `${info.pct}%`}}
              />
            </span>
            <span className="text-white/95">{info.xp} XP</span>
          </div>
        </div>
      )}

      {connected && (
        <div className="flex items-center gap-1.5 sm:gap-2 order-2 sm:order-3">
          {showBackToHub && (
            <button
              type="button"
              onClick={onBackToHub}
              aria-label="Voltar ao Hub e Trilhas"
              className="inline-flex items-center justify-center gap-1.5 min-h-11 min-w-11 px-2.5 sm:px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
            >
              <Compass className="h-4 w-4 text-brand-aqua" aria-hidden="true" />
              <span className="hidden sm:inline">Hub / Trilhas</span>
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center justify-center gap-1.5 min-h-11 min-w-11 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white/90 hover:text-white text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sair</span>
          </button>
        </div>
      )}
    </header>
  );
}
