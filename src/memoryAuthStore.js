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
    this.especialidades = (seed.especialidades || []).map((specialty) => ({ ...specialty }));
    this.certificaciones = (seed.certificaciones || []).map((item) => ({ ...item }));
    this.horarios = (seed.horarios || []).map((schedule) => ({ ...schedule }));
    this.suscripciones = [];
    this.pagos = [];
    this.asignaciones = [];
    this.asistencias = [];
    this.auditoria = [];
    this.alertas = [];
    this.usuarios = [];
    this.nextUserId = 1;
    this.nextPlanId = Math.max(0, ...this.planes.map((plan) => plan.idPlan)) + 1;
    this.nextSpecialtyId = Math.max(0, ...this.especialidades.map((item) => item.idEspecialidad)) + 1;
    this.nextScheduleId = Math.max(0, ...this.horarios.map((item) => item.idHorario)) + 1;
    this.nextSuscripcionId = 1;
    this.nextPaymentId = 1;
    this.nextAssignmentId = 1;
    this.nextAsistenciaId = 1;
    this.nextAuditId = 1;
    this.nextAlertId = 1;
  }

  recordAudit(tablaAfectada, operacion, idRegistro, datosAnteriores = null, datosNuevos = null) {
    this.auditoria.push({
      idAuditoria: this.nextAuditId++,
      tablaAfectada,
      operacion,
      idRegistro: String(idRegistro),
      usuarioDB: 'memoria',
      fechaEvento: new Date().toISOString(),
      datosAnteriores,
      datosNuevos
    });
  }

  recordAlert(tipoAlerta, prioridad, cedulaSocio, mensaje) {
    this.alertas.push({
      idAlerta: this.nextAlertId++,
      tipoAlerta,
      prioridad,
      cedulaSocio,
      mensaje,
      estadoAlerta: 'PENDIENTE',
      fechaAlerta: new Date().toISOString()
    });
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
    this.recordAudit(person.rol === 'SOCIO' ? 'Socio' : 'Entrenador', 'INSERT', person.cedula, null, person);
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
    this.recordAudit(person.rol === 'SOCIO' ? 'Socio' : 'Entrenador', 'UPDATE', cedula, current, person);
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

  async saveAdminPlan(plan) {
    const duplicate = this.planes.find((item) =>
      item.nombrePlan.toLowerCase() === plan.nombrePlan.toLowerCase()
      && item.idPlan !== plan.idPlan
    );
    if (duplicate) {
      const conflict = new Error('Ya existe un plan con ese nombre.');
      conflict.statusCode = 409;
      throw conflict;
    }

    if (plan.idPlan) {
      const index = this.planes.findIndex((item) => item.idPlan === plan.idPlan);
      if (index < 0) {
        const notFound = new Error('No se encontró el plan solicitado.');
        notFound.statusCode = 404;
        throw notFound;
      }
      const previous = this.planes[index];
      this.planes[index] = { ...plan };
      this.recordAudit('Planes', 'UPDATE', plan.idPlan, previous, plan);
      return { idPlan: plan.idPlan, mensaje: 'Plan actualizado correctamente.' };
    }

    const created = { ...plan, idPlan: this.nextPlanId++ };
    this.planes.push(created);
    this.recordAudit('Planes', 'INSERT', created.idPlan, null, created);
    return { idPlan: created.idPlan, mensaje: 'Plan creado correctamente.' };
  }

  async listAdminSpecialties() {
    return this.especialidades
      .map((item) => ({ ...item }))
      .sort((a, b) => a.nombreEspecialidad.localeCompare(b.nombreEspecialidad));
  }

  async saveAdminSpecialty(specialty) {
    const duplicate = this.especialidades.find((item) =>
      item.nombreEspecialidad.toLowerCase() === specialty.nombreEspecialidad.toLowerCase()
      && item.idEspecialidad !== specialty.idEspecialidad
    );
    if (duplicate) {
      const conflict = new Error('Ya existe una especialidad con ese nombre.');
      conflict.statusCode = 409;
      throw conflict;
    }

    if (specialty.idEspecialidad) {
      const index = this.especialidades.findIndex((item) => item.idEspecialidad === specialty.idEspecialidad);
      if (index < 0) {
        const notFound = new Error('No se encontró la especialidad solicitada.');
        notFound.statusCode = 404;
        throw notFound;
      }
      const previous = this.especialidades[index];
      this.especialidades[index] = { ...specialty };
      this.recordAudit('Especialidad', 'UPDATE', specialty.idEspecialidad, previous, specialty);
      return { idEspecialidad: specialty.idEspecialidad, mensaje: 'Especialidad actualizada correctamente.' };
    }

    const created = { ...specialty, idEspecialidad: this.nextSpecialtyId++ };
    this.especialidades.push(created);
    this.recordAudit('Especialidad', 'INSERT', created.idEspecialidad, null, created);
    return { idEspecialidad: created.idEspecialidad, mensaje: 'Especialidad creada correctamente.' };
  }

  async listAdminTrainerCertifications() {
    return this.certificaciones.map((item) => ({
      ...item,
      entrenador: this.entrenadores.get(item.cedulaEntrenador)?.nombreCompleto || 'Entrenador no disponible',
      nombreEspecialidad: this.especialidades.find((specialty) => specialty.idEspecialidad === item.idEspecialidad)?.nombreEspecialidad || 'Especialidad no disponible'
    })).sort((a, b) => a.entrenador.localeCompare(b.entrenador) || a.nombreEspecialidad.localeCompare(b.nombreEspecialidad));
  }

  async saveAdminTrainerCertification(certification) {
    if (!this.entrenadores.has(certification.cedulaEntrenador)) {
      const notFound = new Error('No se encontró el entrenador seleccionado.');
      notFound.statusCode = 404;
      throw notFound;
    }
    if (!this.especialidades.some((item) => item.idEspecialidad === certification.idEspecialidad)) {
      const notFound = new Error('No se encontró la especialidad seleccionada.');
      notFound.statusCode = 404;
      throw notFound;
    }

    const existing = this.certificaciones.find((item) =>
      item.cedulaEntrenador === certification.cedulaEntrenador
      && item.idEspecialidad === certification.idEspecialidad
    );
    if (existing) {
      Object.assign(existing, certification);
      this.recordAudit('EspecialidadEntrenador', 'UPDATE', `${certification.cedulaEntrenador}-${certification.idEspecialidad}`, null, certification);
      return { mensaje: 'Certificación actualizada correctamente.' };
    }
    const created = { ...certification, idEspecialidadEntrenador: this.certificaciones.length + 1 };
    this.certificaciones.push(created);
    this.recordAudit('EspecialidadEntrenador', 'INSERT', created.idEspecialidadEntrenador, null, created);
    return { idEspecialidadEntrenador: created.idEspecialidadEntrenador, mensaje: 'Certificación registrada correctamente.' };
  }

  async listAdminSchedules() {
    return this.horarios.map((schedule) => ({
      ...schedule,
      entrenador: this.entrenadores.get(schedule.cedulaEntrenador)?.nombreCompleto || 'Entrenador no disponible',
      nombreEspecialidad: this.especialidades.find((item) => item.idEspecialidad === schedule.idEspecialidad)?.nombreEspecialidad || 'Especialidad no disponible'
    })).sort((a, b) =>
      a.diaSemana.localeCompare(b.diaSemana)
      || a.horaInicio.localeCompare(b.horaInicio)
      || a.entrenador.localeCompare(b.entrenador)
    );
  }

  async saveAdminSchedule(schedule) {
    if (!this.entrenadores.has(schedule.cedulaEntrenador)) {
      const notFound = new Error('No se encontró el entrenador seleccionado.');
      notFound.statusCode = 404;
      throw notFound;
    }
    if (!this.especialidades.some((item) => item.idEspecialidad === schedule.idEspecialidad)) {
      const notFound = new Error('No se encontró la especialidad seleccionada.');
      notFound.statusCode = 404;
      throw notFound;
    }
    if (!this.certificaciones.some((item) =>
      item.cedulaEntrenador === schedule.cedulaEntrenador
      && item.idEspecialidad === schedule.idEspecialidad
    )) {
      const conflict = new Error('El entrenador debe tener certificación en la especialidad del horario.');
      conflict.statusCode = 409;
      throw conflict;
    }

    const overlap = this.horarios.find((item) =>
      item.idHorario !== schedule.idHorario
      && item.cedulaEntrenador === schedule.cedulaEntrenador
      && item.diaSemana === schedule.diaSemana
      && item.estadoHorario !== 'INACTIVO'
      && item.horaInicio < schedule.horaFin
      && item.horaFin > schedule.horaInicio
    );
    if (overlap) {
      const conflict = new Error('El entrenador ya tiene un horario que se cruza en ese día.');
      conflict.statusCode = 409;
      throw conflict;
    }

    if (schedule.idHorario) {
      const index = this.horarios.findIndex((item) => item.idHorario === schedule.idHorario);
      if (index < 0) {
        const notFound = new Error('No se encontró el horario solicitado.');
        notFound.statusCode = 404;
        throw notFound;
      }
      const previous = this.horarios[index];
      if (schedule.cupoMaximo < previous.cuposOcupados) {
        const conflict = new Error('El cupo máximo no puede ser menor que las plazas ya ocupadas.');
        conflict.statusCode = 409;
        throw conflict;
      }
      const updated = {
        ...previous,
        ...schedule,
        estadoHorario: schedule.estadoHorario === 'INACTIVO'
          ? 'INACTIVO'
          : previous.cuposOcupados >= schedule.cupoMaximo
            ? 'LLENO'
            : 'DISPONIBLE'
      };
      this.horarios[index] = updated;
      this.recordAudit('HorarioEntrenador', 'UPDATE', schedule.idHorario, previous, updated);
      return { idHorario: schedule.idHorario, mensaje: 'Horario actualizado correctamente.' };
    }

    const created = {
      ...schedule,
      idHorario: this.nextScheduleId++,
      cuposOcupados: 0,
      estadoHorario: schedule.estadoHorario
    };
    this.horarios.push(created);
    this.recordAudit('HorarioEntrenador', 'INSERT', created.idHorario, null, created);
    return { idHorario: created.idHorario, mensaje: 'Horario creado correctamente.' };
  }

  async listAdminAssignments() {
    return this.asignaciones.map((assignment) => {
      const schedule = this.horarios.find((item) => item.idHorario === assignment.idHorario);
      return {
        ...assignment,
        socio: this.socios.get(assignment.cedulaSocio)?.nombreCompleto || 'Socio no disponible',
        entrenador: this.entrenadores.get(schedule?.cedulaEntrenador)?.nombreCompleto || 'Entrenador no disponible',
        nombreEspecialidad: this.especialidades.find((item) => item.idEspecialidad === schedule?.idEspecialidad)?.nombreEspecialidad || 'Especialidad no disponible',
        diaSemana: schedule?.diaSemana || '',
        horaInicio: schedule?.horaInicio || '',
        horaFin: schedule?.horaFin || ''
      };
    }).sort((a, b) => b.fechaAsignacion.localeCompare(a.fechaAsignacion));
  }

  async createAdminAssignment(assignment) {
    const member = this.socios.get(assignment.cedulaSocio);
    const schedule = this.horarios.find((item) => item.idHorario === assignment.idHorario);
    if (!member || member.estado !== 'ACTIVO') {
      const conflict = new Error('El socio no existe o no está activo.');
      conflict.statusCode = 409;
      throw conflict;
    }
    if (!schedule) {
      const notFound = new Error('No se encontró el horario seleccionado.');
      notFound.statusCode = 404;
      throw notFound;
    }

    const today = new Date().toISOString().slice(0, 10);
    const subscription = this.suscripciones
      .filter((item) =>
        item.cedulaSocio === assignment.cedulaSocio
        && item.estadoSuscripcion === 'ACTIVA'
        && item.fechaInicio <= today
        && item.fechaFin >= today
      )
      .sort((a, b) => b.fechaFin.localeCompare(a.fechaFin))[0];
    if (!subscription) {
      const conflict = new Error('El socio no tiene una suscripción activa vigente.');
      conflict.statusCode = 409;
      throw conflict;
    }
    const plan = this.planes.find((item) => item.idPlan === subscription.idPlan);
    if (!plan?.incluyeEntrenador) {
      const conflict = new Error('El plan actual del socio no incluye asesoría de entrenador.');
      conflict.statusCode = 409;
      throw conflict;
    }
    if (schedule.estadoHorario !== 'DISPONIBLE' || schedule.cuposOcupados >= schedule.cupoMaximo) {
      const conflict = new Error('No hay cupos disponibles en este horario.');
      conflict.statusCode = 409;
      throw conflict;
    }
    if (this.asignaciones.some((item) =>
      item.cedulaSocio === assignment.cedulaSocio
      && item.idHorario === assignment.idHorario
      && item.fechaAsignacion === today
      && item.estadoAsignacion === 'ACTIVA'
    )) {
      const conflict = new Error('El socio ya tiene una asignación en este horario para hoy.');
      conflict.statusCode = 409;
      throw conflict;
    }

    const created = {
      ...assignment,
      idAsignacion: this.nextAssignmentId++,
      idSuscripcion: subscription.idSuscripcion,
      fechaAsignacion: today,
      estadoAsignacion: 'ACTIVA'
    };
    this.asignaciones.push(created);
    schedule.cuposOcupados += 1;
    if (schedule.cuposOcupados >= schedule.cupoMaximo) schedule.estadoHorario = 'LLENO';
    this.recordAudit('AsignacionEntrenador', 'INSERT', created.idAsignacion, null, created);
    return { idAsignacion: created.idAsignacion, mensaje: 'Socio asignado al horario correctamente.' };
  }

  async updateAdminAssignment(idAsignacion, update) {
    return this.updateAssignment(idAsignacion, null, update);
  }

  async updateTrainerAssignment(idAsignacion, cedulaEntrenador, update) {
    return this.updateAssignment(idAsignacion, cedulaEntrenador, update);
  }

  async updateAssignment(idAsignacion, cedulaEntrenador, update) {
    const assignment = this.asignaciones.find((item) => item.idAsignacion === idAsignacion);
    const schedule = this.horarios.find((item) => item.idHorario === assignment?.idHorario);
    if (!assignment || (cedulaEntrenador && schedule?.cedulaEntrenador !== cedulaEntrenador)) {
      const notFound = new Error('No se encontró la sesión asignada a este usuario.');
      notFound.statusCode = 404;
      throw notFound;
    }
    if (assignment.estadoAsignacion !== 'ACTIVA' && update.estadoAsignacion === 'ACTIVA') {
      const conflict = new Error('Una sesión finalizada o cancelada no se puede reactivar.');
      conflict.statusCode = 409;
      throw conflict;
    }

    const previous = { ...assignment };
    const wasActive = assignment.estadoAsignacion === 'ACTIVA';
    assignment.estadoAsignacion = update.estadoAsignacion;
    assignment.observaciones = update.observaciones;
    if (wasActive && update.estadoAsignacion !== 'ACTIVA' && schedule) {
      schedule.cuposOcupados = Math.max(0, schedule.cuposOcupados - 1);
      if (schedule.estadoHorario === 'LLENO') schedule.estadoHorario = 'DISPONIBLE';
    }
    this.recordAudit('AsignacionEntrenador', 'UPDATE', idAsignacion, previous, assignment);
    return { mensaje: 'Sesión actualizada correctamente.' };
  }

  async listAdminAnalytics() {
    const today = new Date().toISOString().slice(0, 10);
    const monthStart = `${today.slice(0, 7)}-01`;
    const paidPayments = this.pagos.filter((payment) => payment.estadoPago === 'COMPLETADO');
    const planes = this.planes.map((plan) => {
      const subscriptions = this.suscripciones.filter((item) => item.idPlan === plan.idPlan);
      return {
        idPlan: plan.idPlan,
        nombrePlan: plan.nombrePlan,
        tipoPlan: plan.tipoPlan,
        precioLista: plan.precio,
        totalSuscripciones: subscriptions.length,
        suscripcionesActivas: subscriptions.filter((item) => item.estadoSuscripcion === 'ACTIVA').length,
        suscripcionesVencidas: subscriptions.filter((item) => item.estadoSuscripcion === 'VENCIDA').length,
        ingresosTotales: paidPayments
          .filter((payment) => payment.idPlan === plan.idPlan)
          .reduce((sum, payment) => sum + payment.montoTotal, 0)
      };
    });
    const monthly = new Map();
    for (const payment of paidPayments) {
      const period = payment.fechaPago.slice(0, 7);
      const key = `${period}-${payment.tipoPago}-${payment.metodoPago}`;
      const group = monthly.get(key) || {
        periodo: period,
        tipoPago: payment.tipoPago,
        metodoPago: payment.metodoPago,
        cantidadPagos: 0,
        totalRecaudado: 0
      };
      group.cantidadPagos += 1;
      group.totalRecaudado += payment.montoTotal;
      monthly.set(key, group);
    }
    const states = this.suscripciones.map((subscription) => {
      const member = this.socios.get(subscription.cedulaSocio);
      const plan = this.planes.find((item) => item.idPlan === subscription.idPlan);
      const remaining = Math.floor((new Date(`${subscription.fechaFin}T00:00:00.000Z`) - new Date(`${today}T00:00:00.000Z`)) / 86400000);
      const state = subscription.estadoSuscripcion === 'ACTIVA' && remaining < 0
        ? 'CADUCADA_PENDIENTE_CIERRE'
        : subscription.estadoSuscripcion === 'ACTIVA' && remaining <= 5
          ? 'POR_VENCER'
          : subscription.estadoSuscripcion;
      return {
        idSuscripcion: subscription.idSuscripcion,
        cedulaSocio: subscription.cedulaSocio,
        nombreCompleto: member?.nombreCompleto || 'Socio no disponible',
        nombrePlan: plan?.nombrePlan || 'Plan no disponible',
        fechaInicio: subscription.fechaInicio,
        fechaFin: subscription.fechaFin,
        diasRestantes: remaining,
        estadoOperativo: state
      };
    });
    const activeMembers = this.socios.values();
    const sociosActivos = [];
    for (const member of activeMembers) {
      if (member.estado !== 'ACTIVO') continue;
      const subscription = this.suscripciones.find((item) =>
        item.cedulaSocio === member.cedula
        && item.estadoSuscripcion === 'ACTIVA'
        && item.fechaInicio <= today
        && item.fechaFin >= today
      );
      if (!subscription) continue;
      const plan = this.planes.find((item) => item.idPlan === subscription.idPlan);
      sociosActivos.push({
        cedulaSocio: member.cedula,
        nombreCompleto: member.nombreCompleto,
        nombrePlan: plan?.nombrePlan || 'Plan no disponible',
        fechaInicio: subscription.fechaInicio,
        fechaFin: subscription.fechaFin,
        visitasMesActual: this.asistencias.filter((item) =>
          item.cedulaSocio === member.cedula && item.fechaHoraEntrada.slice(0, 10) >= monthStart
        ).length
      });
    }
    const horarios = await this.listAdminSchedules();
    return {
      planes,
      ingresosMensuales: [...monthly.values()].sort((a, b) => b.periodo.localeCompare(a.periodo)),
      estadosSuscripcion: states,
      sociosActivos,
      horarios: horarios.map((schedule) => ({
        ...schedule,
        cuposDisponibles: schedule.cupoMaximo - schedule.cuposOcupados
      }))
    };
  }

  async listAdminAudit() {
    return this.auditoria.slice(-200).reverse().map((entry) => ({ ...entry }));
  }

  async listAdminAlerts() {
    return this.alertas.slice().sort((a, b) =>
      ['CRITICA', 'ALTA', 'MEDIA', 'BAJA'].indexOf(a.prioridad)
      - ['CRITICA', 'ALTA', 'MEDIA', 'BAJA'].indexOf(b.prioridad)
      || b.fechaAlerta.localeCompare(a.fechaAlerta)
    ).map((alert) => ({ ...alert }));
  }

  async updateAdminAlert(idAlerta, estadoAlerta) {
    const alert = this.alertas.find((item) => item.idAlerta === idAlerta);
    if (!alert) {
      const notFound = new Error('No se encontró la alerta solicitada.');
      notFound.statusCode = 404;
      throw notFound;
    }
    alert.estadoAlerta = estadoAlerta;
    return { mensaje: 'Estado de alerta actualizado correctamente.' };
  }

  async getMemberPortal(cedulaSocio) {
    const member = this.socios.get(cedulaSocio);
    if (!member) return { perfil: null, suscripciones: [], entrenadores: [], pagos: [], asistencias: [] };
    const profile = this.toAdminPerson(member, 'SOCIO');
    const subscriptions = this.suscripciones
      .filter((item) => item.cedulaSocio === cedulaSocio && item.estadoSuscripcion !== 'CANCELADA')
      .map((item) => ({
        ...item,
        nombrePlan: this.planes.find((plan) => plan.idPlan === item.idPlan)?.nombrePlan || 'Plan no disponible'
      }))
      .sort((a, b) => b.fechaFin.localeCompare(a.fechaFin));
    const trainers = this.asignaciones
      .filter((assignment) => assignment.cedulaSocio === cedulaSocio)
      .map((assignment) => {
        const schedule = this.horarios.find((item) => item.idHorario === assignment.idHorario);
        const trainer = this.entrenadores.get(schedule?.cedulaEntrenador);
        return {
          ...assignment,
          nombreEntrenador: trainer?.nombreCompleto || 'Entrenador no disponible',
          nombreEspecialidad: this.especialidades.find((item) => item.idEspecialidad === schedule?.idEspecialidad)?.nombreEspecialidad || '',
          diaSemana: schedule?.diaSemana || '',
          horaInicio: schedule?.horaInicio || '',
          horaFin: schedule?.horaFin || '',
          zonaGimnasio: schedule?.zonaGimnasio || ''
        };
      });
    return {
      perfil: profile,
      suscripciones: subscriptions,
      entrenadores: trainers,
      pagos: this.pagos.filter((payment) => payment.cedulaSocio === cedulaSocio).slice().reverse(),
      asistencias: this.asistencias.filter((attendance) => attendance.cedulaSocio === cedulaSocio).slice().reverse()
    };
  }

  async cancelMemberSubscription(cedulaSocio, idSuscripcion) {
    return this.cancelSubscription(idSuscripcion, cedulaSocio);
  }

  async cancelAdminSubscription(idSuscripcion) {
    return this.cancelSubscription(idSuscripcion);
  }

  async cancelSubscription(idSuscripcion, cedulaSocio = null) {
    const subscription = this.suscripciones.find((item) =>
      item.idSuscripcion === idSuscripcion
      && (cedulaSocio === null || item.cedulaSocio === cedulaSocio)
    );
    if (!subscription) {
      const notFound = new Error('No se encontró una suscripción del socio.');
      notFound.statusCode = 404;
      throw notFound;
    }
    if (subscription.estadoSuscripcion !== 'ACTIVA') {
      const conflict = new Error('Solo se pueden cancelar suscripciones activas.');
      conflict.statusCode = 409;
      throw conflict;
    }

    const previous = { ...subscription };
    subscription.estadoSuscripcion = 'CANCELADA';
    subscription.renovacionAutomatica = false;
    this.recordAudit('Suscripciones', 'UPDATE', idSuscripcion, previous, subscription);
    return { mensaje: 'Suscripción cancelada y retirada de las listas.' };
  }

  async getTrainerPortal(cedulaEntrenador) {
    const trainer = this.entrenadores.get(cedulaEntrenador);
    if (!trainer) return { perfil: null, especialidades: [], horarios: [], sesiones: [] };
    const specialties = this.certificaciones
      .filter((item) => item.cedulaEntrenador === cedulaEntrenador)
      .map((item) => ({
        ...item,
        nombreEspecialidad: this.especialidades.find((specialty) => specialty.idEspecialidad === item.idEspecialidad)?.nombreEspecialidad || ''
      }));
    const schedules = (await this.listAdminSchedules()).filter((item) => item.cedulaEntrenador === cedulaEntrenador);
    const sessions = this.asignaciones
      .filter((assignment) => this.horarios.find((item) => item.idHorario === assignment.idHorario)?.cedulaEntrenador === cedulaEntrenador)
      .map((assignment) => {
        const schedule = this.horarios.find((item) => item.idHorario === assignment.idHorario);
        const member = this.socios.get(assignment.cedulaSocio);
        return {
          idAsignacion: assignment.idAsignacion,
          nombreSocio: member?.nombreCompleto || 'Socio no disponible',
          cedulaEnmascarada: `***${String(assignment.cedulaSocio).slice(-4)}`,
          fechaAsignacion: assignment.fechaAsignacion,
          estadoAsignacion: assignment.estadoAsignacion,
          observaciones: assignment.observaciones,
          nombreEspecialidad: this.especialidades.find((item) => item.idEspecialidad === schedule?.idEspecialidad)?.nombreEspecialidad || '',
          diaSemana: schedule?.diaSemana || '',
          horaInicio: schedule?.horaInicio || '',
          horaFin: schedule?.horaFin || ''
        };
      });
    return {
      perfil: { cedula: cedulaEntrenador, nombre: trainer.nombre, apellido: trainer.apellido, estado: trainer.estado },
      especialidades: specialties,
      horarios: schedules,
      sesiones: sessions
    };
  }

  async listAdminSubscriptions() {
    return this.suscripciones
      .filter((subscription) => subscription.estadoSuscripcion !== 'CANCELADA')
      .map((subscription) => {
        const member = this.socios.get(subscription.cedulaSocio);
        const plan = this.planes.find((item) => item.idPlan === subscription.idPlan);
        return {
          ...subscription,
          montoPagadoCompletado: Number(this.pagos
            .filter((payment) =>
              payment.idSuscripcion === subscription.idSuscripcion
              && payment.estadoPago === 'COMPLETADO'
            )
            .reduce((total, payment) => total + payment.montoTotal, 0)
            .toFixed(2)),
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
    if (subscription.cambioInmediato) {
      const suscripcionesVigentes = this.suscripciones.filter((item) =>
        item.cedulaSocio === subscription.cedulaSocio
        && item.estadoSuscripcion === 'ACTIVA'
        && item.fechaFin >= hoy
      );
      if (suscripcionesVigentes.length === 0) {
        const err = new Error('El socio no tiene una suscripción activa o programada para cambiar.');
        err.statusCode = 409;
        throw err;
      }

      const suscripcionAnterior = suscripcionesVigentes
        .slice()
        .sort((a, b) => a.fechaInicio.localeCompare(b.fechaInicio))[0];
      const diasEntre = (inicio, fin) => Math.max(
        0,
        Math.round((Date.parse(`${fin}T00:00:00Z`) - Date.parse(`${inicio}T00:00:00Z`)) / 86400000)
      );
      const creditoDisponible = Number(suscripcionesVigentes.reduce((total, item) => {
        const periodoDias = diasEntre(item.fechaInicio, item.fechaFin);
        if (periodoDias === 0) return total;

        const inicioRestante = item.fechaInicio > hoy ? item.fechaInicio : hoy;
        const diasRestantes = diasEntre(inicioRestante, item.fechaFin);
        const pagosCompletados = this.pagos
          .filter((pago) => pago.idSuscripcion === item.idSuscripcion && pago.estadoPago === 'COMPLETADO')
          .reduce((sum, pago) => sum + pago.montoTotal, 0);
        return total + Number((pagosCompletados * diasRestantes / periodoDias).toFixed(2));
      }, 0).toFixed(2));
      const maximoCredito = Math.max(
        0,
        Number((plan.precio + subscription.impuesto - subscription.descuento - 0.01).toFixed(2))
      );
      const creditoAplicado = Number(Math.min(creditoDisponible, maximoCredito).toFixed(2));
      const descuentoTotal = Number((subscription.descuento + creditoAplicado).toFixed(2));
      const montoTotal = Number((plan.precio - descuentoTotal + subscription.impuesto).toFixed(2));
      const activasAnteriores = this.suscripciones.filter((item) =>
        item.cedulaSocio === subscription.cedulaSocio && item.estadoSuscripcion === 'ACTIVA'
      );
      for (const anterior of activasAnteriores) {
        const previous = { ...anterior };
        anterior.estadoSuscripcion = 'CANCELADA';
        this.recordAudit('Suscripciones', 'UPDATE', anterior.idSuscripcion, previous, anterior);
        this.recordAlert(
          'CAMBIO_CRITICO',
          'ALTA',
          subscription.cedulaSocio,
          `Suscripción #${anterior.idSuscripcion} fue CANCELADA por un cambio inmediato de plan.`
        );
      }

      const idSuscripcion = this.nextSuscripcionId++;
      const fechaFin = addDays(hoy, plan.duracionDias);
      const numeroFactura = `FAC-${hoy.replaceAll('-', '')}-${String(idSuscripcion).padStart(6, '0')}`;
      const record = {
        idSuscripcion,
        cedulaSocio: subscription.cedulaSocio,
        idPlan: plan.idPlan,
        idSuscripcionAnterior: suscripcionAnterior.idSuscripcion,
        nombreSocio: member.nombreCompleto,
        nombrePlan: plan.nombrePlan,
        fechaInicio: hoy,
        fechaFin,
        estadoSuscripcion: 'ACTIVA',
        renovacionAutomatica: subscription.renovacionAutomatica,
        tipoPago: 'RENOVACION',
        numeroFactura,
        metodoPago: subscription.metodoPago,
        referenciaPago: subscription.referenciaPago,
        monto: plan.precio,
        descuento: descuentoTotal,
        impuesto: subscription.impuesto,
        montoTotal,
        estadoPago: 'COMPLETADO'
      };
      this.suscripciones.push(record);
      this.pagos.push({
        idPago: this.nextPaymentId++,
        idSuscripcion,
        idPlan: plan.idPlan,
        cedulaSocio: subscription.cedulaSocio,
        numeroFactura,
        monto: plan.precio,
        descuento: descuentoTotal,
        impuesto: subscription.impuesto,
        montoTotal,
        metodoPago: subscription.metodoPago,
        tipoPago: 'RENOVACION',
        referenciaPago: subscription.referenciaPago,
        estadoPago: 'COMPLETADO',
        fechaPago: new Date().toISOString()
      });
      this.recordAudit('Suscripciones', 'INSERT', idSuscripcion, null, record);

      const sobrante = Number((creditoDisponible - creditoAplicado).toFixed(2));
      const mensajeSobrante = sobrante > 0
        ? ` El crédito restante de ${sobrante.toFixed(2)} no genera saldo ni devolución.`
        : '';
      return {
        idSuscripcion,
        numeroFactura,
        fechaInicio: hoy,
        fechaFin,
        estadoSuscripcion: 'ACTIVA',
        tipoPago: 'RENOVACION',
        montoTotal,
        creditoAplicado,
        creditoDisponible,
        mensaje: `Cambio de plan completado. Factura ${numeroFactura}. Crédito aplicado: ${creditoAplicado.toFixed(2)}.${mensajeSobrante}`
      };
    }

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
      idSuscripcionAnterior: anterior?.idSuscripcion ?? null,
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
    this.pagos.push({
      idPago: this.nextPaymentId++,
      idSuscripcion,
      idPlan: plan.idPlan,
      cedulaSocio: subscription.cedulaSocio,
      numeroFactura,
      monto: plan.precio,
      descuento: subscription.descuento,
      impuesto: subscription.impuesto,
      montoTotal,
      metodoPago: subscription.metodoPago,
      tipoPago,
      referenciaPago: subscription.referenciaPago,
      estadoPago: 'COMPLETADO',
      fechaPago: new Date().toISOString()
    });
    this.recordAudit('Suscripciones', 'INSERT', idSuscripcion, null, record);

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

  async listAdminAttendance() {
    return this.asistencias
      .slice()
      .sort((a, b) => b.fechaHoraEntrada.localeCompare(a.fechaHoraEntrada))
      .slice(0, 100)
      .map((attendance) => ({
        ...attendance,
        abierta: !attendance.fechaHoraSalida,
        nombreSocio: this.socios.get(attendance.cedulaSocio)?.nombreCompleto || 'Socio no disponible'
      }));
  }

  async listAdminPeakHours() {
    const days = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    const groups = new Map();
    for (const attendance of this.asistencias) {
      const enteredAt = new Date(attendance.fechaHoraEntrada);
      const dayIndex = enteredAt.getUTCDay();
      const hour = enteredAt.getUTCHours();
      const key = `${dayIndex}-${hour}`;
      const group = groups.get(key) || {
        diaSemana: days[dayIndex],
        horaDelDia: hour,
        totalEntradas: 0,
        totalMinutosEstancia: 0,
        visitasCerradas: 0
      };
      group.totalEntradas += 1;
      if (attendance.fechaHoraSalida) {
        group.totalMinutosEstancia +=
          (new Date(attendance.fechaHoraSalida) - enteredAt) / 60000;
        group.visitasCerradas += 1;
      }
      groups.set(key, group);
    }

    return [...groups.values()]
      .map(({ totalMinutosEstancia, visitasCerradas, ...group }) => ({
        ...group,
        promedioMinutosEstancia: visitasCerradas
          ? Number((totalMinutosEstancia / visitasCerradas).toFixed(1))
          : null
      }))
      .sort((a, b) => b.totalEntradas - a.totalEntradas || a.horaDelDia - b.horaDelDia);
  }

  async registerAdminEntry({ cedulaSocio, metodoAcceso }) {
    const member = this.socios.get(cedulaSocio);
    if (!member) {
      return { idAsistencia: null, permitido: false, mensaje: 'Socio no registrado en el sistema.' };
    }
    if (member.estado !== 'ACTIVO') {
      this.recordAlert('ACCESO_DENEGADO', 'ALTA', cedulaSocio, `Intento de acceso de socio en estado ${member.estado}.`);
      return { idAsistencia: null, permitido: false, mensaje: `Acceso denegado: socio en estado ${member.estado}.` };
    }

    const today = new Date().toISOString().slice(0, 10);
    const subscription = this.suscripciones
      .filter((item) =>
        item.cedulaSocio === cedulaSocio
        && item.estadoSuscripcion === 'ACTIVA'
        && item.fechaInicio <= today
        && item.fechaFin >= today
      )
      .sort((a, b) => b.fechaFin.localeCompare(a.fechaFin))[0];
    if (!subscription) {
      this.recordAlert('ACCESO_DENEGADO', 'MEDIA', cedulaSocio, 'Intento de acceso sin suscripción activa o con plan vencido.');
      return {
        idAsistencia: null,
        permitido: false,
        mensaje: 'Acceso denegado: no posee una suscripción activa vigente.'
      };
    }

    const todayVisits = this.asistencias.filter((attendance) =>
      attendance.cedulaSocio === cedulaSocio
      && attendance.fechaHoraEntrada.slice(0, 10) === today
    );
    if (todayVisits.some((attendance) => !attendance.fechaHoraSalida)) {
      return {
        idAsistencia: null,
        permitido: false,
        mensaje: 'El socio ya tiene una entrada activa sin salida registrada hoy.'
      };
    }

    const plan = this.planes.find((item) => item.idPlan === subscription.idPlan);
    if (todayVisits.length >= plan.maxVisitasDiarias) {
      this.recordAlert('ACCESO_DENEGADO', 'BAJA', cedulaSocio, 'Límite máximo de visitas diarias alcanzado para su plan.');
      return {
        idAsistencia: null,
        permitido: false,
        mensaje: 'Acceso denegado: límite de visitas diarias alcanzado.'
      };
    }

    const attendance = {
      idAsistencia: this.nextAsistenciaId++,
      cedulaSocio,
      idSuscripcion: subscription.idSuscripcion,
      fechaHoraEntrada: new Date().toISOString(),
      fechaHoraSalida: null,
      metodoAcceso
    };
    this.asistencias.push(attendance);
    this.recordAudit('Asistencia', 'INSERT', attendance.idAsistencia, null, attendance);
    return {
      idAsistencia: attendance.idAsistencia,
      permitido: true,
      mensaje: 'Acceso permitido. ¡Bienvenido al gimnasio!'
    };
  }

  async registerAdminExit(cedulaSocio) {
    const attendance = this.asistencias
      .filter((item) => item.cedulaSocio === cedulaSocio && !item.fechaHoraSalida)
      .sort((a, b) => b.fechaHoraEntrada.localeCompare(a.fechaHoraEntrada))[0];
    if (!attendance) {
      return { registrada: false, mensaje: 'No se encontró una entrada abierta para este socio.' };
    }

    const previous = { ...attendance };
    attendance.fechaHoraSalida = new Date().toISOString();
    this.recordAudit('Asistencia', 'UPDATE', attendance.idAsistencia, previous, attendance);
    return { registrada: true, mensaje: 'Salida registrada correctamente.' };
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
        },
        {
          cedula: 19654321, nombre: 'Luis', apellido: 'Salazar', nombreCompleto: 'Luis Salazar',
          telefono: '0412-5553040', correo: 'luis.salazar@gimnasio.com', fechaNacimiento: '1988-11-03',
          fechaContratacion: null, estado: 'ACTIVO',
          contacto: { nombre: 'Ana', apellido: 'Salazar', telefono: '0412-9993003', parentesco: 'Hermana' }
        }
    ],
    especialidades: [
      { idEspecialidad: 1, nombreEspecialidad: 'Musculación e Hipertrofia', descripcion: 'Entrenamiento de fuerza y desarrollo muscular con pesas libres y máquinas.' },
      { idEspecialidad: 2, nombreEspecialidad: 'Entrenamiento Funcional', descripcion: 'Circuitos de alta intensidad, movilidad, agilidad y resistencia cardiovascular.' },
      { idEspecialidad: 3, nombreEspecialidad: 'Spinning y Cardio', descripcion: 'Sesiones grupales de ciclismo indoor para quema calórica y resistencia.' },
      { idEspecialidad: 4, nombreEspecialidad: 'Pilates y Rehabilitación', descripcion: 'Control postural, flexibilidad y fortalecimiento del core.' }
    ],
    certificaciones: [
      { idEspecialidadEntrenador: 1, idEspecialidad: 1, cedulaEntrenador: 18452310, nivelCertificacion: 'MASTER', fechaCertificacion: '2020-03-15' },
      { idEspecialidadEntrenador: 2, idEspecialidad: 2, cedulaEntrenador: 18452310, nivelCertificacion: 'AVANZADO', fechaCertificacion: '2021-07-10' },
      { idEspecialidadEntrenador: 3, idEspecialidad: 2, cedulaEntrenador: 20123987, nivelCertificacion: 'MASTER', fechaCertificacion: '2021-01-20' },
      { idEspecialidadEntrenador: 4, idEspecialidad: 3, cedulaEntrenador: 20123987, nivelCertificacion: 'AVANZADO', fechaCertificacion: '2022-05-12' },
      { idEspecialidadEntrenador: 5, idEspecialidad: 4, cedulaEntrenador: 19654321, nivelCertificacion: 'MASTER', fechaCertificacion: '2019-08-30' }
    ],
    horarios: [
      { idHorario: 1, cedulaEntrenador: 18452310, idEspecialidad: 1, diaSemana: 'LUNES', horaInicio: '07:00', horaFin: '09:00', zonaGimnasio: 'Área de Pesas', cupoMaximo: 8, cuposOcupados: 0, estadoHorario: 'DISPONIBLE' },
      { idHorario: 2, cedulaEntrenador: 18452310, idEspecialidad: 1, diaSemana: 'MIERCOLES', horaInicio: '17:00', horaFin: '19:00', zonaGimnasio: 'Área de Pesas', cupoMaximo: 8, cuposOcupados: 0, estadoHorario: 'DISPONIBLE' },
      { idHorario: 3, cedulaEntrenador: 20123987, idEspecialidad: 2, diaSemana: 'MARTES', horaInicio: '08:00', horaFin: '09:30', zonaGimnasio: 'Salón Funcional', cupoMaximo: 12, cuposOcupados: 0, estadoHorario: 'DISPONIBLE' },
      { idHorario: 4, cedulaEntrenador: 20123987, idEspecialidad: 3, diaSemana: 'JUEVES', horaInicio: '18:00', horaFin: '19:00', zonaGimnasio: 'Salón Spinning', cupoMaximo: 15, cuposOcupados: 0, estadoHorario: 'DISPONIBLE' },
      { idHorario: 5, cedulaEntrenador: 19654321, idEspecialidad: 4, diaSemana: 'VIERNES', horaInicio: '09:00', horaFin: '10:30', zonaGimnasio: 'Salón Pilates', cupoMaximo: 6, cuposOcupados: 0, estadoHorario: 'DISPONIBLE' }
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
