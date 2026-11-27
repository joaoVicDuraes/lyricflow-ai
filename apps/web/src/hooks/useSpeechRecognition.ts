import {useCallback, useEffect, useRef, useState} from 'react';
import {createSpeechSession, type SpeechSessionController} from '../lib/speechSession.js';

export interface UseSpeechRecognitionOptions {
  /** Chave cuja mudança cancela o microfone e limpa transcrição/erro (ex.: exercise?.id) */
  resetKey?: string | number | null;
  /** Callback executado antes de abrir o microfone (ex.: pausar Spotify) */
  onBeforeStart?: () => void | Promise<void>;
  /** Callback disparado quando a fala termina com transcrição válida (nunca em cancel/unmount) */
  onFinalResult: (spoken: string) => void;
  /** Idioma do reconhecimento (padrão: en-US) */
  lang?: string;
}

export interface UseSpeechRecognitionReturn {
  supported: boolean;
  listening: boolean;
  transcript: string;
  error: string;
  toggle: () => void;
  start: () => boolean;
  stop: () => void;
  cancel: () => void;
}

export function useSpeechRecognition({
  resetKey,
  onBeforeStart,
  onFinalResult,
  lang = 'en-US'
}: UseSpeechRecognitionOptions): UseSpeechRecognitionReturn {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState('');

  const onBeforeStartRef = useRef(onBeforeStart);
  const onFinalResultRef = useRef(onFinalResult);
  onBeforeStartRef.current = onBeforeStart;
  onFinalResultRef.current = onFinalResult;

  const sessionRef = useRef<SpeechSessionController | null>(null);
  if (!sessionRef.current) {
    sessionRef.current = createSpeechSession({lang});
  }

  const cancel = useCallback(() => {
    sessionRef.current?.cancel();
    setListening(false);
    setTranscript('');
    setError('');
  }, []);

  const stop = useCallback(() => {
    sessionRef.current?.stop();
  }, []);

  const start = useCallback(() => {
    const controller = sessionRef.current;
    if (!controller) return false;
    return controller.start({
      onBeforeStart: () => onBeforeStartRef.current?.(),
      onListeningChange: setListening,
      onTranscript: setTranscript,
      onError: setError,
      onFinalResult: spoken => onFinalResultRef.current(spoken)
    });
  }, []);

  const toggle = useCallback(() => {
    if (sessionRef.current?.listening) {
      stop();
      return;
    }
    start();
  }, [start, stop]);

  useEffect(() => {
    sessionRef.current?.cancel();
    setListening(false);
    setTranscript('');
    setError('');
  }, [resetKey]);

  useEffect(() => {
    return () => {
      sessionRef.current?.dispose();
    };
  }, []);

  return {
    supported: sessionRef.current.supported,
    listening,
    transcript,
    error,
    toggle,
    start,
    stop,
    cancel
  };
}
