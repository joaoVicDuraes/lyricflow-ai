import type {LyricRow, StanzaAnalysis, Track, TrackInput, VerseAnalysis} from '@lyricflow/shared';

function toTrackPayload(track: Track): TrackInput {
  return {
    id: track.id,
    title: track.title,
    artist: track.artist,
    album: track.album,
    duration: track.duration
  };
}

async function postJson<T>(path: string, body: unknown, timeoutMs = 20000): Promise<T> {
  const res = await fetch(path, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs)
  });
  const text = await res.text();
  let data: (T & {error?: string}) | null = null;
  if (text) {
    try {
      data = JSON.parse(text) as T & {error?: string};
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    throw new Error(data?.error || 'Servidor da API indisponível. Verifique o terminal.');
  }
  if (data === null) {
    throw new Error('Resposta inválida do servidor.');
  }
  return data;
}

export function fetchLyrics(track: Track): Promise<LyricRow[]> {
  return postJson<LyricRow[]>('/api/lyrics', {track: toTrackPayload(track)}, 20000);
}

export function fetchStanzaAnalysis(track: Track, stanzaId: number, verses: string[]): Promise<StanzaAnalysis> {
  return postJson<StanzaAnalysis>(
    '/api/analysis',
    {track: toTrackPayload(track), index: stanzaId, byStanza: true, verses},
    50000
  );
}

export function fetchVerseAnalysis(
  track: Track,
  index: number,
  target: string,
  before: string,
  after: string
): Promise<VerseAnalysis> {
  return postJson<VerseAnalysis>(
    '/api/analysis',
    {track: toTrackPayload(track), index, byStanza: false, target, before, after},
    50000
  );
}

export function safeImageUrl(url: string | undefined): string {
  return typeof url === 'string' && /^https?:\/\//i.test(url) ? url : '';
}
