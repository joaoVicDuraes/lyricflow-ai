import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createLessonService} from './analysis.js';
const lesson = createLessonService();
const assets = new Map([['/', 'index.html'], ['/index.html', 'index.html'], ['/style.css','style.css'], ['/app.js','app.js'], ['/lesson.js','lesson.js'], ['/spotify.js','spotify.js'], ['/game.js','game.js']]);
const types = {html:'text/html',css:'text/css',js:'text/javascript'};
const port = Number(process.env.PORT || 4173);

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > 65536) { reject(Object.assign(new Error('Requisição muito grande.'), {status:413})); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch { reject(Object.assign(new Error('Corpo inválido.'), {status:400})); }
    });
    req.on('error', reject);
  });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const localPort = req.socket.localPort;
  const expectedHost = '127.0.0.1:' + localPort;
  if (!url.pathname.startsWith('/api/') && (req.method === 'GET' || req.method === 'HEAD') && req.headers.host === 'localhost:' + localPort) {
    res.writeHead(302, {Location: 'http://' + expectedHost + url.pathname + url.search}).end();
    return;
  }
  if (url.pathname.startsWith('/api/')) {
    const reply = (status, value) => res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}).end(JSON.stringify(value));
    try {
      if (req.method !== 'POST') return reply(405,{error:'Use POST.'});
      const origin = 'http://' + expectedHost;
      if (req.headers.origin !== origin || req.headers.host !== expectedHost) return reply(403,{error:'Abra a aula pelo endereço local do servidor.'});
      const body = await readBody(req);
      if (url.pathname === '/api/lyrics') return reply(200, await lesson.getRows(body.track));
      if (url.pathname === '/api/analysis') {
        return reply(200, await lesson.analyze({
          track: body.track, index: Number(body.index), byStanza: Boolean(body.byStanza),
          verses: body.verses, target: body.target, before: body.before, after: body.after
        }));
      }
      return reply(404,{error:'Rota inexistente.'});
    } catch (error) { return reply(error.status || 502,{error:error.status ? error.message : 'Falha ao carregar a análise. Tente novamente.'}); }
  }
  const file = assets.get(req.url.split('?')[0]);
  if (!file) { res.writeHead(404).end(); return; }
  try {
    const body = await readFile(new URL('./dist/' + file, import.meta.url));
    res.writeHead(200, {'Content-Type': types[file.split('.').pop()] + '; charset=utf-8'}).end(body);
  } catch { res.writeHead(500).end(); }
});

let requestedPort = port;
server.on('error', error => {
  if (error.code === 'EADDRINUSE' && !process.env.PORT && requestedPort < 4183) {
    requestedPort++;
    server.listen(requestedPort, '127.0.0.1');
    return;
  }
  console.error('Falha ao iniciar o LyricFlow na porta ' + requestedPort + ': ' + error.message);
  process.exitCode = 1;
});
server.on('listening', () => {
  console.log('LyricFlow AI em http://127.0.0.1:' + server.address().port);
});
server.listen(requestedPort, '127.0.0.1');
