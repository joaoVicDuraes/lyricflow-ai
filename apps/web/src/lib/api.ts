import type {
  AudioClipWindow,
  GuidedLessonPlanResponse,
  LyricRow,
  StanzaAnalysis,
  Track,
  TrackInput,
  VerseAnalysis
} from '@lyricflow/shared';

export const LESSON_PLAN_TIMEOUT_MS = 50000;

export interface LessonPlanAnchorPayload {
  rowIndex: number;
  text: string;
  before?: string;
  after?: string;
  clip?: AudioClipWindow;
  highlightPhrase?: string;
}

export interface FetchLessonPlanPayload {
  track: Track;
  anchors?: LessonPlanAnchorPayload[];
  seed?: number;
}

export interface FetchRequestOptions {
  signal?: AbortSignal;
}

function toTrackPayload(track: Track): TrackInput {
  return {
    id: track.id,
    title: track.title,
    artist: track.artist,
    album: track.album,
    duration: track.duration
  };
}

function createRequestSignal(
  timeoutMs: number,
  externalSignal?: AbortSignal
): {signal: AbortSignal; cleanup: () => void} {
  const controller = new AbortController();
  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason ?? new DOMException('Requisição cancelada.', 'AbortError'));
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      onExternalAbort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, {once: true});
    }
  }

  const timer = setTimeout(() => {
    controller.abort(new DOMException('Tempo limite excedido ao aguardar o servidor.', 'TimeoutError'));
  }, timeoutMs);

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  };
}

async function postJson<T>(
  path: string,
  body: unknown,
  timeoutMs = 20000,
  externalSignal?: AbortSignal
): Promise<T> {
  const {signal, cleanup} = createRequestSignal(timeoutMs, externalSignal);
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(body),
      signal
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
  } finally {
    cleanup();
  }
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

export function fetchLessonPlan(
  payload: FetchLessonPlanPayload,
  options?: FetchRequestOptions
): Promise<GuidedLessonPlanResponse> {
  const body: {
    track: TrackInput;
    anchors?: LessonPlanAnchorPayload[];
    seed?: number;
  } = {
    track: toTrackPayload(payload.track)
  };

  if (payload.anchors && payload.anchors.length > 0) {
    body.anchors = payload.anchors.map(anchor => ({
      rowIndex: anchor.rowIndex,
      text: anchor.text,
      ...(anchor.before ? {before: anchor.before} : {}),
      ...(anchor.after ? {after: anchor.after} : {}),
      ...(anchor.clip
        ? {
            clip: {
              start: anchor.clip.start,
              end: anchor.clip.end,
              rawStart: anchor.clip.rawStart,
              rawEnd: anchor.clip.rawEnd,
              paddingSec: anchor.clip.paddingSec
            }
          }
        : {}),
      ...(anchor.highlightPhrase ? {highlightPhrase: anchor.highlightPhrase} : {})
    }));
  }

  if (payload.seed !== undefined) {
    body.seed = payload.seed;
  }

  return postJson<GuidedLessonPlanResponse>(
    '/api/lesson-plan',
    body,
    LESSON_PLAN_TIMEOUT_MS,
    options?.signal
  );
}

export function safeImageUrl(url: string | undefined): string {
  return typeof url === 'string' && /^https?:\/\//i.test(url) ? url : '';
}
