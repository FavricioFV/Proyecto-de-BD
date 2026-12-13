import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AuthService } from './authService.js';
import { MemoryAuthStore } from './memoryAuthStore.js';
import { MysqlAuthStore } from './mysqlAuthStore.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const PUBLIC_DIR = resolve(__dirname, '../public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function getBearerToken(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7) : '';
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error('JSON inválido en la solicitud.');
    err.statusCode = 400;
    throw err;
  }
}

async function serveStaticFile(res, urlPath) {
  const safePath = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const fullPath = resolve(PUBLIC_DIR, safePath);
  if (!fullPath.startsWith(PUBLIC_DIR)) {
    sendJson(res, 403, { error: 'Acceso denegado.' });
    return;
  }

  try {
    const content = await readFile(fullPath);
    const mime = MIME_TYPES[extname(fullPath)] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': mime });
    res.end(content);
  } catch {
    sendJson(res, 404, { error: 'Recurso no encontrado.' });
  }
}

/**
 * Crea el servidor HTTP de autenticación sin iniciar la escucha en puerto.
 */
export function createAppServer(authService) {
  return createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://localhost');

    try {
      if (req.method === 'POST' && url.pathname === '/api/auth/verificar-cedula') {
        const body = await readJsonBody(req);
        const result = await authService.checkCedula(body.cedula);
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/auth/registro') {
        const body = await readJsonBody(req);
        const result = await authService.register(body);
        sendJson(res, 201, result);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/auth/login') {
        const body = await readJsonBody(req);
        const result = await authService.login(body);
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/auth/sesion') {
        const token = getBearerToken(req);
        const session = authService.verifyToken(token);
        if (!session) {
          sendJson(res, 401, { error: 'Sesión inválida o expirada.' });
          return;
        }
        sendJson(res, 200, session);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/admin/personas') {
        const result = await authService.listAdminPeople(getBearerToken(req));
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/admin/personas') {
        const body = await readJsonBody(req);
        const result = await authService.createAdminPerson(getBearerToken(req), body);
        sendJson(res, 201, result);
        return;
      }

      const adminPersonMatch = url.pathname.match(/^\/api\/admin\/personas\/(\d+)$/);
      if (req.method === 'PUT' && adminPersonMatch) {
        const body = await readJsonBody(req);
        const result = await authService.updateAdminPerson(
          getBearerToken(req),
          adminPersonMatch[1],
          body
        );
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/admin/planes') {
        const result = await authService.listAdminPlans(getBearerToken(req));
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/admin/suscripciones') {
        const result = await authService.listAdminSubscriptions(getBearerToken(req));
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/admin/suscripciones') {
        const body = await readJsonBody(req);
        const result = await authService.contractAdminPlan(getBearerToken(req), body);
        sendJson(res, 201, result);
        return;
      }

      if (req.method === 'GET') {
        await serveStaticFile(res, url.pathname);
        return;
      }

      sendJson(res, 405, { error: 'Método no permitido.' });
    } catch (err) {
      sendJson(res, err.statusCode || 500, { error: err.message || 'Error interno del servidor.' });
    }
  });
}

async function createStore() {
  if (process.env.DB_DRIVER === 'mysql') {
    return MysqlAuthStore.createFromEnv(process.env);
  }
  return new MemoryAuthStore();
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT || 3000);
  const store = await createStore();
  const server = createAppServer(new AuthService(store));
  server.listen(port, () => {
    const mode = process.env.DB_DRIVER === 'mysql' ? 'MySQL' : 'Memoria (desarrollo)';
    console.log(`Servidor de Gimnasio iniciado en http://localhost:${port} [Modo BD: ${mode}]`);
  });
}
