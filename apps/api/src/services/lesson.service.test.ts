import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {describe, it, expect} from 'vitest';
import {createLessonService} from './lesson.service.js';

const demo = {title: 'Demo Song', artist: 'Demo Artist', album: 'Demo Album', duration: 120};

describe('LessonService', () => {
  it('envia contexto, rejeita JSON incompleto e reutiliza cache após reiniciar', async () => {
    const cacheDir = await mkdtemp(join(tmpdir(), 'lyricflow-'));
    try {
      const card = {
        sentido: 'Um convite.',
        escuta: 'Ouça a sílaba forte.',
        registro: 'Conversa informal.',
        nivel: 'cotidiano',
        exemplos: ['Come along. — Venha junto.', 'Join us. — Junte-se a nós.']
      };
      let calls = 0;
      const request = (async (url: string | URL | Request, options?: RequestInit) => {
        const href = String(url);
        if (href.includes('lrclib.net')) {
          expect(href).toContain('track_name=Demo+Song');
          return Response.json({syncedLyrics: '[00:00]Before\n[00:02]Come along\n[00:04]After'});
        }
        calls++;
        const parsedBody = JSON.parse(String(options?.body));
        const context = JSON.parse(parsedBody.contents[0].parts[0].text);
        expect([context.anterior, context.alvo, context.seguinte]).toEqual(['Before', 'Come along', 'After']);
        return Response.json({candidates: [{content: {parts: [{text: JSON.stringify(calls === 1 ? {} : card)}]}}]});
      }) as typeof fetch;

      const service = createLessonService({request, key: 'fixture', cacheDir});
      await expect(service.analyze({track: demo, index: 1})).rejects.toThrow(/incompleta/);
      expect(await Promise.all([service.analyze({track: demo, index: 1}), service.analyze({track: demo, index: 1})])).toEqual([
        card,
        card
      ]);

      const restarted = createLessonService({request, key: '', cacheDir});
      expect(await restarted.analyze({track: demo, index: 1})).toEqual(card);
      await expect(restarted.analyze({track: demo, index: 0})).rejects.toThrow(/GEMINI_API_KEY/);
      await expect(service.analyze({track: demo, index: 5})).rejects.toThrow(/indisponível/);
      await expect(service.analyze({track: {title: '', artist: ''}, index: 0})).rejects.toThrow(/música válida/);
      expect(calls).toBe(2);
    } finally {
      await rm(cacheDir, {recursive: true, force: true});
    }
  });

  it('usa fallback /api/search da LRCLIB em faixa remasterizada e escolhe melhor duração', async () => {
    const cacheDir = await mkdtemp(join(tmpdir(), 'lyricflow-'));
    try {
      const urls: string[] = [];
      const request = (async (url: string | URL | Request) => {
        const href = String(url);
        urls.push(href);
        if (href.includes('/api/get?')) return new Response(null, {status: 404});
        if (href.includes('/api/search?')) {
          expect(href).toContain('track_name=Demo+Song');
          expect(href).toContain('artist_name=Demo+Artist');
          return Response.json([
            {trackName: 'Demo Song', artistName: 'Demo Artist', duration: 240, syncedLyrics: '[00:01]Wrong version'},
            {
              trackName: 'Demo Song',
              artistName: 'Demo Artist',
              duration: 121,
              syncedLyrics: '[00:01]Right version\n[00:04]Second line'
            }
          ]);
        }
        throw new Error('URL inesperada: ' + href);
      }) as typeof fetch;

      const service = createLessonService({request, key: 'fixture', cacheDir});
      const rows = await service.getRows({
        title: 'Demo Song (2011 Remaster)',
        artist: 'Demo Artist, Guest',
        album: 'Deluxe',
        duration: 120
      });
      expect(urls).toHaveLength(2);
      expect(rows.map(r => r.text)).toEqual(['Right version', 'Second line']);
    } finally {
      await rm(cacheDir, {recursive: true, force: true});
    }
  });

  it('usa fallbackModel configurável quando o modelo principal retorna 503', async () => {
    const cacheDir = await mkdtemp(join(tmpdir(), 'lyricflow-'));
    try {
      const calledModels: string[] = [];
      const card = {
        sentido: 'S',
        escuta: 'E',
        registro: 'R',
        nivel: 'cotidiano',
        exemplos: ['A — a', 'B — b']
      };
      const request = (async (url: string | URL | Request) => {
        calledModels.push(String(url));
        if (calledModels.length === 1) return new Response(null, {status: 503});
        return Response.json({candidates: [{content: {parts: [{text: JSON.stringify(card)}]}}]});
      }) as typeof fetch;

      const service = createLessonService({
        request,
        key: 'fixture',
        model: 'primary-model',
        fallbackModel: 'custom-fallback',
        cacheDir
      });
      const res = await service.analyze({track: demo, index: 0, byStanza: false, target: 'Hello world'});
      expect(res).toEqual(card);
      expect(calledModels[0]).toContain('primary-model');
      expect(calledModels[1]).toContain('custom-fallback');
    } finally {
      await rm(cacheDir, {recursive: true, force: true});
    }
  });
});
