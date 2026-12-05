import {afterEach, describe, expect, it, vi} from 'vitest';
import type {GuidedLessonPlanResponse, Track} from '@lyricflow/shared';
import {fetchLessonPlan, LESSON_PLAN_TIMEOUT_MS} from './api.js';

const originalFetch = globalThis.fetch;

const SAMPLE_TRACK: Track = {
  id: 'track-1',
  uri: 'spotify:track:track-1',
  title: 'Count on Me',
  artist: 'Bruno Mars',
  album: 'Doo-Wops & Hooligans',
  duration: 197,
  cover: 'https://i.scdn.co/image/cover.jpg'
};

function makeResponse(body: unknown, status = 200): Response {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => text
  } as unknown as Response;
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  globalThis.fetch = originalFetch;
});

describe('fetchLessonPlan', () => {
  it('envia POST /api/lesson-plan preservando anchors com clip e highlightPhrase', async () => {
    const mockPlan = {
      anchors: [
        {
          excerptIndex: 0,
          rowIndex: 4,
          text: 'You can count on me like one, two, three',
          clip: {start: 23, end: 29, rawStart: 24, rawEnd: 28, paddingSec: 1},
          highlightPhrase: 'count on me'
        }
      ],
      content: {}
    } as unknown as GuidedLessonPlanResponse;

    const fetchMock = vi.fn().mockResolvedValue(makeResponse(mockPlan));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const result = await fetchLessonPlan({
      track: SAMPLE_TRACK,
      seed: 2,
      anchors: [
        {
          rowIndex: 4,
          text: 'You can count on me like one, two, three',
          before: 'If you ever find yourself stuck in the middle of the sea',
          after: "I'll be there",
          clip: {start: 23, end: 29, rawStart: 24, rawEnd: 28, paddingSec: 1},
          highlightPhrase: 'count on me'
        }
      ]
    });

    expect(result).toEqual(mockPlan);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/lesson-plan');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({'Content-Type': 'application/json'});
    expect(init.signal).toBeInstanceOf(AbortSignal);

    const parsedBody = JSON.parse(String(init.body));
    expect(parsedBody).toEqual({
      track: {
        id: 'track-1',
        title: 'Count on Me',
        artist: 'Bruno Mars',
        album: 'Doo-Wops & Hooligans',
        duration: 197
      },
      seed: 2,
      anchors: [
        {
          rowIndex: 4,
          text: 'You can count on me like one, two, three',
          before: 'If you ever find yourself stuck in the middle of the sea',
          after: "I'll be there",
          clip: {start: 23, end: 29, rawStart: 24, rawEnd: 28, paddingSec: 1},
          highlightPhrase: 'count on me'
        }
      ]
    });
  });

  it('aborta requisição quando AbortSignal externo dispara', async () => {
    const controller = new AbortController();
    let capturedSignal: AbortSignal | undefined;

    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      capturedSignal = init?.signal ?? undefined;
      return new Promise<Response>((_resolve, reject) => {
        capturedSignal?.addEventListener('abort', () => {
          reject(capturedSignal?.reason ?? new DOMException('Aborted', 'AbortError'));
        });
      });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const promise = fetchLessonPlan({track: SAMPLE_TRACK}, {signal: controller.signal});
    expect(capturedSignal?.aborted).toBe(false);

    controller.abort(new DOMException('Troca de faixa', 'AbortError'));
    await expect(promise).rejects.toMatchObject({name: 'AbortError'});
    expect(capturedSignal?.aborted).toBe(true);
  });

  it('aborta automaticamente após timeout de 50000ms', async () => {
    vi.useFakeTimers();
    let capturedSignal: AbortSignal | undefined;

    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      capturedSignal = init?.signal ?? undefined;
      return new Promise<Response>((_resolve, reject) => {
        capturedSignal?.addEventListener('abort', () => {
          reject(capturedSignal?.reason ?? new DOMException('Timeout', 'TimeoutError'));
        });
      });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const promise = fetchLessonPlan({track: SAMPLE_TRACK});
    const rejection = expect(promise).rejects.toMatchObject({name: 'TimeoutError'});

    await vi.advanceTimersByTimeAsync(LESSON_PLAN_TIMEOUT_MS - 1);
    expect(capturedSignal?.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    expect(capturedSignal?.aborted).toBe(true);
    await rejection;
  });

  it('propaga mensagem de erro JSON do servidor e trata payload inválido', async () => {
    const errorFetch = vi
      .fn()
      .mockResolvedValue(makeResponse({error: 'Limite do Gemini atingido. Tente novamente mais tarde.'}, 429));
    globalThis.fetch = errorFetch as unknown as typeof fetch;

    await expect(fetchLessonPlan({track: SAMPLE_TRACK})).rejects.toThrow(
      'Limite do Gemini atingido. Tente novamente mais tarde.'
    );

    const invalidFetch = vi.fn().mockResolvedValue(makeResponse('not-json', 200));
    globalThis.fetch = invalidFetch as unknown as typeof fetch;

    await expect(fetchLessonPlan({track: SAMPLE_TRACK})).rejects.toThrow('Resposta inválida do servidor.');
  });
});
