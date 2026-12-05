import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import Fastify, {type FastifyInstance} from 'fastify';
import fastifyStatic from '@fastify/static';
import {ZodError} from 'zod';
import {analysisRequestSchema, lessonPlanRequestSchema, lyricsRequestSchema} from './schemas/lesson.schemas.js';
import {createLessonService, HttpError, type LessonService} from './services/lesson.service.js';

export interface BuildAppOptions {
  lessonService?: LessonService;
  serveStatic?: boolean;
  webDistDir?: string;
}

const DEFAULT_WEB_DIST = fileURLToPath(new URL('../../web/dist', import.meta.url));
const LOCAL_ORIGIN_RE = /^http:\/\/127\.0\.0\.1:\d+$/;
const LOCAL_HOST_RE = /^127\.0\.0\.1:\d+$/;

export function buildApp({
  lessonService = createLessonService(),
  serveStatic = false,
  webDistDir = DEFAULT_WEB_DIST
}: BuildAppOptions = {}): FastifyInstance {
  const app = Fastify({bodyLimit: 65536, logger: false});

  // Redireciona localhost:<porta> para 127.0.0.1:<porta> em GET/HEAD fora da API.
  app.addHook('onRequest', async (req, reply) => {
    const rawUrl = req.url;
    if (!rawUrl.startsWith('/api/') && (req.method === 'GET' || req.method === 'HEAD')) {
      const host = req.headers.host || '';
      const match = /^localhost:(\d+)$/.exec(host);
      if (match) {
        const parsed = new URL(rawUrl, 'http://127.0.0.1');
        return reply.redirect(`http://127.0.0.1:${match[1]}${parsed.pathname}${parsed.search}`, 302);
      }
    }
  });

  // Proteção anti-CSRF local nas rotas POST /api/*
  app.addHook('preHandler', async (req, reply) => {
    if (!req.url.startsWith('/api/') || req.method !== 'POST') return;
    const origin = req.headers.origin;
    const host = req.headers.host || '';
    if (!origin || !LOCAL_ORIGIN_RE.test(origin) || !LOCAL_HOST_RE.test(host)) {
      return reply
        .code(403)
        .header('Cache-Control', 'no-store')
        .send({error: 'Abra a aula pelo endereço local do servidor (127.0.0.1).'});
    }
  });

  app.get('/api/health', async (_req, reply) => {
    return reply.header('Cache-Control', 'no-store').send({status: 'ok', service: 'lyricflow-api'});
  });

  app.post('/api/lyrics', async (req, reply) => {
    const body = lyricsRequestSchema.parse(req.body);
    const rows = await lessonService.getRows(body.track);
    return reply.header('Cache-Control', 'no-store').send(rows);
  });

  app.post('/api/analysis', async (req, reply) => {
    const body = analysisRequestSchema.parse(req.body);
    const card = await lessonService.analyze(body);
    return reply.header('Cache-Control', 'no-store').send(card);
  });

  app.post('/api/lesson-plan', async (req, reply) => {
    const body = lessonPlanRequestSchema.parse(req.body);
    const plan = await lessonService.generateLessonPlan(body);
    return reply.header('Cache-Control', 'no-store').send(plan);
  });

  app.setErrorHandler((error, _req, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (error instanceof ZodError) {
      const first = error.issues[0]?.message || 'Dados inválidos na requisição.';
      return reply.code(400).send({error: first});
    }
    if (error instanceof HttpError) {
      return reply.code(error.status).send({error: error.message});
    }
    const status = (error as {statusCode?: number}).statusCode;
    if (status === 413) {
      return reply.code(413).send({error: 'Requisição muito grande.'});
    }
    if (status === 400) {
      return reply.code(400).send({error: 'Corpo inválido.'});
    }
    return reply.code(502).send({error: 'Falha ao carregar a análise. Tente novamente.'});
  });

  if (serveStatic && existsSync(webDistDir)) {
    app.register(fastifyStatic, {
      root: webDistDir,
      prefix: '/'
    });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/')) {
        return reply.code(404).send({error: 'Rota inexistente.'});
      }
      return reply.sendFile('index.html');
    });
  } else {
    app.setNotFoundHandler((_req, reply) => {
      return reply.code(404).send({error: 'Rota inexistente.'});
    });
  }

  return app;
}
