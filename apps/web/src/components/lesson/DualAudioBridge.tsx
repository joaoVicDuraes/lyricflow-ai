import {Music2, Play, Square, Volume2} from 'lucide-react';
import type {AudioClipWindow} from '@lyricflow/shared';
import type {UseSpeechSynthesisReturn} from '../../hooks/useSpeechSynthesis.js';
import {SPEECH_RATES, type SpeechRate} from '../../lib/speechSynthesis.js';

interface DualAudioBridgeProps {
  spokenText: string;
  speechId: string;
  clip?: AudioClipWindow;
  tts: UseSpeechSynthesisReturn;
  playerReady: boolean;
  spotifyPlaying: boolean;
  onPlayClip?: (clip: AudioClipWindow) => void;
  variant?: 'light' | 'dark';
  showSung?: boolean;
  sungLabel?: string;
}

export function DualAudioBridge({
  spokenText,
  speechId,
  clip,
  tts,
  playerReady,
  spotifyPlaying,
  onPlayClip,
  variant = 'light',
  showSung = true,
  sungLabel = 'Cantado (±1s)'
}: DualAudioBridgeProps) {
  const isThisSpeaking = tts.speaking && tts.activeId === speechId;
  const dark = variant === 'dark';

  const handleToggleSpoken = () => {
    if (isThisSpeaking) {
      tts.stop();
      return;
    }
    tts.speak(spokenText, {id: speechId});
  };

  const handleSelectRate = (nextRate: SpeechRate) => {
    tts.setRate(nextRate);
    if (isThisSpeaking) {
      tts.speak(spokenText, {id: speechId, rate: nextRate});
    }
  };

  const handlePlaySung = () => {
    if (!clip || !onPlayClip) return;
    tts.stop();
    onPlayClip(clip);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        {tts.supported && (
          <div
            className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-2xl border ${
              dark
                ? 'bg-brand-navy/65 border-white/20'
                : 'bg-canvas border-slate-200'
            }`}
          >
            <button
              type="button"
              aria-pressed={isThisSpeaking}
              onClick={handleToggleSpoken}
              className={`min-h-11 inline-flex items-center gap-1.5 px-3.5 rounded-xl text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                isThisSpeaking
                  ? 'bg-brand-aqua text-brand-navy shadow-2xs'
                  : dark
                    ? 'bg-brand-royal hover:bg-brand-ocean text-white'
                    : 'bg-brand-royal hover:bg-brand-ocean text-white'
              }`}
            >
              {isThisSpeaking ? (
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{isThisSpeaking ? 'Parar falado' : 'Falado'}</span>
            </button>

            <div className="inline-flex items-center gap-0.5" role="group" aria-label="Velocidade do áudio falado">
              {SPEECH_RATES.map(r => {
                const active = tts.rate === r;
                const label = `${r.toFixed(r === 1 ? 1 : r === 0.75 ? 2 : 1)}×`;
                return (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectRate(r)}
                    className={`min-h-11 min-w-11 px-2 rounded-xl text-xs font-extrabold tabular-nums cursor-pointer transition-colors ${
                      active
                        ? dark
                          ? 'bg-brand-aqua text-brand-navy'
                          : 'bg-brand-navy text-white'
                        : dark
                          ? 'text-white/90 hover:bg-white/10'
                          : 'text-brand-slate hover:text-brand-navy hover:bg-white'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {showSung && clip && onPlayClip && (
          <button
            type="button"
            disabled={!playerReady}
            aria-pressed={spotifyPlaying}
            onClick={handlePlaySung}
            className={`min-h-11 inline-flex items-center gap-2 px-4 rounded-2xl text-xs sm:text-sm font-bold border transition-all cursor-pointer disabled:opacity-50 ${
              dark
                ? 'bg-brand-deep-teal hover:bg-brand-aqua hover:text-brand-navy border-white/25 text-white shadow-sm'
                : 'bg-brand-deep-teal hover:bg-brand-ocean border-brand-deep-teal text-white shadow-2xs'
            }`}
          >
            {spotifyPlaying ? (
              <Music2 className="h-4 w-4 motion-safe:animate-pulse" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            )}
            <span>{spotifyPlaying ? 'Tocando… (repetir)' : sungLabel}</span>
          </button>
        )}
      </div>

      {(!tts.supported || !tts.hasEnglishVoice) && (
        <p
          lang="pt-BR"
          className={`text-xs font-medium ${
            dark ? 'text-white/90' : 'text-brand-slate'
          }`}
        >
          {!tts.supported
            ? 'Áudio falado (TTS) indisponível neste navegador — use o trecho cantado do Spotify.'
            : 'Voz en-US não detectada no sistema — o navegador tentará a voz padrão ou use o áudio cantado.'}
        </p>
      )}
    </div>
  );
}
