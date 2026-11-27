import {describe, it, expect, vi} from 'vitest';
import {
  createSpeechSession,
  type SpeechRecognitionEventLike,
  type SpeechRecognitionLike
} from './speechSession.js';

function createFakeRecognition(options: {withAbort?: boolean; throwOnStart?: boolean} = {}) {
  const {withAbort = true, throwOnStart = false} = options;
  const start = vi.fn(() => {
    if (throwOnStart) throw new Error('start failed');
  });
  const stop = vi.fn();
  const abort = withAbort ? vi.fn() : undefined;

  const instance: SpeechRecognitionLike = {
    lang: '',
    interimResults: false,
    maxAlternatives: 0,
    onresult: null,
    onerror: null,
    onend: null,
    start,
    stop,
    ...(abort ? {abort} : {})
  };

  return {instance, start, stop, abort};
}

function makeResultEvent(entries: Array<{transcript: string; isFinal: boolean}>): SpeechRecognitionEventLike {
  return {
    results: entries.map(entry => ({
      isFinal: entry.isFinal,
      0: {transcript: entry.transcript}
    }))
  };
}

describe('createSpeechSession', () => {
  it('chama onBeforeStart (ex.: pausar Spotify) antes de iniciar microfone e avalia fala em stop()', () => {
    const fake = createFakeRecognition();
    const order: string[] = [];
    fake.start.mockImplementation(() => {
      order.push('rec.start');
    });
    const onBeforeStart = vi.fn(() => {
      order.push('pause.spotify');
      return Promise.resolve();
    });
    const onListeningChange = vi.fn();
    const onTranscript = vi.fn();
    const onFinalResult = vi.fn();
    const onError = vi.fn();

    const session = createSpeechSession({
      getCtor: () =>
        function FakeCtor() {
          return fake.instance;
        } as unknown as new () => SpeechRecognitionLike
    });

    expect(session.supported).toBe(true);
    const started = session.start({
      onBeforeStart,
      onListeningChange,
      onTranscript,
      onFinalResult,
      onError
    });

    expect(started).toBe(true);
    expect(order).toEqual(['pause.spotify', 'rec.start']);
    expect(fake.instance.lang).toBe('en-US');
    expect(fake.instance.interimResults).toBe(true);
    expect(fake.instance.maxAlternatives).toBe(1);
    expect(session.listening).toBe(true);
    expect(onListeningChange).toHaveBeenLastCalledWith(true);

    fake.instance.onresult?.(makeResultEvent([{transcript: 'hello world', isFinal: true}]));
    expect(onTranscript).toHaveBeenLastCalledWith('hello world');

    session.stop();
    expect(fake.stop).toHaveBeenCalledTimes(1);
    expect(fake.abort).not.toHaveBeenCalled();

    // Browser dispara onend após stop()
    fake.instance.onend?.();
    expect(onFinalResult).toHaveBeenCalledTimes(1);
    expect(onFinalResult).toHaveBeenCalledWith('hello world');
    expect(fake.instance.onresult).toBeNull();
    expect(fake.instance.onerror).toBeNull();
    expect(fake.instance.onend).toBeNull();
    expect(session.listening).toBe(false);
  });

  it('cancel() chama abort(), anula handlers e impede submissão fantasma com callbacks tardios', () => {
    const fake = createFakeRecognition({withAbort: true});
    const onListeningChange = vi.fn();
    const onTranscript = vi.fn();
    const onFinalResult = vi.fn();
    const onError = vi.fn();

    const session = createSpeechSession({
      getCtor: () =>
        function FakeCtor() {
          return fake.instance;
        } as unknown as new () => SpeechRecognitionLike
    });

    session.start({onListeningChange, onTranscript, onFinalResult, onError});

    // Captura referências antes de cancelar para simular evento tardio do navegador
    const capturedOnResult = fake.instance.onresult;
    const capturedOnError = fake.instance.onerror;
    const capturedOnEnd = fake.instance.onend;

    // Fala parcial captada antes da troca de exercício ou clique em fallback
    capturedOnResult?.(makeResultEvent([{transcript: 'partial lyric', isFinal: false}]));
    expect(onTranscript).toHaveBeenLastCalledWith('partial lyric');

    // Cancela (ex.: troca de exercício ou botão "Sem microfone agora?")
    session.cancel({resetTranscript: true, resetError: true});

    expect(fake.abort).toHaveBeenCalledTimes(1);
    expect(fake.stop).not.toHaveBeenCalled();
    expect(fake.instance.onresult).toBeNull();
    expect(fake.instance.onerror).toBeNull();
    expect(fake.instance.onend).toBeNull();
    expect(session.listening).toBe(false);
    expect(onListeningChange).toHaveBeenLastCalledWith(false);
    expect(onTranscript).toHaveBeenLastCalledWith('');

    onTranscript.mockClear();
    onError.mockClear();
    onFinalResult.mockClear();

    // Mesmo que o browser dispare callbacks antigos após cancel(), nada acontece
    capturedOnResult?.(makeResultEvent([{transcript: 'ghost phrase', isFinal: true}]));
    capturedOnError?.({error: 'aborted'});
    capturedOnEnd?.();

    expect(onTranscript).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(onFinalResult).not.toHaveBeenCalled();
  });

  it('usa stop() como fallback quando abort() não existe e continua bloqueando submissão fantasma', () => {
    const fake = createFakeRecognition({withAbort: false});
    const onFinalResult = vi.fn();

    const session = createSpeechSession({
      getCtor: () =>
        function FakeCtor() {
          return fake.instance;
        } as unknown as new () => SpeechRecognitionLike
    });

    session.start({onFinalResult});
    const capturedOnResult = fake.instance.onresult;
    const capturedOnEnd = fake.instance.onend;

    capturedOnResult?.(makeResultEvent([{transcript: 'never submit me', isFinal: true}]));

    // Simula navegador que dispara onend sincronamente dentro de stop()
    fake.stop.mockImplementation(() => {
      capturedOnEnd?.();
    });

    session.cancel();

    expect(fake.stop).toHaveBeenCalledTimes(1);
    expect(fake.instance.onresult).toBeNull();
    expect(fake.instance.onerror).toBeNull();
    expect(fake.instance.onend).toBeNull();
    expect(onFinalResult).not.toHaveBeenCalled();
  });

  it('dispose() encerra o microfone em desmontagem e bloqueia submissão tardia após stop()', () => {
    const fake = createFakeRecognition({withAbort: true});
    const onFinalResult = vi.fn();

    const session = createSpeechSession({
      getCtor: () =>
        function FakeCtor() {
          return fake.instance;
        } as unknown as new () => SpeechRecognitionLike
    });

    session.start({onFinalResult});
    const capturedOnEnd = fake.instance.onend;
    fake.instance.onresult?.(makeResultEvent([{transcript: 'spoken before unmount', isFinal: true}]));

    // Usuário clica em parar e componente desmonta antes de onend chegar
    session.stop();
    session.dispose();

    expect(fake.abort).toHaveBeenCalledTimes(1);
    expect(fake.instance.onend).toBeNull();

    capturedOnEnd?.();
    expect(onFinalResult).not.toHaveBeenCalled();
  });

  it('onerror informa permissão bloqueada e impede submissão parcial em onend subsequente', () => {
    const fake = createFakeRecognition();
    const onError = vi.fn();
    const onFinalResult = vi.fn();
    const onListeningChange = vi.fn();

    const session = createSpeechSession({
      getCtor: () =>
        function FakeCtor() {
          return fake.instance;
        } as unknown as new () => SpeechRecognitionLike
    });

    session.start({onError, onFinalResult, onListeningChange});
    const capturedOnEnd = fake.instance.onend;
    fake.instance.onresult?.(makeResultEvent([{transcript: 'partial', isFinal: false}]));
    fake.instance.onerror?.({error: 'not-allowed'});

    expect(onError).toHaveBeenLastCalledWith(
      'Permissão de microfone bloqueada. Libere o microfone ou use o modo sem microfone.'
    );
    expect(onListeningChange).toHaveBeenLastCalledWith(false);
    expect(session.listening).toBe(false);

    capturedOnEnd?.();
    expect(onFinalResult).not.toHaveBeenCalled();
  });

  it('trata navegador sem suporte e erro síncrono em start() sem vazar estado', () => {
    const onBeforeStart = vi.fn();
    const onError = vi.fn();
    const unsupportedSession = createSpeechSession({getCtor: () => null});

    expect(unsupportedSession.supported).toBe(false);
    expect(unsupportedSession.start({onBeforeStart, onError})).toBe(false);
    expect(onBeforeStart).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(
      'Reconhecimento de voz não suportado neste navegador. Use a opção sem microfone abaixo.'
    );

    const broken = createFakeRecognition({throwOnStart: true});
    const onListeningChange = vi.fn();
    const brokenSession = createSpeechSession({
      getCtor: () =>
        function FakeCtor() {
          return broken.instance;
        } as unknown as new () => SpeechRecognitionLike
    });

    expect(brokenSession.start({onError, onListeningChange})).toBe(false);
    expect(brokenSession.listening).toBe(false);
    expect(broken.instance.onresult).toBeNull();
    expect(broken.instance.onerror).toBeNull();
    expect(broken.instance.onend).toBeNull();
    expect(onError).toHaveBeenLastCalledWith('Não foi possível iniciar o microfone.');
  });

  it('ignora erro em onBeforeStart (síncrono ou assíncrono) e inicia microfone normalmente', async () => {
    const fakeSync = createFakeRecognition();
    const sessionSync = createSpeechSession({
      getCtor: () =>
        function FakeCtor() {
          return fakeSync.instance;
        } as unknown as new () => SpeechRecognitionLike
    });

    expect(
      sessionSync.start({
        onBeforeStart: () => {
          throw new Error('pause sync error');
        }
      })
    ).toBe(true);
    expect(fakeSync.start).toHaveBeenCalledTimes(1);
    sessionSync.dispose();

    const fakeAsync = createFakeRecognition();
    const sessionAsync = createSpeechSession({
      getCtor: () =>
        function FakeCtor() {
          return fakeAsync.instance;
        } as unknown as new () => SpeechRecognitionLike
    });

    expect(
      sessionAsync.start({
        onBeforeStart: () => Promise.reject(new Error('pause async error'))
      })
    ).toBe(true);
    expect(fakeAsync.start).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    sessionAsync.dispose();
  });
});
