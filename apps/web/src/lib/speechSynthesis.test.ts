import {afterEach, describe, expect, it, vi} from 'vitest';
import {
  clampSpeechRate,
  isSpeechSynthesisSupported,
  pickEnglishVoice,
  speakEnglishText,
  type SpeechSynthesisLike,
  type SpeechSynthesisUtteranceLike,
  type SpeechSynthesisVoiceLike
} from './speechSynthesis.js';

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
const originalUtterance = Object.getOwnPropertyDescriptor(globalThis, 'SpeechSynthesisUtterance');

function restoreGlobal(key: string, desc: PropertyDescriptor | undefined) {
  if (desc) {
    Object.defineProperty(globalThis, key, desc);
  } else {
    delete (globalThis as Record<string, unknown>)[key];
  }
}

function createFakeSynth(voices: SpeechSynthesisVoiceLike[] = []) {
  const spoken: SpeechSynthesisUtteranceLike[] = [];
  const cancel = vi.fn();
  const speak = vi.fn((u: SpeechSynthesisUtteranceLike) => {
    spoken.push(u);
  });
  const getVoices = vi.fn(() => voices);

  const synth: SpeechSynthesisLike = {
    getVoices,
    speak,
    cancel
  };

  class FakeUtterance implements SpeechSynthesisUtteranceLike {
    text: string;
    lang = '';
    rate = 1;
    voice: SpeechSynthesisVoiceLike | null = null;
    onstart: (() => void) | null = null;
    onend: (() => void) | null = null;
    onerror: ((event?: {error?: string}) => void) | null = null;
    constructor(text = '') {
      this.text = text;
    }
  }

  return {synth, FakeUtterance, spoken, cancel, speak, getVoices};
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  restoreGlobal('window', originalWindow);
  restoreGlobal('SpeechSynthesisUtterance', originalUtterance);
});

describe('speechSynthesis engine', () => {
  it('seleciona voz com prioridade en-US > en-GB > null', () => {
    const pt: SpeechSynthesisVoiceLike = {lang: 'pt-BR', name: 'Português'};
    const gb: SpeechSynthesisVoiceLike = {lang: 'en-GB', name: 'UK English', localService: true};
    const usNet: SpeechSynthesisVoiceLike = {lang: 'en-US', name: 'Google US', localService: false};
    const usLocal: SpeechSynthesisVoiceLike = {lang: 'en-US', name: 'Samantha', localService: true};

    expect(pickEnglishVoice([pt, gb, usNet])).toBe(usNet);
    expect(pickEnglishVoice([pt, gb, usNet, usLocal])).toBe(usLocal);
    expect(pickEnglishVoice([pt, gb])).toBe(gb);
    expect(pickEnglishVoice([pt, {lang: 'es-ES', name: 'Español'}])).toBeNull();
    expect(pickEnglishVoice([])).toBeNull();
  });

  it('clampSpeechRate suporta 0.75, 0.9, 1.0 e limita entre 0.5 e 1.5', () => {
    expect(clampSpeechRate(0.75)).toBe(0.75);
    expect(clampSpeechRate(0.9)).toBe(0.9);
    expect(clampSpeechRate(1.0)).toBe(1.0);
    expect(clampSpeechRate(0.2)).toBe(0.5);
    expect(clampSpeechRate(3.0)).toBe(1.5);
    expect(clampSpeechRate(Number.NaN)).toBe(1.0);
  });

  it('cancela fala anterior, configura lang/rate/voice e limpa listeners em onend', () => {
    const usVoice: SpeechSynthesisVoiceLike = {lang: 'en-US', name: 'Samantha', localService: true};
    const fake = createFakeSynth([usVoice]);
    const order: string[] = [];
    fake.cancel.mockImplementation(() => order.push('cancel'));
    fake.speak.mockImplementation(u => {
      order.push('speak');
      fake.spoken.push(u);
    });

    const onStart = vi.fn();
    const onEnd = vi.fn();

    const handle = speakEnglishText('Count on me', {
      rate: 0.75,
      onStart,
      onEnd,
      synth: fake.synth,
      UtteranceCtor: fake.FakeUtterance
    });

    expect(handle.started).toBe(true);
    expect(order).toEqual(['cancel', 'speak']);
    expect(fake.spoken).toHaveLength(1);

    const utterance = fake.spoken[0];
    expect(utterance.text).toBe('Count on me');
    expect(utterance.lang).toBe('en-US');
    expect(utterance.rate).toBe(0.75);
    expect(utterance.voice).toBe(usVoice);

    utterance.onstart?.();
    expect(onStart).toHaveBeenCalledTimes(1);

    utterance.onend?.();
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(utterance.onstart).toBeNull();
    expect(utterance.onend).toBeNull();
    expect(utterance.onerror).toBeNull();
  });

  it('dispara watchdog timer se Chrome não chamar onend em vozes de rede', () => {
    vi.useFakeTimers();
    const fake = createFakeSynth([{lang: 'en-US', name: 'Google US English', localService: false}]);
    const onEnd = vi.fn();

    const handle = speakEnglishText('I will be there', {
      rate: 0.9,
      watchdogMs: 5000,
      onEnd,
      synth: fake.synth,
      UtteranceCtor: fake.FakeUtterance
    });

    expect(handle.started).toBe(true);
    expect(fake.cancel).toHaveBeenCalledTimes(1); // cancel prévio

    vi.advanceTimersByTime(4999);
    expect(onEnd).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(fake.cancel).toHaveBeenCalledTimes(2); // cancel no watchdog
    expect(fake.spoken[0].onend).toBeNull();
  });

  it('cancel() limpa watchdog e impede callbacks tardios', () => {
    vi.useFakeTimers();
    const fake = createFakeSynth([{lang: 'en-US', name: 'US'}]);
    const onEnd = vi.fn();
    const onError = vi.fn();

    const handle = speakEnglishText('Hold on', {
      watchdogMs: 4000,
      onEnd,
      onError,
      synth: fake.synth,
      UtteranceCtor: fake.FakeUtterance
    });

    const capturedEnd = fake.spoken[0].onend;
    handle.cancel();
    expect(fake.spoken[0].onend).toBeNull();

    vi.advanceTimersByTime(10000);
    capturedEnd?.();
    expect(onEnd).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it('degrada de forma limpa sem window.speechSynthesis', () => {
    Object.defineProperty(globalThis, 'window', {value: {}, configurable: true});
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', {value: undefined, configurable: true});

    expect(isSpeechSynthesisSupported()).toBe(false);
    const onStart = vi.fn();
    const onEnd = vi.fn();
    const handle = speakEnglishText('Count on me', {onStart, onEnd});
    expect(handle.started).toBe(false);
    expect(() => handle.cancel()).not.toThrow();
    expect(onStart).not.toHaveBeenCalled();
    expect(onEnd).not.toHaveBeenCalled();
  });
});
