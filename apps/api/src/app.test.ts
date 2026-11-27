import {describe, it, expect} from 'vitest';
import {buildApp} from './app.js';
import type {LessonService} from './services/lesson.service.js';

const mockService: LessonService = {
  async getRows() {
    return [{start: 1, text: 'Hello world', stanza: 0}];
  },
  async analyze() {
    return {
      sentido: 'Saudação.',
      escuta: 'Som direto.',
      registro: 'Cotidiano.',
      nivel: 'cotidiano',
      exemplos: ['Hello! — Olá!', 'World — Mundo']
    };
  }
};

describe('Fastify API routes', () => {
  it('responde /api/health e bloqueia POST de origem externa com 403', async () => {
    const app = buildApp({lessonService: mockService});
    const health = await app.inject({method: 'GET', url: '/api/health'});
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({status: 'ok', service: 'lyricflow-api'});

    const blocked = await app.inject({
      method: 'POST',
      url: '/api/lyrics',
      headers: {host: '127.0.0.1:4174', origin: 'https://evil.example'},
      payload: {track: {title: 'Test', artist: 'Artist'}}
    });
    expect(blocked.statusCode).toBe(403);
    await app.close();
  });

  it('valida payload com Zod e retorna letras/análise para origem local', async () => {
    const app = buildApp({lessonService: mockService});
    const invalid = await app.inject({
      method: 'POST',
      url: '/api/lyrics',
      headers: {host: '127.0.0.1:4174', origin: 'http://127.0.0.1:4173'},
      payload: {track: {title: '', artist: ''}}
    });
    expect(invalid.statusCode).toBe(400);

    const ok = await app.inject({
      method: 'POST',
      url: '/api/lyrics',
      headers: {host: '127.0.0.1:4174', origin: 'http://127.0.0.1:4173'},
      payload: {track: {title: 'Song', artist: 'Artist'}}
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toEqual([{start: 1, text: 'Hello world', stanza: 0}]);

    const analysis = await app.inject({
      method: 'POST',
      url: '/api/analysis',
      headers: {host: '127.0.0.1:4174', origin: 'http://127.0.0.1:4173'},
      payload: {track: {title: 'Song', artist: 'Artist'}, index: 0, byStanza: false, target: 'Hello world'}
    });
    expect(analysis.statusCode).toBe(200);
    expect(analysis.json().nivel).toBe('cotidiano');
    await app.close();
  });

  it('redireciona localhost para 127.0.0.1 em GET fora da API', async () => {
    const app = buildApp({lessonService: mockService});
    const res = await app.inject({
      method: 'GET',
      url: '/?code=abc',
      headers: {host: 'localhost:4173'}
    });
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe('http://127.0.0.1:4173/?code=abc');
    await app.close();
  });
});
