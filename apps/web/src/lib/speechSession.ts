export interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

export interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly 0: SpeechRecognitionAlternativeLike;
}

export interface SpeechRecognitionEventLike {
  readonly results: ArrayLike<SpeechRecognitionResultLike>;
}

export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: {error?: string}) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort?: () => void;
}

export type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export interface SpeechSessionCallbacks {
  onBeforeStart?: () => void | Promise<void>;
  onListeningChange?: (listening: boolean) => void;
  onTranscript?: (transcript: string) => void;
  onError?: (message: string) => void;
  onFinalResult?: (spoken: string) => void;
}

export interface SpeechSessionOptions {
  getCtor?: () => SpeechRecognitionCtor | null;
  lang?: string;
}

export interface SpeechCancelOptions {
  resetTranscript?: boolean;
  resetError?: boolean;
}

export interface SpeechSessionController {
  readonly supported: boolean;
  readonly listening: boolean;
  start(callbacks?: SpeechSessionCallbacks): boolean;
  stop(): void;
  cancel(options?: SpeechCancelOptions): void;
  dispose(): void;
}

export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function detachHandlers(rec: SpeechRecognitionLike): void {
  rec.onresult = null;
  rec.onerror = null;
  rec.onend = null;
}

function invokeBeforeStart(cb?: () => void | Promise<void>): void {
  if (!cb) return;
  try {
    const result = cb();
    if (result && typeof (result as Promise<unknown>).catch === 'function') {
      void (result as Promise<unknown>).catch(() => {});
    }
  } catch {
    // Ignora falhas de pausa de áudio antes de abrir o microfone
  }
}

export function createSpeechSession(options: SpeechSessionOptions = {}): SpeechSessionController {
  const getCtor = options.getCtor ?? getSpeechRecognitionCtor;
  const lang = options.lang ?? 'en-US';

  let sessionToken = 0;
  let activeRec: SpeechRecognitionLike | null = null;
  let activeCallbacks: SpeechSessionCallbacks | null = null;
  let isListening = false;

  const cancel = (cancelOptions: SpeechCancelOptions = {}): void => {
    sessionToken += 1;
    const rec = activeRec;
    const cbs = activeCallbacks;
    const wasListening = isListening;

    activeRec = null;
    activeCallbacks = null;
    isListening = false;

    if (rec) {
      detachHandlers(rec);
      try {
        if (typeof rec.abort === 'function') {
          rec.abort();
        } else {
          rec.stop();
        }
      } catch {
        // Ignora erros ao abortar/parar reconhecimento
      }
    }

    if (wasListening) {
      cbs?.onListeningChange?.(false);
    }
    if (cancelOptions.resetTranscript) {
      cbs?.onTranscript?.('');
    }
    if (cancelOptions.resetError) {
      cbs?.onError?.('');
    }
  };

  return {
    get supported() {
      return Boolean(getCtor());
    },

    get listening() {
      return isListening;
    },

    start(callbacks: SpeechSessionCallbacks = {}): boolean {
      const Ctor = getCtor();
      if (!Ctor) {
        callbacks.onError?.('Reconhecimento de voz não suportado neste navegador. Use a opção sem microfone abaixo.');
        return false;
      }

      if (activeRec) {
        cancel();
      }

      sessionToken += 1;
      const token = sessionToken;

      callbacks.onError?.('');
      callbacks.onTranscript?.('');

      const rec = new Ctor();
      rec.lang = lang;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      let finalText = '';
      let latestText = '';
      let errored = false;

      rec.onresult = event => {
        if (token !== sessionToken) return;
        let combined = '';
        for (let i = 0; i < event.results.length; i++) {
          combined += event.results[i][0].transcript + ' ';
          if (event.results[i].isFinal) {
            finalText = combined.trim();
          }
        }
        latestText = combined.trim();
        callbacks.onTranscript?.(latestText);
      };

      rec.onerror = err => {
        if (token !== sessionToken) return;
        errored = true;
        sessionToken += 1;
        detachHandlers(rec);
        if (activeRec === rec) {
          activeRec = null;
          activeCallbacks = null;
        }
        isListening = false;
        callbacks.onListeningChange?.(false);
        const code = err.error || 'erro';
        callbacks.onError?.(
          code === 'not-allowed'
            ? 'Permissão de microfone bloqueada. Libere o microfone ou use o modo sem microfone.'
            : 'Não consegui captar a fala. Tente novamente ou use o modo sem microfone.'
        );
      };

      rec.onend = () => {
        if (token !== sessionToken) return;
        sessionToken += 1;
        detachHandlers(rec);
        if (activeRec === rec) {
          activeRec = null;
          activeCallbacks = null;
        }
        if (isListening) {
          isListening = false;
          callbacks.onListeningChange?.(false);
        }
        if (errored) return;
        const spoken = (finalText || latestText).trim();
        if (!spoken) return;
        callbacks.onFinalResult?.(spoken);
      };

      activeRec = rec;
      activeCallbacks = callbacks;
      isListening = true;
      callbacks.onListeningChange?.(true);

      invokeBeforeStart(callbacks.onBeforeStart);

      try {
        rec.start();
        return true;
      } catch {
        sessionToken += 1;
        detachHandlers(rec);
        activeRec = null;
        activeCallbacks = null;
        isListening = false;
        callbacks.onListeningChange?.(false);
        callbacks.onError?.('Não foi possível iniciar o microfone.');
        return false;
      }
    },

    stop(): void {
      if (!activeRec) {
        isListening = false;
        return;
      }
      if (isListening) {
        isListening = false;
        activeCallbacks?.onListeningChange?.(false);
      }
      try {
        activeRec.stop();
      } catch {
        // Ignora erros ao finalizar captura para avaliação
      }
    },

    cancel,

    dispose(): void {
      cancel();
    }
  };
}
