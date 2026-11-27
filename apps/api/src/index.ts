import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {buildApp} from './app.js';

const isDevApi = process.env.API_DEV === '1' || process.argv.includes('--dev');
const webDistDir = fileURLToPath(new URL('../../web/dist', import.meta.url));
const serveStatic = !isDevApi && existsSync(webDistDir);

const basePort = Number(process.env.API_PORT || process.env.PORT || (serveStatic ? 4173 : 4174));
const maxPort = process.env.API_PORT || process.env.PORT ? basePort : basePort + 10;

async function start() {
  const app = buildApp({serveStatic, webDistDir});
  for (let port = basePort; port <= maxPort; port++) {
    try {
      await app.listen({port, host: '127.0.0.1'});
      const label = serveStatic ? 'LyricFlow AI em' : 'LyricFlow API em';
      console.log(`${label} http://127.0.0.1:${port}`);
      return;
    } catch (error) {
      const err = error as NodeJS.ErrnoException;
      if (err.code === 'EADDRINUSE' && port < maxPort) continue;
      console.error(`Falha ao iniciar o LyricFlow na porta ${port}: ${err.message}`);
      process.exitCode = 1;
      return;
    }
  }
}

start();
