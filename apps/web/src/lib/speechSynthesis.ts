export const SPEECH_RATES = [0.75, 0.9, 1.0] as const;
export type SpeechRate = (typeof SPEECH_RATES)[number];

export const MIN_SPEECH_RATE = 0.5;
export const MAX_SPEECH_RATE = 1.5;

export interface SpeechSynthesisVoiceLike {
  readonly lang: string;
  readonly name?: string;
  readonly localService?: boolean;
  readonly default?: boolean;
}

export interface SpeechSynthesisUtteranceLike {
  text: string;
  lang: string;
  rate: number;
  voice: SpeechSynthesisVoiceLike | null;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event?: {error?: string}) => void) | null;
}

export type SpeechSynthesisUtteranceCtor = new (text?: string) => SpeechSynthesisUtteranceLike;

export interface SpeechSynthesisLike {
  readonly speaking?: boolean;
  readonly pending?: boolean;
  getVoices(): SpeechSynthesisVoiceLike[];
  speak(utterance: SpeechSynthesisUtteranceLike): void;
  cancel(): void;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
  onvoiceschanged?: (() => void) | null;
}

export interface SpeakEnglishOptions {
  rate?: number;
  lang?: string;
  voice?: SpeechSynthesisVoiceLike | null;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (reason: string) => void;
  watchdogMs?: number;
  synth?: SpeechSynthesisLike | null;
  UtteranceCtor?: SpeechSynthesisUtteranceCtor | null;
}

export interface SpeechPlaybackHandle {
  readonly started: boolean;
  cancel(): void;
}

export function getBrowserSpeechSynthesis(): SpeechSynthesisLike | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as unknown as {speechSynthesis?: SpeechSynthesisLike}).speechSynthesis;
  if (!candidate || typeof candidate.speak !== 'function' || typeof candidate.cancel !== 'function') {
    return null;
  }
  return candidate;
}

export function getBrowserUtteranceCtor(): SpeechSynthesisUtteranceCtor | null {
  const ctor =
    (typeof window !== 'undefined'
      ? (window as unknown as {SpeechSynthesisUtterance?: SpeechSynthesisUtteranceCtor}).SpeechSynthesisUtterance
      : undefined) ??
    (globalThis as unknown as {SpeechSynthesisUtterance?: SpeechSynthesisUtteranceCtor}).SpeechSynthesisUtterance;
  return typeof ctor === 'function' ? ctor : null;
}

export function isSpeechSynthesisSupported(
  synth: SpeechSynthesisLike | null = getBrowserSpeechSynthesis(),
  UtteranceCtor: SpeechSynthesisUtteranceCtor | null = getBrowserUtteranceCtor()
): boolean {
  return Boolean(synth && UtteranceCtor);
}

export function clampSpeechRate(rate: number): number {
  if (!Number.isFinite(rate)) return 1.0;
  return Math.min(MAX_SPEECH_RATE, Math.max(MIN_SPEECH_RATE, rate));
}

export function pickEnglishVoice(
  voices: readonly SpeechSynthesisVoiceLike[]
): SpeechSynthesisVoiceLike | null {
  if (!Array.isArray(voices) || voices.length === 0) return null;

  const normalizeLang = (lang: string | undefined) => String(lang || '').trim().toLowerCase().replace(/_/g, '-');

  const enUs = voices.filter(v => {
    const l = normalizeLang(v?.lang);
    return l === 'en-us' || l.startsWith('en-us-');
  });
  if (enUs.length > 0) {
    return enUs.find(v => v.localService && v.default) ?? enUs.find(v => v.localService) ?? enUs.find(v => v.default) ?? enUs[0];
  }

  const anyEn = voices.filter(v => {
    const l = normalizeLang(v?.lang);
    return l === 'en' || l.startsWith('en-');
  });
  if (anyEn.length > 0) {
    return anyEn.find(v => v.localService && v.default) ?? anyEn.find(v => v.localService) ?? anyEn.find(v => v.default) ?? anyEn[0];
  }

  return null;
}

export function estimateWatchdogMs(text: string, rate: number): number {
  const safeRate = clampSpeechRate(rate);
  const words = Math.max(1, text.trim().split(/\s+/).filter(Boolean).length);
  const estimatedMs = Math.ceil((words / (safeRate * 1.4)) * 1000) + 4000;
  return Math.max(4500, Math.min(25000, estimatedMs));
}

function detachUtteranceHandlers(utterance: SpeechSynthesisUtteranceLike): void {
  utterance.onstart = null;
  utterance.onend = null;
  utterance.onerror = null;
}

export function speakEnglishText(text: string, opts: SpeakEnglishOptions = {}): SpeechPlaybackHandle {
  const trimmed = String(text || '').trim();
  const synth = opts.synth !== undefined ? opts.synth : getBrowserSpeechSynthesis();
  const UtteranceCtor = opts.UtteranceCtor !== undefined ? opts.UtteranceCtor : getBrowserUtteranceCtor();

  if (!trimmed || !synth || !UtteranceCtor) {
    return {started: false, cancel: () => {}};
  }

  const rate = clampSpeechRate(opts.rate ?? 1.0);
  const lang = opts.lang ?? 'en-US';
  const voice =
    opts.voice !== undefined
      ? opts.voice
      : pickEnglishVoice(typeof synth.getVoices === 'function' ? synth.getVoices() : []);

  try {
    synth.cancel();
  } catch {
    // Ignora falhas ao cancelar fala anterior
  }

  const utterance = new UtteranceCtor(trimmed);
  utterance.text = trimmed;
  utterance.rate = rate;
  utterance.lang = voice?.lang || lang;
  utterance.voice = voice ?? null;

  let settled = false;
  let watchdogTimer: ReturnType<typeof setTimeout> | null = null;

  const cleanup = () => {
    if (watchdogTimer !== null) {
      clearTimeout(watchdogTimer);
      watchdogTimer = null;
    }
    detachUtteranceHandlers(utterance);
  };

  const finish = (cb?: () => void) => {
    if (settled) return;
    settled = true;
    cleanup();
    cb?.();
  };

  utterance.onstart = () => {
    if (settled) return;
    opts.onStart?.();
  };

  utterance.onend = () => {
    finish(opts.onEnd);
  };

  utterance.onerror = event => {
    const code = event?.error || 'error';
    if (code === 'canceled' || code === 'interrupted') {
      finish(opts.onEnd);
      return;
    }
    finish(() => {
      opts.onError?.(code);
    });
  };

  const watchdogMs =
    typeof opts.watchdogMs === 'number' && Number.isFinite(opts.watchdogMs) && opts.watchdogMs > 0
      ? opts.watchdogMs
      : estimateWatchdogMs(trimmed, rate);

  watchdogTimer = setTimeout(() => {
    if (settled) return;
    settled = true;
    cleanup();
    try {
      synth.cancel();
    } catch {
      // Ignora falhas ao encerrar fala presa no watchdog
    }
    opts.onEnd?.();
  }, watchdogMs);

  try {
    synth.speak(utterance);
  } catch {
    settled = true;
    cleanup();
    opts.onError?.('speak-failed');
    return {started: false, cancel: () => {}};
  }

  return {
    started: true,
    cancel() {
      if (settled) return;
      settled = true;
      cleanup();
      try {
        synth.cancel();
      } catch {
        // Ignora falhas ao cancelar fala ativa
      }
    }
  };
}
