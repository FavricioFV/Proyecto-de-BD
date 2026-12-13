import { hashPassword, signSessionToken, verifyPassword, verifySessionToken } from './cryptoUtils.js';

const USERNAME_RE = /^[a-zA-Z0-9._-]{4,40}$/;
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const PERSON_NAME_RE = /^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ ]{2,50}$/;
const PHONE_RE = /^[0-9]{4}-[0-9]{7}$/;
const PAYMENT_METHODS = ['EFECTIVO', 'TARJETA_DEBITO', 'TARJETA_CREDITO', 'TRANSFERENCIA', 'PAGO_MOVIL'];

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

function parseDate(value, label) {
  const date = String(value ?? '').trim();
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw createHttpError(400, `${label} debe ser una fecha válida.`);
  }
  return date;
}

function normalizeAdminPerson(rawPerson) {
  if (!rawPerson || typeof rawPerson !== 'object' || Array.isArray(rawPerson)) {
    throw createHttpError(400, 'Debes proporcionar los datos de la persona.');
  }

  const rol = String(rawPerson.rol ?? '').trim().toUpperCase();
  if (rol !== 'SOCIO' && rol !== 'ENTRENADOR') {
    throw createHttpError(400, 'El tipo de persona debe ser SOCIO o ENTRENADOR.');
  }

  const nombre = String(rawPerson.nombre ?? '').trim();
  const apellido = String(rawPerson.apellido ?? '').trim();
  const telefono = String(rawPerson.telefono ?? '').trim();
  const correoRaw = String(rawPerson.correo ?? '').trim().toLowerCase();
  const correo = correoRaw || null;
  const fechaNacimiento = parseDate(rawPerson.fechaNacimiento, 'La fecha de nacimiento');
  const genero = rol === 'SOCIO' ? String(rawPerson.genero ?? '').trim() : null;
  const direccionRaw = String(rawPerson.direccion ?? '').trim();
  const direccion = direccionRaw || null;
  const estadosPermitidos = rol === 'SOCIO'
    ? ['ACTIVO', 'INACTIVO', 'SUSPENDIDO']
    : ['ACTIVO', 'INACTIVO', 'LICENCIA'];
  const estado = String(rawPerson.estado ?? 'ACTIVO').trim().toUpperCase();
  const rawContacto = rawPerson.contacto;

  if (!PERSON_NAME_RE.test(nombre) || !PERSON_NAME_RE.test(apellido)) {
    throw createHttpError(400, 'Nombre y apellido deben tener entre 2 y 50 letras.');
  }
  if (!PHONE_RE.test(telefono)) {
    throw createHttpError(400, 'El teléfono debe tener el formato 0000-0000000.');
  }
  if (correo && (!EMAIL_RE.test(correo) || correo.length > 100)) {
    throw createHttpError(400, 'Ingresa un correo electrónico válido de hasta 100 caracteres.');
  }
  if (rol === 'SOCIO' && !['M', 'F', 'Otro'].includes(genero)) {
    throw createHttpError(400, 'Selecciona un género válido.');
  }
  if (direccion && direccion.length > 150) {
    throw createHttpError(400, 'La dirección no puede superar 150 caracteres.');
  }
  if (!estadosPermitidos.includes(estado)) {
    throw createHttpError(400, `El estado no es válido para el rol ${rol}.`);
  }
  if (!rawContacto || typeof rawContacto !== 'object' || Array.isArray(rawContacto)) {
    throw createHttpError(400, 'Debes proporcionar un contacto de emergencia.');
  }

  const contacto = {
    nombre: String(rawContacto.nombre ?? '').trim(),
    apellido: String(rawContacto.apellido ?? '').trim(),
    telefono: String(rawContacto.telefono ?? '').trim(),
    parentesco: String(rawContacto.parentesco ?? '').trim()
  };
  if (!PERSON_NAME_RE.test(contacto.nombre) || !PERSON_NAME_RE.test(contacto.apellido)) {
    throw createHttpError(400, 'El nombre y apellido del contacto deben tener entre 2 y 50 letras.');
  }
  if (!PHONE_RE.test(contacto.telefono)) {
    throw createHttpError(400, 'El teléfono del contacto debe tener el formato 0000-0000000.');
  }
  if (!contacto.parentesco || contacto.parentesco.length > 30) {
    throw createHttpError(400, 'El parentesco del contacto es obligatorio y no puede superar 30 caracteres.');
  }

  const hoy = new Date().toISOString().slice(0, 10);
  if (fechaNacimiento > hoy) {
    throw createHttpError(400, 'La fecha de nacimiento no puede estar en el futuro.');
  }

  const person = {
    rol,
    cedula: parseCedula(rawPerson.cedula),
    nombre,
    apellido,
    telefono,
    correo,
    fechaNacimiento,
    genero,
    direccion,
    estado,
    contacto
  };

  if (rol === 'ENTRENADOR' && rawPerson.fechaContratacion) {
    person.fechaContratacion = parseDate(rawPerson.fechaContratacion, 'La fecha de contratación');
  }

  return person;
}

function normalizeAdminSubscription(rawSubscription) {
  if (!rawSubscription || typeof rawSubscription !== 'object' || Array.isArray(rawSubscription)) {
    throw createHttpError(400, 'Debes proporcionar los datos de la suscripción.');
  }

  const cedulaSocio = parseCedula(rawSubscription.cedulaSocio);
  const idPlan = Number(rawSubscription.idPlan);
  const metodoPago = String(rawSubscription.metodoPago ?? '').trim().toUpperCase();
  const referenciaRaw = String(rawSubscription.referenciaPago ?? '').trim();
  const referenciaPago = referenciaRaw || null;
  const descuento = parseMoney(rawSubscription.descuento, 'El descuento');
  const impuesto = parseMoney(rawSubscription.impuesto, 'El impuesto');

  if (!Number.isSafeInteger(idPlan) || idPlan < 1) {
    throw createHttpError(400, 'Selecciona un plan válido.');
  }
  if (!PAYMENT_METHODS.includes(metodoPago)) {
    throw createHttpError(400, 'Selecciona un método de pago válido.');
  }
  if (referenciaPago && referenciaPago.length > 60) {
    throw createHttpError(400, 'La referencia de pago no puede superar 60 caracteres.');
  }
  if (typeof rawSubscription.renovacionAutomatica !== 'boolean') {
    throw createHttpError(400, 'Indica si la renovación automática estará activada.');
  }

  return {
    cedulaSocio,
    idPlan,
    metodoPago,
    referenciaPago,
    descuento,
    impuesto,
    renovacionAutomatica: rawSubscription.renovacionAutomatica
  };
}

function parseMoney(value, label) {
  if (value === undefined || value === null) return 0;
  if (typeof value === 'string' && !value.trim()) {
    throw createHttpError(400, `${label} debe ser un monto válido.`);
  }

  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || amount > 99999999.99) {
    throw createHttpError(400, `${label} debe ser un monto válido no negativo.`);
  }
  if (Number(amount.toFixed(2)) !== amount) {
    throw createHttpError(400, `${label} admite como máximo dos decimales.`);
  }
  return amount;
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

  async listAdminPeople(token) {
    this.requireAdministrator(token);
    return this.store.listAdminPeople();
  }

  async createAdminPerson(token, rawPerson) {
    this.requireAdministrator(token);
    return this.store.createAdminPerson(normalizeAdminPerson(rawPerson));
  }

  async updateAdminPerson(token, rawCedula, rawPerson) {
    this.requireAdministrator(token);
    const cedula = parseCedula(rawCedula);
    const person = normalizeAdminPerson({ ...rawPerson, cedula });
    return this.store.updateAdminPerson(cedula, person);
  }

  async listAdminPlans(token) {
    this.requireAdministrator(token);
    return this.store.listAdminPlans();
  }

  async listAdminSubscriptions(token) {
    this.requireAdministrator(token);
    return this.store.listAdminSubscriptions();
  }

  async contractAdminPlan(token, rawSubscription) {
    this.requireAdministrator(token);
    return this.store.contractAdminPlan(normalizeAdminSubscription(rawSubscription));
  }

  requireAdministrator(token) {
    const session = this.verifyToken(token);
    if (!session) {
      throw createHttpError(401, 'Sesión inválida o expirada.');
    }
    if (session.usuario.rol !== 'ADMINISTRADOR') {
      throw createHttpError(403, 'Solo un administrador puede gestionar las fichas del gimnasio.');
    }
  }
}
