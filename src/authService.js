import { hashPassword, signSessionToken, verifyPassword, verifySessionToken } from './cryptoUtils.js';

const USERNAME_RE = /^[a-zA-Z0-9._-]{4,40}$/;
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

const ROLE_MODULES = {
  ADMINISTRADOR: {
    titulo: 'Panel de Administración',
    descripcion: 'Gestión integral del gimnasio: socios, entrenadores, planes, pagos, alertas y auditoría.',
    modulos: ['Gestión de Socios y Entrenadores', 'Planes y Suscripciones', 'Pagos y Facturación', 'Horas Pico y Rendimiento', 'Auditoría y Alertas']
  },
  ENTRENADOR: {
    titulo: 'Portal del Entrenador',
    descripcion: 'Consulta tus socios asignados, horarios, zonas y disponibilidad de cupos.',
    modulos: ['Mis Socios Asignados', 'Mis Horarios y Cupos', 'Especialidades y Sesiones']
  },
  SOCIO: {
    titulo: 'Portal del Socio',
    descripcion: 'Revisa tu suscripción vigente, entrenador asignado, pagos y asistencias.',
    modulos: ['Mi Suscripción Actual', 'Mi Entrenador Asignado', 'Historial de Pagos', 'Mi Registro de Asistencias']
  }
};

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function parseCedula(rawCedula) {
  const cleaned = String(rawCedula ?? '').trim();
  if (!/^\d{6,9}$/.test(cleaned)) {
    throw createHttpError(400, 'La cédula debe contener entre 6 y 9 dígitos numéricos.');
  }
  return Number(cleaned);
}

/**
 * Servicio de autenticación y registro con verificación de cédula.
 */
export class AuthService {
  constructor(store, sessionSecret = process.env.SESSION_SECRET || 'gimnasio-dev-secret-cambiar-en-produccion') {
    this.store = store;
    this.sessionSecret = sessionSecret;
  }

  async checkCedula(rawCedula) {
    const cedula = parseCedula(rawCedula);
    return this.store.verifyCedula(cedula);
  }

  async register({ cedula, nombreUsuario, correo, password, confirmPassword }) {
    const parsedCedula = parseCedula(cedula);
    const username = String(nombreUsuario ?? '').trim();
    const email = String(correo ?? '').trim().toLowerCase();
    const pass = String(password ?? '');
    const confirm = String(confirmPassword ?? '');

    if (!USERNAME_RE.test(username)) {
      throw createHttpError(400, 'El usuario debe tener entre 4 y 40 caracteres (letras, números, ., _, -).');
    }
    if (!EMAIL_RE.test(email)) {
      throw createHttpError(400, 'Ingresa un correo electrónico válido.');
    }
    if (pass.length < 8) {
      throw createHttpError(400, 'La contraseña debe tener al menos 8 caracteres.');
    }
    if (pass !== confirm) {
      throw createHttpError(400, 'Las contraseñas no coinciden.');
    }

    const passwordHash = hashPassword(pass);
    return this.store.registerCredentials({
      cedula: parsedCedula,
      nombreUsuario: username,
      correoLogin: email,
      passwordHash
    });
  }

  async login({ identificador, password }) {
    const id = String(identificador ?? '').trim();
    const pass = String(password ?? '');

    if (!id || !pass) {
      throw createHttpError(400, 'Debes ingresar tu usuario/correo/cédula y tu contraseña.');
    }

    const user = await this.store.findUserForLogin(id);
    if (!user) {
      throw createHttpError(401, 'Credenciales inválidas.');
    }

    if (user.estadoCuenta === 'INACTIVA') {
      throw createHttpError(403, 'Tu cuenta está inactiva. Contacta al administrador.');
    }

    if (user.estadoPersona !== 'ACTIVO') {
      throw createHttpError(403, `Tu ficha en el gimnasio está en estado ${user.estadoPersona}.`);
    }

    if (user.estadoCuenta === 'BLOQUEADA' && user.bloqueadoHasta && new Date(user.bloqueadoHasta) > new Date()) {
      throw createHttpError(423, 'Cuenta bloqueada temporalmente por múltiples intentos fallidos. Intenta más tarde.');
    }

    const valid = verifyPassword(pass, user.passwordHash);
    const outcome = await this.store.recordLoginAttempt(user.idUsuario, valid);

    if (!valid) {
      if (outcome?.estadoCuenta === 'BLOQUEADA') {
        throw createHttpError(423, 'Cuenta bloqueada por 15 minutos tras 5 intentos fallidos.');
      }
      const restantes = Math.max(0, 5 - (outcome?.intentosFallidos ?? 0));
      throw createHttpError(401, `Credenciales inválidas. Intentos restantes antes de bloqueo: ${restantes}.`);
    }

    const sessionUser = {
      idUsuario: user.idUsuario,
      nombreUsuario: user.nombreUsuario,
      correoLogin: user.correoLogin,
      rol: user.rol,
      cedulaAsociada: user.cedulaAsociada,
      nombreCompleto: user.nombreCompleto
    };

    const token = signSessionToken(
      { ...sessionUser, exp: Date.now() + 8 * 60 * 60 * 1000 },
      this.sessionSecret
    );

    return {
      token,
      usuario: sessionUser,
      vistaAnsi: ROLE_MODULES[user.rol]
    };
  }

  verifyToken(token) {
    const payload = verifySessionToken(token, this.sessionSecret);
    if (!payload) return null;
    return {
      usuario: {
        idUsuario: payload.idUsuario,
        nombreUsuario: payload.nombreUsuario,
        correoLogin: payload.correoLogin,
        rol: payload.rol,
        cedulaAsociada: payload.cedulaAsociada,
        nombreCompleto: payload.nombreCompleto
      },
      vistaAnsi: ROLE_MODULES[payload.rol]
    };
  }
}
