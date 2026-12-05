import {useCallback, useEffect, useRef, useState} from 'react';
import type {AudioClipWindow, Track} from '@lyricflow/shared';
import type {SpotifyController} from '../lib/spotify.js';

interface ClipStopGuard {
  start: number;
  end: number;
  armed: boolean;
  seeking: boolean;
}

export interface UseClipPlayerOptions {
  track: Track;
  player: SpotifyController | null;
  playing: boolean;
  seconds: number;
  onBeforePlay?: () => void;
  onError?: (message: string) => void;
}

export interface UseClipPlayerReturn {
  clipActive: boolean;
  playClip: (clip: AudioClipWindow) => void;
  stopClip: () => void;
  clearClipTimer: () => void;
}

export function useClipPlayer({
  track,
  player,
  playing,
  seconds,
  onBeforePlay,
  onError
}: UseClipPlayerOptions): UseClipPlayerReturn {
  const [clipActive, setClipActive] = useState(false);

  const clipStopRef = useRef<ClipStopGuard | null>(null);
  const clipPlayTokenRef = useRef(0);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onBeforePlayRef = useRef(onBeforePlay);
  onBeforePlayRef.current = onBeforePlay;

  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const clearSafetyTimer = useCallback(() => {
    if (safetyTimerRef.current !== null) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  }, []);

  const clearClipTimer = useCallback(() => {
    clipPlayTokenRef.current += 1;
    clipStopRef.current = null;
    clearSafetyTimer();
    setClipActive(false);
  }, [clearSafetyTimer]);

  const stopClip = useCallback(() => {
    clearClipTimer();
    void player?.pause().catch(() => {});
  }, [clearClipTimer, player]);

  const playClip = useCallback(
    (clip: AudioClipWindow) => {
      if (!player) return;

      try {
        onBeforePlayRef.current?.();
      } catch {
        // Ignora falhas de limpeza externa (ex.: TTS/microfone) antes de tocar Spotify
      }

      clearSafetyTimer();
      const playToken = ++clipPlayTokenRef.current;
      const target: ClipStopGuard = {
        start: clip.start,
        end: clip.end,
        armed: false,
        seeking: true
      };
      clipStopRef.current = target;
      setClipActive(true);
      onErrorRef.current?.('');

      const durationMs = Math.max(0, (clip.end - clip.start) * 1000);
      safetyTimerRef.current = setTimeout(() => {
        if (playToken !== clipPlayTokenRef.current || clipStopRef.current !== target) return;
        clipStopRef.current = null;
        safetyTimerRef.current = null;
        setClipActive(false);
        void player.pause().catch(() => {});
      }, Math.max(2500, Math.ceil(durationMs) + 4000));

      player
        .seek(track, clip.start)
        .then(() => {
          if (playToken === clipPlayTokenRef.current && clipStopRef.current === target) {
            target.seeking = false;
          }
        })
        .catch(err => {
          if (playToken === clipPlayTokenRef.current && clipStopRef.current === target) {
            clipStopRef.current = null;
            clearSafetyTimer();
            setClipActive(false);
            onErrorRef.current?.(err instanceof Error ? err.message : String(err));
          }
        });
    },
    [clearSafetyTimer, player, track]
  );

  // Para o clipe automaticamente ao atingir `clip.end` respeitando a folga ±1s
  useEffect(() => {
    const guard = clipStopRef.current;
    if (!guard || guard.seeking || !playing || seconds < 0) return;

    if (!guard.armed && seconds >= Math.max(0, guard.start - 1.5) && seconds < guard.end) {
      guard.armed = true;
    } else if (guard.armed && seconds >= guard.end) {
      clipStopRef.current = null;
      clearSafetyTimer();
      setClipActive(false);
      void player?.pause().catch(() => {});
    }
  }, [seconds, playing, player, clearSafetyTimer]);

  // Limpa guardas e timers ao trocar de faixa ou desmontar
  useEffect(() => {
    clearClipTimer();
  }, [track.id, track.uri, clearClipTimer]);

  useEffect(() => {
    return () => {
      clipPlayTokenRef.current += 1;
      clipStopRef.current = null;
      if (safetyTimerRef.current !== null) {
        clearTimeout(safetyTimerRef.current);
        safetyTimerRef.current = null;
      }
    };
  }, []);

  return {
    clipActive,
    playClip,
    stopClip,
    clearClipTimer
  };
}
