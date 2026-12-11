/**
 * Repositorio en memoria para desarrollo y pruebas automatizadas.
 * Replica exactamente el contrato de los procedimientos almacenados de Proyecto_BD.sql:
 *   - sp_verificar_cedula_asociada
 *   - sp_registrar_credenciales_usuario
 *   - sp_obtener_usuario_login
 *   - sp_registrar_resultado_login
 */
export class MemoryAuthStore {
  constructor(seed = createDefaultSeed()) {
    this.administradores = new Map(seed.administradores.map((a) => [a.cedula, { ...a }]));
    this.entrenadores = new Map(seed.entrenadores.map((e) => [e.cedula, { ...e }]));
    this.socios = new Map(seed.socios.map((s) => [s.cedula, { ...s }]));
    this.usuarios = [];
    this.nextUserId = 1;
  }

  async verifyCedula(cedula) {
    const lookupOrder = [
      { map: this.administradores, rol: 'ADMINISTRADOR', label: 'administrador' },
      { map: this.entrenadores, rol: 'ENTRENADOR', label: 'entrenador' },
      { map: this.socios, rol: 'SOCIO', label: 'socio' }
    ];

    for (const entry of lookupOrder) {
      const persona = entry.map.get(cedula);
      if (!persona) continue;

      if (persona.estado !== 'ACTIVO') {
        return {
          asociado: false,
          rol: null,
          nombreCompleto: null,
          correoSugerido: null,
          yaRegistrado: false,
          mensaje: `El ${entry.label} con esta cédula se encuentra en estado ${persona.estado}.`
        };
      }

      const existente = this.usuarios.find((u) => u.cedulaAsociada === cedula);
      if (existente) {
        return {
          asociado: true,
          rol: entry.rol,
          nombreCompleto: persona.nombreCompleto,
          correoSugerido: persona.correo,
          yaRegistrado: true,
          mensaje: 'Esta cédula ya posee credenciales registradas en el sistema.'
        };
      }

      return {
        asociado: true,
        rol: entry.rol,
        nombreCompleto: persona.nombreCompleto,
        correoSugerido: persona.correo,
        yaRegistrado: false,
        mensaje: `Cédula verificada como ${entry.rol}. Puedes establecer tus credenciales.`
      };
    }

    return {
      asociado: false,
      rol: null,
      nombreCompleto: null,
      correoSugerido: null,
      yaRegistrado: false,
      mensaje: 'La cédula ingresada no está asociada al gimnasio. Contacta a recepción.'
    };
  }

  async registerCredentials({ cedula, nombreUsuario, correoLogin, passwordHash }) {
    const check = await this.verifyCedula(cedula);
    if (!check.asociado || check.yaRegistrado) {
      const err = new Error(check.mensaje);
      err.statusCode = 409;
      throw err;
    }

    const dup = this.usuarios.find(
      (u) =>
        u.nombreUsuario.toLowerCase() === nombreUsuario.toLowerCase() ||
        u.correoLogin.toLowerCase() === correoLogin.toLowerCase()
    );
    if (dup) {
      const err = new Error('El nombre de usuario o correo electrónico ya está en uso.');
      err.statusCode = 409;
      throw err;
    }

    const user = {
      idUsuario: this.nextUserId++,
      nombreUsuario,
      correoLogin,
      passwordHash,
      rol: check.rol,
      cedulaAsociada: cedula,
      nombreCompleto: check.nombreCompleto,
      estadoPersona: 'ACTIVO',
      estadoCuenta: 'ACTIVA',
      intentosFallidos: 0,
      bloqueadoHasta: null,
      ultimoAcceso: null
    };
    this.usuarios.push(user);

    return {
      idUsuario: user.idUsuario,
      rol: user.rol,
      nombreCompleto: user.nombreCompleto,
      mensaje: `Credenciales creadas exitosamente para ${user.nombreCompleto} (${user.rol}).`
    };
  }

  async findUserForLogin(identificador) {
    const normalized = String(identificador).trim().toLowerCase();
    const user = this.usuarios.find(
      (u) =>
        u.nombreUsuario.toLowerCase() === normalized ||
        u.correoLogin.toLowerCase() === normalized ||
        String(u.cedulaAsociada) === normalized
    );
    return user ? { ...user } : null;
  }

  async recordLoginAttempt(idUsuario, exito) {
    const user = this.usuarios.find((u) => u.idUsuario === idUsuario);
    if (!user) return null;

    if (exito) {
      user.intentosFallidos = 0;
      user.estadoCuenta = 'ACTIVA';
      user.bloqueadoHasta = null;
      user.ultimoAcceso = new Date();
    } else {
      user.intentosFallidos += 1;
      if (user.intentosFallidos >= 5) {
        user.estadoCuenta = 'BLOQUEADA';
        user.bloqueadoHasta = new Date(Date.now() + 15 * 60 * 1000);
      }
    }

    return {
      estadoCuenta: user.estadoCuenta,
      intentosFallidos: user.intentosFallidos,
      bloqueadoHasta: user.bloqueadoHasta
    };
  }
}

export function createDefaultSeed() {
  return {
    administradores: [
      { cedula: 15111222, nombreCompleto: 'Valeria Castillo', correo: 'valeria.castillo@gimnasio.com', estado: 'ACTIVO' }
    ],
    entrenadores: [
      { cedula: 18452310, nombreCompleto: 'Carlos Mendoza', correo: 'carlos.mendoza@gimnasio.com', estado: 'ACTIVO' },
      { cedula: 20123987, nombreCompleto: 'Mariana Rojas', correo: 'mariana.rojas@gimnasio.com', estado: 'ACTIVO' }
    ],
    socios: [
      { cedula: 28123456, nombreCompleto: 'Andrea Gómez', correo: 'andrea.gomez@correo.com', estado: 'ACTIVO' },
      { cedula: 26987654, nombreCompleto: 'Miguel Torres', correo: 'miguel.torres@correo.com', estado: 'ACTIVO' },
      { cedula: 30111222, nombreCompleto: 'Sofía Ramírez', correo: 'sofia.ramirez@correo.com', estado: 'ACTIVO' }
    ]
  };
}
