import {useCallback, useEffect, useRef, useState} from 'react';
import {
  clampSpeechRate,
  getBrowserSpeechSynthesis,
  getBrowserUtteranceCtor,
  isSpeechSynthesisSupported,
  pickEnglishVoice,
  speakEnglishText,
  type SpeechPlaybackHandle,
  type SpeechRate,
  type SpeechSynthesisVoiceLike
} from '../lib/speechSynthesis.js';

export interface UseSpeechSynthesisOptions {
  initialRate?: SpeechRate;
  resetKey?: string | number | null;
  onBeforeSpeak?: () => void;
}

export interface SpeakOptions {
  id?: string;
  rate?: number;
}

export interface UseSpeechSynthesisReturn {
  supported: boolean;
  hasEnglishVoice: boolean;
  speaking: boolean;
  activeId: string | null;
  rate: SpeechRate;
  setRate: (rate: SpeechRate) => void;
  speak: (text: string, options?: SpeakOptions) => boolean;
  stop: () => void;
}

function readVoices(): SpeechSynthesisVoiceLike[] {
  const synth = getBrowserSpeechSynthesis();
  if (!synth || typeof synth.getVoices !== 'function') return [];
  try {
    return synth.getVoices() || [];
  } catch {
    return [];
  }
}

export function useSpeechSynthesis({
  initialRate = 0.9,
  resetKey,
  onBeforeSpeak
}: UseSpeechSynthesisOptions = {}): UseSpeechSynthesisReturn {
  const supported = isSpeechSynthesisSupported(getBrowserSpeechSynthesis(), getBrowserUtteranceCtor());
  const [voices, setVoices] = useState<SpeechSynthesisVoiceLike[]>(() => (supported ? readVoices() : []));
  const [speaking, setSpeaking] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [rate, setRateState] = useState<SpeechRate>(initialRate);

  const rateRef = useRef<SpeechRate>(initialRate);
  rateRef.current = rate;

  const voicesRef = useRef<SpeechSynthesisVoiceLike[]>(voices);
  voicesRef.current = voices;

  const onBeforeSpeakRef = useRef(onBeforeSpeak);
  onBeforeSpeakRef.current = onBeforeSpeak;

  const activeHandleRef = useRef<SpeechPlaybackHandle | null>(null);
  const playbackTokenRef = useRef(0);

  const setRate = useCallback((nextRate: SpeechRate) => {
    const clamped = clampSpeechRate(nextRate) as SpeechRate;
    rateRef.current = clamped;
    setRateState(clamped);
  }, []);

  const stop = useCallback(() => {
    playbackTokenRef.current += 1;
    const current = activeHandleRef.current;
    activeHandleRef.current = null;
    current?.cancel();
    setSpeaking(false);
    setActiveId(null);
  }, []);

  const speak = useCallback(
    (text: string, options?: SpeakOptions): boolean => {
      const trimmed = String(text || '').trim();
      if (!supported || !trimmed) return false;

      // Cancela fala anterior antes de disparar callback síncrono de exclusão mútua
      playbackTokenRef.current += 1;
      const token = playbackTokenRef.current;
      activeHandleRef.current?.cancel();
      activeHandleRef.current = null;

      try {
        onBeforeSpeakRef.current?.();
      } catch {
        // Ignora falhas de pausa externa (ex.: Spotify/microfone)
      }

      const currentVoices = voicesRef.current.length > 0 ? voicesRef.current : readVoices();
      const voice = pickEnglishVoice(currentVoices);
      const effectiveRate = clampSpeechRate(options?.rate ?? rateRef.current);
      const itemId = options?.id ?? trimmed;

      setSpeaking(true);
      setActiveId(itemId);

      const handle = speakEnglishText(trimmed, {
        rate: effectiveRate,
        voice,
        onStart: () => {
          if (token !== playbackTokenRef.current) return;
          setSpeaking(true);
          setActiveId(itemId);
        },
        onEnd: () => {
          if (token !== playbackTokenRef.current) return;
          activeHandleRef.current = null;
          setSpeaking(false);
          setActiveId(null);
        },
        onError: () => {
          if (token !== playbackTokenRef.current) return;
          activeHandleRef.current = null;
          setSpeaking(false);
          setActiveId(null);
        }
      });

      if (!handle.started) {
        if (token === playbackTokenRef.current) {
          setSpeaking(false);
          setActiveId(null);
        }
        return false;
      }

      activeHandleRef.current = handle;
      return true;
    },
    [supported]
  );

  useEffect(() => {
    if (!supported) return;
    const synth = getBrowserSpeechSynthesis();
    if (!synth) return;

    const refreshVoices = () => {
      setVoices(readVoices());
    };

    refreshVoices();

    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', refreshVoices);
      return () => {
        synth.removeEventListener?.('voiceschanged', refreshVoices);
      };
    }

    const previous = synth.onvoiceschanged ?? null;
    synth.onvoiceschanged = refreshVoices;
    return () => {
      if (synth.onvoiceschanged === refreshVoices) {
        synth.onvoiceschanged = previous;
      }
    };
  }, [supported]);

  useEffect(() => {
    stop();
  }, [resetKey, stop]);

  useEffect(() => {
    return () => {
      playbackTokenRef.current += 1;
      activeHandleRef.current?.cancel();
      activeHandleRef.current = null;
    };
  }, []);

  const hasEnglishVoice = Boolean(pickEnglishVoice(voices));

  return {
    supported,
    hasEnglishVoice,
    speaking,
    activeId,
    rate,
    setRate,
    speak,
    stop
  };
}
