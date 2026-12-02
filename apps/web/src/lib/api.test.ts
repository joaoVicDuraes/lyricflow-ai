import {afterEach, describe, it, expect, vi} from 'vitest';
import type {Track} from '@lyricflow/shared';
import {fetchLyrics, fetchStanzaAnalysis, fetchVerseAnalysis, safeImageUrl} from './api.js';

const originalFetch = globalThis.fetch;

const sampleTrack: Track = {
  id: 'track-1',
  title: 'Count on Me',
  artist: 'Bruno Mars',
  album: 'Doo-Wops & Hooligans',
  duration: 197,
  cover: 'https://i.scdn.co/image/demo',
  uri: 'spotify:track:demo'
};

afterEach(() => {
  vi.restoreAllMocks();
  globalThis.fetch = originalFetch;
});

describe('API client (apps/web/src/lib/api.ts)', () => {
  it('fetchLyrics envia apenas TrackInput normalizado e retorna LyricRow[]', async () => {
    let capturedUrl = '';
    let capturedBody: Record<string, unknown> | null = null;
    globalThis.fetch = vi.fn(async (url, init) => {
      capturedUrl = String(url);
      capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return Response.json([{start: 1.5, text: 'You can count on me', stanza: 0}]);
    }) as unknown as typeof fetch;

    const rows = await fetchLyrics(sampleTrack);
    expect(capturedUrl).toBe('/api/lyrics');
    expect(capturedBody).toEqual({
      track: {
        id: 'track-1',
        title: 'Count on Me',
        artist: 'Bruno Mars',
        album: 'Doo-Wops & Hooligans',
        duration: 197
      }
    });
    expect(rows).toEqual([{start: 1.5, text: 'You can count on me', stanza: 0}]);
  });

  it('fetchStanzaAnalysis e fetchVerseAnalysis enviam contratos corretos para /api/analysis', async () => {
    const requests: Array<{url: string; body: Record<string, unknown>}> = [];
    globalThis.fetch = vi.fn(async (url, init) => {
      requests.push({
        url: String(url),
        body: JSON.parse(String(init?.body)) as Record<string, unknown>
      });
      return Response.json({
        sentido: 'Apoio entre amigos.',
        escuta: 'Linking em count on.',
        registro: 'Cotidiano.',
        nivel: 'cotidiano',
        exemplos: [
          {en: 'Count on me.', pt: 'Conte comigo.'},
          {en: 'I am here.', pt: 'Estou aqui.'}
        ]
      });
    }) as unknown as typeof fetch;

    await fetchStanzaAnalysis(sampleTrack, 2, ['Line 1', 'Line 2']);
    await fetchVerseAnalysis(sampleTrack, 4, 'Target line', 'Before line', 'After line');

    expect(requests).toHaveLength(2);
    expect(requests[0]).toEqual({
      url: '/api/analysis',
      body: {
        track: {
          id: 'track-1',
          title: 'Count on Me',
          artist: 'Bruno Mars',
          album: 'Doo-Wops & Hooligans',
          duration: 197
        },
        index: 2,
        byStanza: true,
        verses: ['Line 1', 'Line 2']
      }
    });
    expect(requests[1]).toEqual({
      url: '/api/analysis',
      body: {
        track: {
          id: 'track-1',
          title: 'Count on Me',
          artist: 'Bruno Mars',
          album: 'Doo-Wops & Hooligans',
          duration: 197
        },
        index: 4,
        byStanza: false,
        target: 'Target line',
        before: 'Before line',
        after: 'After line'
      }
    });
  });

  it('propaga mensagem de erro da API e trata resposta não-JSON/vazia', async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({error: 'Limite do Gemini atingido.'}), {
        status: 429,
        headers: {'Content-Type': 'application/json'}
      })
    ) as unknown as typeof fetch;
    await expect(fetchLyrics(sampleTrack)).rejects.toThrow('Limite do Gemini atingido.');

    globalThis.fetch = vi.fn(async () => new Response('Bad Gateway', {status: 502})) as unknown as typeof fetch;
    await expect(fetchLyrics(sampleTrack)).rejects.toThrow('Servidor da API indisponível.');

    globalThis.fetch = vi.fn(async () => new Response('', {status: 200})) as unknown as typeof fetch;
    await expect(fetchLyrics(sampleTrack)).rejects.toThrow('Resposta inválida do servidor.');
  });

  it('safeImageUrl aceita apenas http(s) e bloqueia URLs inseguras', () => {
    expect(safeImageUrl('https://i.scdn.co/image/abc')).toBe('https://i.scdn.co/image/abc');
    expect(safeImageUrl('http://127.0.0.1:4173/cover.png')).toBe('http://127.0.0.1:4173/cover.png');
    expect(safeImageUrl('javascript:alert(1)')).toBe('');
    expect(safeImageUrl('data:image/png;base64,abc')).toBe('');
    expect(safeImageUrl('')).toBe('');
    expect(safeImageUrl(undefined)).toBe('');
  });
});
