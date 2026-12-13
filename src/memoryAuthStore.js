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
    this.planes = seed.planes.map((plan) => ({ ...plan }));
    this.suscripciones = [];
    this.usuarios = [];
    this.nextUserId = 1;
    this.nextSuscripcionId = 1;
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

  async listAdminPeople() {
    const people = [
      ...[...this.socios.values()].map((person) => this.toAdminPerson(person, 'SOCIO')),
      ...[...this.entrenadores.values()].map((person) => this.toAdminPerson(person, 'ENTRENADOR'))
    ];
    return people.sort((a, b) => a.apellido.localeCompare(b.apellido) || a.nombre.localeCompare(b.nombre));
  }

  async createAdminPerson(person) {
    const map = person.rol === 'SOCIO' ? this.socios : this.entrenadores;
    this.assertAdminPersonAvailable(person, map);

    const stored = {
      ...person,
      nombreCompleto: `${person.nombre} ${person.apellido}`,
      correo: person.correo,
      estado: person.estado
    };
    if (person.rol === 'ENTRENADOR') {
      stored.fechaContratacion = person.fechaContratacion || new Date().toISOString().slice(0, 10);
    }
    map.set(person.cedula, stored);
    return { mensaje: `Ficha de ${person.rol.toLowerCase()} creada correctamente.` };
  }

  async updateAdminPerson(cedula, person) {
    const map = person.rol === 'SOCIO' ? this.socios : this.entrenadores;
    const current = map.get(cedula);
    if (!current) {
      const err = new Error('No se encontró la ficha solicitada.');
      err.statusCode = 404;
      throw err;
    }
    this.assertAdminPersonAvailable(person, map, cedula);

    map.set(cedula, {
      ...current,
      ...person,
      nombreCompleto: `${person.nombre} ${person.apellido}`,
      correo: person.correo,
      estado: person.estado,
      fechaContratacion: person.rol === 'ENTRENADOR'
        ? person.fechaContratacion || current.fechaContratacion
        : current.fechaContratacion
    });
    return { mensaje: 'Ficha actualizada correctamente.' };
  }

  toAdminPerson(person, rol) {
    return {
      rol,
      cedula: person.cedula,
      nombre: person.nombre || person.nombreCompleto?.split(' ')[0] || '',
      apellido: person.apellido || person.nombreCompleto?.split(' ').slice(1).join(' ') || '',
      telefono: person.telefono || '',
      correo: person.correo ?? null,
      fechaNacimiento: person.fechaNacimiento || '',
      fechaContratacion: rol === 'ENTRENADOR' ? person.fechaContratacion || null : null,
      genero: rol === 'SOCIO' ? person.genero || 'Otro' : null,
      direccion: person.direccion || null,
      estado: person.estado,
      contacto: person.contacto || null
    };
  }

  assertAdminPersonAvailable(person, targetMap, currentCedula = null) {
    if (
      this.administradores.has(person.cedula)
      || (this.socios.has(person.cedula) && !(targetMap === this.socios && person.cedula === currentCedula))
      || (this.entrenadores.has(person.cedula) && !(targetMap === this.entrenadores && person.cedula === currentCedula))
    ) {
      const err = new Error('Ya existe una ficha con esa cédula.');
      err.statusCode = 409;
      throw err;
    }

    for (const existing of targetMap.values()) {
      if (existing.cedula === currentCedula) continue;
      if (existing.telefono === person.telefono) {
        const err = new Error('El teléfono ya está registrado para otra persona del mismo tipo.');
        err.statusCode = 409;
        throw err;
      }
      if (person.correo && existing.correo?.toLowerCase() === person.correo.toLowerCase()) {
        const err = new Error('El correo ya está registrado para otra persona del mismo tipo.');
        err.statusCode = 409;
        throw err;
      }
    }
  }

  async listAdminPlans() {
    return this.planes.map((plan) => ({ ...plan }));
  }

  async listAdminSubscriptions() {
    return this.suscripciones
      .map((subscription) => {
        const member = this.socios.get(subscription.cedulaSocio);
        const plan = this.planes.find((item) => item.idPlan === subscription.idPlan);
        return {
          ...subscription,
          nombreSocio: member?.nombreCompleto || 'Socio no disponible',
          nombrePlan: plan?.nombrePlan || 'Plan no disponible'
        };
      })
      .sort((a, b) => b.idSuscripcion - a.idSuscripcion);
  }

  async contractAdminPlan(subscription) {
    const member = this.socios.get(subscription.cedulaSocio);
    if (!member) {
      const err = new Error('El socio seleccionado no existe.');
      err.statusCode = 404;
      throw err;
    }
    if (member.estado !== 'ACTIVO') {
      const err = new Error('El socio no está activo para contratar un plan.');
      err.statusCode = 409;
      throw err;
    }

    const plan = this.planes.find((item) => item.idPlan === subscription.idPlan);
    if (!plan || plan.estadoPlan !== 'ACTIVO') {
      const err = new Error('El plan seleccionado no existe o está inactivo.');
      err.statusCode = 409;
      throw err;
    }
    if (subscription.descuento >= plan.precio + subscription.impuesto) {
      const err = new Error('El total de la factura debe ser mayor que cero.');
      err.statusCode = 400;
      throw err;
    }
    if (
      subscription.referenciaPago
      && this.suscripciones.some((item) => item.referenciaPago === subscription.referenciaPago)
    ) {
      const err = new Error('La referencia de pago ya fue utilizada.');
      err.statusCode = 409;
      throw err;
    }

    const hoy = new Date().toISOString().slice(0, 10);
    const previas = this.suscripciones
      .filter((item) => item.cedulaSocio === subscription.cedulaSocio && ['ACTIVA', 'VENCIDA'].includes(item.estadoSuscripcion))
      .sort((a, b) => b.fechaFin.localeCompare(a.fechaFin));
    const anterior = previas[0] || null;
    let fechaInicio = hoy;
    let tipoPago = 'ALTA';

    if (anterior) {
      tipoPago = 'RENOVACION';
      if (anterior.fechaFin >= hoy) {
        fechaInicio = addDays(anterior.fechaFin, 1);
      } else {
        anterior.estadoSuscripcion = 'RENOVADA';
      }
    }

    const idSuscripcion = this.nextSuscripcionId++;
    const fechaFin = addDays(fechaInicio, plan.duracionDias);
    const numeroFactura = `FAC-${hoy.replaceAll('-', '')}-${String(idSuscripcion).padStart(6, '0')}`;
    const montoTotal = Number((plan.precio - subscription.descuento + subscription.impuesto).toFixed(2));
    const record = {
      idSuscripcion,
      cedulaSocio: subscription.cedulaSocio,
      idPlan: plan.idPlan,
      nombreSocio: member.nombreCompleto,
      nombrePlan: plan.nombrePlan,
      fechaInicio,
      fechaFin,
      estadoSuscripcion: 'ACTIVA',
      renovacionAutomatica: subscription.renovacionAutomatica,
      tipoPago,
      numeroFactura,
      metodoPago: subscription.metodoPago,
      referenciaPago: subscription.referenciaPago,
      monto: plan.precio,
      descuento: subscription.descuento,
      impuesto: subscription.impuesto,
      montoTotal,
      estadoPago: 'COMPLETADO'
    };
    this.suscripciones.push(record);

    return {
      idSuscripcion,
      numeroFactura,
      fechaInicio,
      fechaFin,
      estadoSuscripcion: 'ACTIVA',
      tipoPago,
      montoTotal,
      mensaje: `Suscripción ${idSuscripcion} creada y activada. Factura ${numeroFactura}.`
    };
  }
}

function addDays(date, days) {
  const result = new Date(`${date}T00:00:00.000Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

export function createDefaultSeed() {
  return {
    administradores: [
      { cedula: 15111222, nombreCompleto: 'Valeria Castillo', correo: 'valeria.castillo@gimnasio.com', estado: 'ACTIVO' }
    ],
    entrenadores: [
        {
          cedula: 18452310, nombre: 'Carlos', apellido: 'Mendoza', nombreCompleto: 'Carlos Mendoza',
          telefono: '0414-5551020', correo: 'carlos.mendoza@gimnasio.com', fechaNacimiento: '1990-05-14',
          fechaContratacion: null, estado: 'ACTIVO',
          contacto: { nombre: 'Elena', apellido: 'Mendoza', telefono: '0414-9991001', parentesco: 'Madre' }
        },
        {
          cedula: 20123987, nombre: 'Mariana', apellido: 'Rojas', nombreCompleto: 'Mariana Rojas',
          telefono: '0424-5552030', correo: 'mariana.rojas@gimnasio.com', fechaNacimiento: '1993-09-22',
          fechaContratacion: null, estado: 'ACTIVO',
          contacto: { nombre: 'Pedro', apellido: 'Rojas', telefono: '0424-9992002', parentesco: 'Esposo' }
        }
    ],
    socios: [
        {
          cedula: 28123456, nombre: 'Andrea', apellido: 'Gómez', nombreCompleto: 'Andrea Gómez',
          telefono: '0414-7771122', correo: 'andrea.gomez@correo.com', fechaNacimiento: '2001-04-12',
          genero: 'F', direccion: 'Av. Bolívar Norte', estado: 'ACTIVO',
          contacto: { nombre: 'Carmen', apellido: 'Gómez', telefono: '0414-7770001', parentesco: 'Madre' }
        },
        {
          cedula: 26987654, nombre: 'Miguel', apellido: 'Torres', nombreCompleto: 'Miguel Torres',
          telefono: '0424-8883344', correo: 'miguel.torres@correo.com', fechaNacimiento: '1998-08-25',
          genero: 'M', direccion: 'Urb. Los Sauces', estado: 'ACTIVO',
          contacto: { nombre: 'Roberto', apellido: 'Torres', telefono: '0424-8880002', parentesco: 'Padre' }
        },
        {
          cedula: 30111222, nombre: 'Sofía', apellido: 'Ramírez', nombreCompleto: 'Sofía Ramírez',
          telefono: '0412-6664455', correo: 'sofia.ramirez@correo.com', fechaNacimiento: '2003-02-19',
          genero: 'F', direccion: 'Residencias Campus', estado: 'ACTIVO',
          contacto: { nombre: 'Laura', apellido: 'Ramírez', telefono: '0412-6660003', parentesco: 'Hermana' }
        }
    ],
    planes: [
        {
          idPlan: 1, nombrePlan: 'Pase Diario', tipoPlan: 'PASE_DIARIO',
          descripcion: 'Acceso por un día a todas las máquinas y cardio.',
          duracionDias: 1, precio: 5, incluyeEntrenador: false, maxVisitasDiarias: 1, estadoPlan: 'ACTIVO'
        },
        {
          idPlan: 2, nombrePlan: 'Plan Básico Mensual', tipoPlan: 'MENSUAL',
          descripcion: 'Acceso mensual a zona de pesas y cardio sin entrenador asignado.',
          duracionDias: 30, precio: 30, incluyeEntrenador: false, maxVisitasDiarias: 1, estadoPlan: 'ACTIVO'
        },
        {
          idPlan: 3, nombrePlan: 'Plan Pro Mensual', tipoPlan: 'MENSUAL',
          descripcion: 'Acceso mensual completo con asesoría de entrenador y clases grupales.',
          duracionDias: 30, precio: 50, incluyeEntrenador: true, maxVisitasDiarias: 2, estadoPlan: 'ACTIVO'
        },
        {
          idPlan: 4, nombrePlan: 'Plan Trimestral VIP', tipoPlan: 'TRIMESTRAL',
          descripcion: 'Acceso ilimitado por 90 días con entrenador asignado y evaluación física.',
          duracionDias: 90, precio: 130, incluyeEntrenador: true, maxVisitasDiarias: 2, estadoPlan: 'ACTIVO'
        },
        {
          idPlan: 5, nombrePlan: 'Plan Estudiantil', tipoPlan: 'ESTUDIANTIL',
          descripcion: 'Tarifa preferencial mensual para estudiantes universitarios.',
          duracionDias: 30, precio: 22, incluyeEntrenador: false, maxVisitasDiarias: 1, estadoPlan: 'ACTIVO'
        }
    ]
  };
}
