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

      if (req.method === 'GET' && url.pathname === '/api/portal/socio') {
        const result = await authService.getMemberPortal(getBearerToken(req));
        sendJson(res, 200, result);
        return;
      }

      const memberSubscriptionMatch = url.pathname.match(/^\/api\/portal\/socio\/suscripciones\/(\d+)$/);
      if (req.method === 'DELETE' && memberSubscriptionMatch) {
        const result = await authService.cancelMemberSubscription(
          getBearerToken(req),
          memberSubscriptionMatch[1]
        );
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/portal/entrenador') {
        const result = await authService.getTrainerPortal(getBearerToken(req));
        sendJson(res, 200, result);
        return;
      }

      const trainerAssignmentMatch = url.pathname.match(/^\/api\/portal\/entrenador\/sesiones\/(\d+)$/);
      if (req.method === 'PUT' && trainerAssignmentMatch) {
        const body = await readJsonBody(req);
        const result = await authService.updateTrainerAssignment(
          getBearerToken(req),
          trainerAssignmentMatch[1],
          body
        );
        sendJson(res, 200, result);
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

      if (req.method === 'POST' && url.pathname === '/api/admin/planes') {
        const body = await readJsonBody(req);
        const result = await authService.saveAdminPlan(getBearerToken(req), body);
        sendJson(res, 201, result);
        return;
      }

      const adminPlanMatch = url.pathname.match(/^\/api\/admin\/planes\/(\d+)$/);
      if (req.method === 'PUT' && adminPlanMatch) {
        const body = await readJsonBody(req);
        const result = await authService.saveAdminPlan(
          getBearerToken(req),
          { ...body, idPlan: adminPlanMatch[1] }
        );
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/admin/especialidades') {
        const result = await authService.listAdminSpecialties(getBearerToken(req));
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/admin/especialidades') {
        const body = await readJsonBody(req);
        const result = await authService.saveAdminSpecialty(getBearerToken(req), body);
        sendJson(res, 201, result);
        return;
      }

      const adminSpecialtyMatch = url.pathname.match(/^\/api\/admin\/especialidades\/(\d+)$/);
      if (req.method === 'PUT' && adminSpecialtyMatch) {
        const body = await readJsonBody(req);
        const result = await authService.saveAdminSpecialty(
          getBearerToken(req),
          { ...body, idEspecialidad: adminSpecialtyMatch[1] }
        );
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/admin/certificaciones') {
        const result = await authService.listAdminTrainerCertifications(getBearerToken(req));
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/admin/certificaciones') {
        const body = await readJsonBody(req);
        const result = await authService.saveAdminTrainerCertification(getBearerToken(req), body);
        sendJson(res, 201, result);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/admin/horarios') {
        const result = await authService.listAdminSchedules(getBearerToken(req));
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/admin/horarios') {
        const body = await readJsonBody(req);
        const result = await authService.saveAdminSchedule(getBearerToken(req), body);
        sendJson(res, 201, result);
        return;
      }

      const adminScheduleMatch = url.pathname.match(/^\/api\/admin\/horarios\/(\d+)$/);
      if (req.method === 'PUT' && adminScheduleMatch) {
        const body = await readJsonBody(req);
        const result = await authService.saveAdminSchedule(
          getBearerToken(req),
          { ...body, idHorario: adminScheduleMatch[1] }
        );
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/admin/asignaciones') {
        const result = await authService.listAdminAssignments(getBearerToken(req));
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/admin/asignaciones') {
        const body = await readJsonBody(req);
        const result = await authService.createAdminAssignment(getBearerToken(req), body);
        sendJson(res, 201, result);
        return;
      }

      const adminAssignmentMatch = url.pathname.match(/^\/api\/admin\/asignaciones\/(\d+)$/);
      if (req.method === 'PUT' && adminAssignmentMatch) {
        const body = await readJsonBody(req);
        const result = await authService.updateAdminAssignment(
          getBearerToken(req),
          adminAssignmentMatch[1],
          body
        );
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

      const adminSubscriptionMatch = url.pathname.match(/^\/api\/admin\/suscripciones\/(\d+)$/);
      if (req.method === 'DELETE' && adminSubscriptionMatch) {
        const result = await authService.cancelAdminSubscription(
          getBearerToken(req),
          adminSubscriptionMatch[1]
        );
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/admin/asistencias') {
        const result = await authService.listAdminAttendance(getBearerToken(req));
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/admin/asistencias/entrada') {
        const body = await readJsonBody(req);
        const result = await authService.registerAdminEntry(getBearerToken(req), body);
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/admin/asistencias/salida') {
        const body = await readJsonBody(req);
        const result = await authService.registerAdminExit(getBearerToken(req), body.cedulaSocio);
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/admin/horas-pico') {
        const result = await authService.listAdminPeakHours(getBearerToken(req));
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/admin/analitica') {
        const result = await authService.listAdminAnalytics(getBearerToken(req));
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/admin/auditoria') {
        const result = await authService.listAdminAudit(getBearerToken(req));
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/admin/alertas') {
        const result = await authService.listAdminAlerts(getBearerToken(req));
        sendJson(res, 200, result);
        return;
      }

      const adminAlertMatch = url.pathname.match(/^\/api\/admin\/alertas\/(\d+)$/);
      if (req.method === 'PATCH' && adminAlertMatch) {
        const body = await readJsonBody(req);
        const result = await authService.updateAdminAlert(
          getBearerToken(req),
          adminAlertMatch[1],
          body.estadoAlerta
        );
        sendJson(res, 200, result);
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
  const authService = new AuthService(store);
  if (process.env.ADMIN_DEFAULT_PASSWORD) {
    const result = await authService.bootstrapDefaultAdministrator(process.env.ADMIN_DEFAULT_PASSWORD);
    if (result.created) {
      console.log('Cuenta inicial del administrador "admin" creada.');
    }
  }
  const server = createAppServer(authService);
  server.listen(port, () => {
    const mode = process.env.DB_DRIVER === 'mysql' ? 'MySQL' : 'Memoria (desarrollo)';
    console.log(`Servidor de Gimnasio iniciado en http://localhost:${port} [Modo BD: ${mode}]`);
  });
}
