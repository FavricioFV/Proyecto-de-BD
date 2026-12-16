import { readFileSync } from 'node:fs';

/**
 * Adaptador MySQL que ejecuta directamente los procedimientos almacenados
 * definidos en Proyecto_BD.sql usando mysql2/promise.
 */
async function withTransaction(pool, callback) {
  const conn = await pool.getConnection();
  let transactionStarted = false;
  try {
    await conn.beginTransaction();
    transactionStarted = true;
    const result = await callback(conn);
    await conn.commit();
    return result;
  } catch (err) {
    if (transactionStarted) await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY') {
      const conflict = new Error('La cédula, teléfono o correo ya está registrado.');
      conflict.statusCode = 409;
      throw conflict;
    }
    throw err;
  } finally {
    conn.release();
  }
}

async function saveEmergencyContact(conn, person) {
  const column = person.rol === 'SOCIO' ? 'cedulaSocio' : 'cedulaEntrenador';
  const [contacts] = await conn.execute(
    `SELECT idContacto FROM ContactoEmergencia WHERE ${column} = ? ORDER BY idContacto LIMIT 1 FOR UPDATE`,
    [person.cedula]
  );
  const values = [
    person.contacto.nombre,
    person.contacto.apellido,
    person.contacto.telefono,
    person.contacto.parentesco
  ];

  if (contacts.length) {
    await conn.execute(
      'UPDATE ContactoEmergencia SET nombreContacto = ?, apellidoContacto = ?, telefonoContacto = ?, parentesco = ? WHERE idContacto = ?',
      [...values, contacts[0].idContacto]
    );
    return;
  }

  await conn.execute(
    `INSERT INTO ContactoEmergencia (nombreContacto, apellidoContacto, telefonoContacto, parentesco, ${column}) VALUES (?, ?, ?, ?, ?)`,
    [...values, person.cedula]
  );
}

export class MysqlAuthStore {
  constructor(pool) {
    this.pool = pool;
  }

  static async createFromEnv(env = process.env) {
    const mysql = await import('mysql2/promise');
    const ssl = env.DB_SSL_CA
      ? {
          ca: readFileSync(env.DB_SSL_CA),
          ...(env.DB_SSL_SERVER_NAME ? { servername: env.DB_SSL_SERVER_NAME } : {})
        }
      : undefined;
    const pool = mysql.createPool({
      host: env.DB_HOST || '127.0.0.1',
      port: Number(env.DB_PORT || 3306),
      user: env.DB_USER || 'root',
      password: env.DB_PASSWORD || '',
      database: env.DB_NAME || 'Gimnasio',
      ...(ssl ? { ssl } : {}),
      waitForConnections: true,
      connectionLimit: 10
    });
    return new MysqlAuthStore(pool);
  }

  async verifyCedula(cedula) {
    const conn = await this.pool.getConnection();
    try {
      await conn.query(
        'CALL sp_verificar_cedula_asociada(?, @asoc, @rol, @nom, @cor, @reg, @msg)',
        [cedula]
      );
      const [rows] = await conn.query(
        'SELECT @asoc AS asociado, @rol AS rol, @nom AS nombreCompleto, @cor AS correoSugerido, @reg AS yaRegistrado, @msg AS mensaje'
      );
      const r = rows[0];
      return {
        asociado: Boolean(r.asociado),
        rol: r.rol,
        nombreCompleto: r.nombreCompleto,
        correoSugerido: r.correoSugerido,
        yaRegistrado: Boolean(r.yaRegistrado),
        mensaje: r.mensaje
      };
    } finally {
      conn.release();
    }
  }

  async registerCredentials({ cedula, nombreUsuario, correoLogin, passwordHash }) {
    const conn = await this.pool.getConnection();
    try {
      await conn.query(
        'CALL sp_registrar_credenciales_usuario(?, ?, ?, ?, @idUsuario, @rol, @msg)',
        [cedula, nombreUsuario, correoLogin, passwordHash]
      );
      const [rows] = await conn.query(
        'SELECT @idUsuario AS idUsuario, @rol AS rol, @msg AS mensaje'
      );
      return rows[0];
    } catch (err) {
      if (err.sqlState === '45000') {
        const conflict = new Error(err.message);
        conflict.statusCode = 409;
        throw conflict;
      }
      throw err;
    } finally {
      conn.release();
    }
  }

  async findUserForLogin(identificador) {
    const [resultSets] = await this.pool.query('CALL sp_obtener_usuario_login(?)', [identificador]);
    const rows = resultSets[0] || [];
    return rows[0] || null;
  }

  async recordLoginAttempt(idUsuario, exito) {
    const conn = await this.pool.getConnection();
    try {
      await conn.query(
        'CALL sp_registrar_resultado_login(?, ?, @estado, @intentos, @bloqueadoHasta)',
        [idUsuario, exito]
      );
      const [rows] = await conn.query(
        'SELECT @estado AS estadoCuenta, @intentos AS intentosFallidos, @bloqueadoHasta AS bloqueadoHasta'
      );
      return rows[0];
    } finally {
      conn.release();
    }
  }

  async listAdminPeople() {
    const [rows] = await this.pool.query(`
      SELECT
        'SOCIO' AS rol,
        s.cedulaSocio AS cedula,
        s.nombreSocio AS nombre,
        s.apellidoSocio AS apellido,
        s.telefonoSocio AS telefono,
        s.correoSocio AS correo,
        DATE_FORMAT(s.fechaNacSocio, '%Y-%m-%d') AS fechaNacimiento,
        NULL AS fechaContratacion,
        s.genero,
        s.direccion,
        s.estadoSocio AS estado,
        (SELECT c.nombreContacto FROM ContactoEmergencia c WHERE c.cedulaSocio = s.cedulaSocio ORDER BY c.idContacto LIMIT 1) AS contactoNombre,
        (SELECT c.apellidoContacto FROM ContactoEmergencia c WHERE c.cedulaSocio = s.cedulaSocio ORDER BY c.idContacto LIMIT 1) AS contactoApellido,
        (SELECT c.telefonoContacto FROM ContactoEmergencia c WHERE c.cedulaSocio = s.cedulaSocio ORDER BY c.idContacto LIMIT 1) AS contactoTelefono,
        (SELECT c.parentesco FROM ContactoEmergencia c WHERE c.cedulaSocio = s.cedulaSocio ORDER BY c.idContacto LIMIT 1) AS contactoParentesco
      FROM Socio s
      UNION ALL
      SELECT
        'ENTRENADOR' AS rol,
        e.cedulaEntrenador AS cedula,
        e.nombreEntrenador AS nombre,
        e.apellidoEntrenador AS apellido,
        e.telefonoEntrenador AS telefono,
        e.correoEntrenador AS correo,
        DATE_FORMAT(e.fechaNacEntrenador, '%Y-%m-%d') AS fechaNacimiento,
        DATE_FORMAT(e.fechaContratacion, '%Y-%m-%d') AS fechaContratacion,
        NULL AS genero,
        NULL AS direccion,
        e.estadoEntrenador AS estado,
        (SELECT c.nombreContacto FROM ContactoEmergencia c WHERE c.cedulaEntrenador = e.cedulaEntrenador ORDER BY c.idContacto LIMIT 1) AS contactoNombre,
        (SELECT c.apellidoContacto FROM ContactoEmergencia c WHERE c.cedulaEntrenador = e.cedulaEntrenador ORDER BY c.idContacto LIMIT 1) AS contactoApellido,
        (SELECT c.telefonoContacto FROM ContactoEmergencia c WHERE c.cedulaEntrenador = e.cedulaEntrenador ORDER BY c.idContacto LIMIT 1) AS contactoTelefono,
        (SELECT c.parentesco FROM ContactoEmergencia c WHERE c.cedulaEntrenador = e.cedulaEntrenador ORDER BY c.idContacto LIMIT 1) AS contactoParentesco
      FROM Entrenador e
      ORDER BY apellido, nombre
    `);

    return rows.map((row) => ({
      rol: row.rol,
      cedula: row.cedula,
      nombre: row.nombre,
      apellido: row.apellido,
      telefono: row.telefono,
      correo: row.correo,
      fechaNacimiento: row.fechaNacimiento,
      fechaContratacion: row.fechaContratacion,
      genero: row.genero,
      direccion: row.direccion,
      estado: row.estado,
      contacto: row.contactoNombre
        ? {
            nombre: row.contactoNombre,
            apellido: row.contactoApellido,
            telefono: row.contactoTelefono,
            parentesco: row.contactoParentesco
          }
        : null
    }));
  }

  async createAdminPerson(person) {
    return withTransaction(this.pool, async (conn) => {
      const [existing] = await conn.execute(
        'SELECT cedulaSocio AS cedula FROM Socio WHERE cedulaSocio = ? UNION ALL SELECT cedulaEntrenador AS cedula FROM Entrenador WHERE cedulaEntrenador = ? UNION ALL SELECT cedulaAdmin AS cedula FROM Administrador WHERE cedulaAdmin = ? LIMIT 1',
        [person.cedula, person.cedula, person.cedula]
      );
      if (existing.length) {
        const conflict = new Error('Ya existe una ficha con esa cédula.');
        conflict.statusCode = 409;
        throw conflict;
      }

      if (person.rol === 'SOCIO') {
        await conn.execute(
          'INSERT INTO Socio (cedulaSocio, nombreSocio, apellidoSocio, telefonoSocio, correoSocio, fechaNacSocio, genero, direccion, estadoSocio) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [
            person.cedula,
            person.nombre,
            person.apellido,
            person.telefono,
            person.correo,
            person.fechaNacimiento,
            person.genero,
            person.direccion,
            person.estado
          ]
        );
      } else {
        await conn.execute(
          'INSERT INTO Entrenador (cedulaEntrenador, nombreEntrenador, apellidoEntrenador, telefonoEntrenador, correoEntrenador, fechaNacEntrenador, fechaContratacion, estadoEntrenador) VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, CURRENT_DATE), ?)',
          [
            person.cedula,
            person.nombre,
            person.apellido,
            person.telefono,
            person.correo,
            person.fechaNacimiento,
            person.fechaContratacion || null,
            person.estado
          ]
        );
      }

      await saveEmergencyContact(conn, person);
      return { mensaje: `Ficha de ${person.rol.toLowerCase()} creada correctamente.` };
    });
  }

  async updateAdminPerson(cedula, person) {
    return withTransaction(this.pool, async (conn) => {
      const table = person.rol === 'SOCIO' ? 'Socio' : 'Entrenador';
      const idColumn = person.rol === 'SOCIO' ? 'cedulaSocio' : 'cedulaEntrenador';
      const [existing] = await conn.execute(
        `SELECT ${idColumn} FROM ${table} WHERE ${idColumn} = ? FOR UPDATE`,
        [cedula]
      );
      if (!existing.length) {
        const notFound = new Error('No se encontró la ficha solicitada.');
        notFound.statusCode = 404;
        throw notFound;
      }

      if (person.rol === 'SOCIO') {
        await conn.execute(
          'UPDATE Socio SET nombreSocio = ?, apellidoSocio = ?, telefonoSocio = ?, correoSocio = ?, fechaNacSocio = ?, genero = ?, direccion = ?, estadoSocio = ? WHERE cedulaSocio = ?',
          [
            person.nombre,
            person.apellido,
            person.telefono,
            person.correo,
            person.fechaNacimiento,
            person.genero,
            person.direccion,
            person.estado,
            cedula
          ]
        );
      } else {
        await conn.execute(
          'UPDATE Entrenador SET nombreEntrenador = ?, apellidoEntrenador = ?, telefonoEntrenador = ?, correoEntrenador = ?, fechaNacEntrenador = ?, fechaContratacion = COALESCE(?, fechaContratacion), estadoEntrenador = ? WHERE cedulaEntrenador = ?',
          [
            person.nombre,
            person.apellido,
            person.telefono,
            person.correo,
            person.fechaNacimiento,
            person.fechaContratacion || null,
            person.estado,
            cedula
          ]
        );
      }

      await saveEmergencyContact(conn, { ...person, cedula });
      return { mensaje: 'Ficha actualizada correctamente.' };
    });
  }

  async listAdminPlans() {
    const [rows] = await this.pool.query(
      'SELECT idPlan, nombrePlan, tipoPlan, descripcion, duracionDias, precio, incluyeEntrenador, maxVisitasDiarias, estadoPlan FROM Planes ORDER BY estadoPlan, nombrePlan'
    );
    return rows.map((row) => ({
      ...row,
      precio: Number(row.precio),
      incluyeEntrenador: Boolean(row.incluyeEntrenador)
    }));
  }

  async saveAdminPlan(plan) {
    if (plan.idPlan) {
      const [result] = await this.pool.execute(
        'UPDATE Planes SET nombrePlan = ?, tipoPlan = ?, descripcion = ?, duracionDias = ?, precio = ?, incluyeEntrenador = ?, maxVisitasDiarias = ?, estadoPlan = ? WHERE idPlan = ?',
        [
          plan.nombrePlan,
          plan.tipoPlan,
          plan.descripcion,
          plan.duracionDias,
          plan.precio,
          plan.incluyeEntrenador,
          plan.maxVisitasDiarias,
          plan.estadoPlan,
          plan.idPlan
        ]
      );
      if (!result.affectedRows) {
        const notFound = new Error('No se encontró el plan solicitado.');
        notFound.statusCode = 404;
        throw notFound;
      }
      return { idPlan: plan.idPlan, mensaje: 'Plan actualizado correctamente.' };
    }

    const [result] = await this.pool.execute(
      'INSERT INTO Planes (nombrePlan, tipoPlan, descripcion, duracionDias, precio, incluyeEntrenador, maxVisitasDiarias, estadoPlan) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [
        plan.nombrePlan,
        plan.tipoPlan,
        plan.descripcion,
        plan.duracionDias,
        plan.precio,
        plan.incluyeEntrenador,
        plan.maxVisitasDiarias,
        plan.estadoPlan
      ]
    );
    return { idPlan: result.insertId, mensaje: 'Plan creado correctamente.' };
  }

  async listAdminSpecialties() {
    const [rows] = await this.pool.query(
      'SELECT idEspecialidad, nombreEspecialidad, descripcion FROM Especialidad ORDER BY nombreEspecialidad'
    );
    return rows;
  }

  async saveAdminSpecialty(specialty) {
    if (specialty.idEspecialidad) {
      const [result] = await this.pool.execute(
        'UPDATE Especialidad SET nombreEspecialidad = ?, descripcion = ? WHERE idEspecialidad = ?',
        [specialty.nombreEspecialidad, specialty.descripcion, specialty.idEspecialidad]
      );
      if (!result.affectedRows) {
        const notFound = new Error('No se encontró la especialidad solicitada.');
        notFound.statusCode = 404;
        throw notFound;
      }
      return { idEspecialidad: specialty.idEspecialidad, mensaje: 'Especialidad actualizada correctamente.' };
    }
    const [result] = await this.pool.execute(
      'INSERT INTO Especialidad (nombreEspecialidad, descripcion) VALUES (?, ?)',
      [specialty.nombreEspecialidad, specialty.descripcion]
    );
    return { idEspecialidad: result.insertId, mensaje: 'Especialidad creada correctamente.' };
  }

  async listAdminTrainerCertifications() {
    const [rows] = await this.pool.query(`
      SELECT
        ee.idEspecialidadEntrenador,
        ee.cedulaEntrenador,
        CONCAT(e.nombreEntrenador, ' ', e.apellidoEntrenador) AS entrenador,
        ee.idEspecialidad,
        es.nombreEspecialidad,
        ee.nivelCertificacion,
        DATE_FORMAT(ee.fechaCertificacion, '%Y-%m-%d') AS fechaCertificacion
      FROM EspecialidadEntrenador ee
      INNER JOIN Entrenador e ON e.cedulaEntrenador = ee.cedulaEntrenador
      INNER JOIN Especialidad es ON es.idEspecialidad = ee.idEspecialidad
      ORDER BY entrenador, nombreEspecialidad
    `);
    return rows;
  }

  async saveAdminTrainerCertification(certification) {
    const [existing] = await this.pool.execute(
      'SELECT idEspecialidadEntrenador FROM EspecialidadEntrenador WHERE cedulaEntrenador = ? AND idEspecialidad = ?',
      [certification.cedulaEntrenador, certification.idEspecialidad]
    );
    if (existing.length) {
      await this.pool.execute(
        'UPDATE EspecialidadEntrenador SET nivelCertificacion = ?, fechaCertificacion = ? WHERE idEspecialidadEntrenador = ?',
        [certification.nivelCertificacion, certification.fechaCertificacion, existing[0].idEspecialidadEntrenador]
      );
      return { idEspecialidadEntrenador: existing[0].idEspecialidadEntrenador, mensaje: 'Certificación actualizada correctamente.' };
    }
    const [result] = await this.pool.execute(
      'INSERT INTO EspecialidadEntrenador (cedulaEntrenador, idEspecialidad, nivelCertificacion, fechaCertificacion) VALUES (?, ?, ?, ?)',
      [
        certification.cedulaEntrenador,
        certification.idEspecialidad,
        certification.nivelCertificacion,
        certification.fechaCertificacion
      ]
    );
    return { idEspecialidadEntrenador: result.insertId, mensaje: 'Certificación registrada correctamente.' };
  }

  async listAdminSchedules() {
    const [rows] = await this.pool.query(`
      SELECT
        h.idHorario,
        h.cedulaEntrenador,
        CONCAT(e.nombreEntrenador, ' ', e.apellidoEntrenador) AS entrenador,
        h.idEspecialidad,
        es.nombreEspecialidad,
        h.diaSemana,
        TIME_FORMAT(h.horaInicio, '%H:%i') AS horaInicio,
        TIME_FORMAT(h.horaFin, '%H:%i') AS horaFin,
        h.zonaGimnasio,
        h.cupoMaximo,
        h.cuposOcupados,
        h.estadoHorario
      FROM HorarioEntrenador h
      INNER JOIN Entrenador e ON e.cedulaEntrenador = h.cedulaEntrenador
      INNER JOIN Especialidad es ON es.idEspecialidad = h.idEspecialidad
      ORDER BY FIELD(h.diaSemana, 'LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO', 'DOMINGO'),
        h.horaInicio, entrenador
    `);
    return rows.map((row) => ({ ...row, cupoMaximo: Number(row.cupoMaximo), cuposOcupados: Number(row.cuposOcupados) }));
  }

  async saveAdminSchedule(schedule) {
    return withTransaction(this.pool, async (conn) => {
      const [overlaps] = await conn.execute(
        `SELECT idHorario FROM HorarioEntrenador
         WHERE cedulaEntrenador = ? AND diaSemana = ? AND estadoHorario <> 'INACTIVO'
           AND horaInicio < ? AND horaFin > ? AND (? IS NULL OR idHorario <> ?) LIMIT 1`,
        [
          schedule.cedulaEntrenador,
          schedule.diaSemana,
          schedule.horaFin,
          schedule.horaInicio,
          schedule.idHorario,
          schedule.idHorario
        ]
      );
      if (overlaps.length) {
        const conflict = new Error('El entrenador ya tiene un horario que se cruza en ese día.');
        conflict.statusCode = 409;
        throw conflict;
      }

      let occupied = 0;
      if (schedule.idHorario) {
        const [current] = await conn.execute(
          'SELECT cuposOcupados FROM HorarioEntrenador WHERE idHorario = ? FOR UPDATE',
          [schedule.idHorario]
        );
        if (!current.length) {
          const notFound = new Error('No se encontró el horario solicitado.');
          notFound.statusCode = 404;
          throw notFound;
        }
        occupied = Number(current[0].cuposOcupados);
        if (schedule.cupoMaximo < occupied) {
          const conflict = new Error('El cupo máximo no puede ser menor que las plazas ya ocupadas.');
          conflict.statusCode = 409;
          throw conflict;
        }
        const state = schedule.estadoHorario === 'INACTIVO'
          ? 'INACTIVO'
          : occupied >= schedule.cupoMaximo
            ? 'LLENO'
            : 'DISPONIBLE';
        await conn.execute(
          'UPDATE HorarioEntrenador SET cedulaEntrenador = ?, idEspecialidad = ?, diaSemana = ?, horaInicio = ?, horaFin = ?, zonaGimnasio = ?, cupoMaximo = ?, estadoHorario = ? WHERE idHorario = ?',
          [
            schedule.cedulaEntrenador,
            schedule.idEspecialidad,
            schedule.diaSemana,
            schedule.horaInicio,
            schedule.horaFin,
            schedule.zonaGimnasio,
            schedule.cupoMaximo,
            state,
            schedule.idHorario
          ]
        );
        return { idHorario: schedule.idHorario, mensaje: 'Horario actualizado correctamente.' };
      }

      const [result] = await conn.execute(
        'INSERT INTO HorarioEntrenador (cedulaEntrenador, idEspecialidad, diaSemana, horaInicio, horaFin, zonaGimnasio, cupoMaximo, estadoHorario) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          schedule.cedulaEntrenador,
          schedule.idEspecialidad,
          schedule.diaSemana,
          schedule.horaInicio,
          schedule.horaFin,
          schedule.zonaGimnasio,
          schedule.cupoMaximo,
          schedule.estadoHorario
        ]
      );
      return { idHorario: result.insertId, mensaje: 'Horario creado correctamente.' };
    });
  }

  async listAdminAssignments() {
    const [rows] = await this.pool.query(`
      SELECT
        a.idAsignacion,
        a.cedulaSocio,
        CONCAT(s.nombreSocio, ' ', s.apellidoSocio) AS socio,
        a.idHorario,
        CONCAT(e.nombreEntrenador, ' ', e.apellidoEntrenador) AS entrenador,
        es.nombreEspecialidad,
        h.diaSemana,
        TIME_FORMAT(h.horaInicio, '%H:%i') AS horaInicio,
        TIME_FORMAT(h.horaFin, '%H:%i') AS horaFin,
        DATE_FORMAT(a.fechaAsignacion, '%Y-%m-%d') AS fechaAsignacion,
        a.estadoAsignacion,
        a.observaciones
      FROM AsignacionEntrenador a
      INNER JOIN Socio s ON s.cedulaSocio = a.cedulaSocio
      INNER JOIN HorarioEntrenador h ON h.idHorario = a.idHorario
      INNER JOIN Entrenador e ON e.cedulaEntrenador = h.cedulaEntrenador
      INNER JOIN Especialidad es ON es.idEspecialidad = h.idEspecialidad
      ORDER BY a.fechaAsignacion DESC, a.idAsignacion DESC
      LIMIT 200
    `);
    return rows;
  }

  async createAdminAssignment(assignment) {
    const conn = await this.pool.getConnection();
    try {
      await conn.query(
        'CALL sp_asignar_entrenador(?, ?, ?, @idAsignacion)',
        [assignment.cedulaSocio, assignment.idHorario, assignment.observaciones]
      );
      const [rows] = await conn.query('SELECT @idAsignacion AS idAsignacion');
      return { idAsignacion: rows[0].idAsignacion, mensaje: 'Socio asignado al horario correctamente.' };
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') {
        const conflict = new Error('El socio ya tiene una asignación activa en este horario para hoy.');
        conflict.statusCode = 409;
        throw conflict;
      }
      if (err.sqlState === '45000') {
        const conflict = new Error(err.message);
        conflict.statusCode = 409;
        throw conflict;
      }
      throw err;
    } finally {
      conn.release();
    }
  }

  async updateAdminAssignment(idAsignacion, update) {
    return this.updateAssignment(idAsignacion, null, update);
  }

  async updateTrainerAssignment(idAsignacion, cedulaEntrenador, update) {
    return this.updateAssignment(idAsignacion, cedulaEntrenador, update);
  }

  async updateAssignment(idAsignacion, cedulaEntrenador, update) {
    return withTransaction(this.pool, async (conn) => {
      const [rows] = await conn.execute(
        `SELECT a.estadoAsignacion
         FROM AsignacionEntrenador a
         INNER JOIN HorarioEntrenador h ON h.idHorario = a.idHorario
         WHERE a.idAsignacion = ? AND (? IS NULL OR h.cedulaEntrenador = ?)
         FOR UPDATE`,
        [idAsignacion, cedulaEntrenador, cedulaEntrenador]
      );
      if (!rows.length) {
        const notFound = new Error('No se encontró la sesión asignada a este usuario.');
        notFound.statusCode = 404;
        throw notFound;
      }
      if (rows[0].estadoAsignacion !== 'ACTIVA' && update.estadoAsignacion === 'ACTIVA') {
        const conflict = new Error('Una sesión finalizada o cancelada no se puede reactivar.');
        conflict.statusCode = 409;
        throw conflict;
      }
      await conn.execute(
        'UPDATE AsignacionEntrenador SET estadoAsignacion = ?, observaciones = ? WHERE idAsignacion = ?',
        [update.estadoAsignacion, update.observaciones, idAsignacion]
      );
      return { mensaje: 'Sesión actualizada correctamente.' };
    });
  }

  async listAdminAnalytics() {
    const [planes, ingresosMensuales, estadosSuscripcion, sociosActivos, horarios] = await Promise.all([
      this.pool.query('SELECT * FROM vw_rendimiento_planes ORDER BY ingresosTotales DESC'),
      this.pool.query('SELECT * FROM vw_ingresos_mensuales ORDER BY periodo DESC, totalRecaudado DESC'),
      this.pool.query('SELECT * FROM vw_estado_suscripciones ORDER BY fechaFin ASC LIMIT 200'),
      this.pool.query('SELECT * FROM vw_socios_activos ORDER BY visitasMesActual DESC LIMIT 200'),
      this.pool.query('SELECT * FROM vw_horarios_entrenadores ORDER BY cuposDisponibles ASC LIMIT 200')
    ]);
    return {
      planes: planes[0].map((row) => ({
        ...row,
        precioLista: Number(row.precioLista),
        totalSuscripciones: Number(row.totalSuscripciones),
        suscripcionesActivas: Number(row.suscripcionesActivas),
        suscripcionesVencidas: Number(row.suscripcionesVencidas),
        ingresosTotales: Number(row.ingresosTotales)
      })),
      ingresosMensuales: ingresosMensuales[0].map((row) => ({
        ...row,
        cantidadPagos: Number(row.cantidadPagos),
        totalRecaudado: Number(row.totalRecaudado)
      })),
      estadosSuscripcion: estadosSuscripcion[0],
      sociosActivos: sociosActivos[0].map((row) => ({ ...row, visitasMesActual: Number(row.visitasMesActual) })),
      horarios: horarios[0].map((row) => ({
        ...row,
        cuposOcupados: Number(row.cuposOcupados),
        cupoMaximo: Number(row.cupoMaximo),
        cuposDisponibles: Number(row.cuposDisponibles)
      }))
    };
  }

  async listAdminAudit() {
    const [rows] = await this.pool.query(`
      SELECT idAuditoria, tablaAfectada, operacion, idRegistro, usuarioDB,
        DATE_FORMAT(fechaEvento, '%Y-%m-%d %H:%i:%s') AS fechaEvento,
        datosAnteriores, datosNuevos
      FROM Auditoria
      ORDER BY fechaEvento DESC, idAuditoria DESC
      LIMIT 200
    `);
    return rows;
  }

  async listAdminAlerts() {
    const [rows] = await this.pool.query(`
      SELECT idAlerta, tipoAlerta, prioridad, cedulaSocio, mensaje, estadoAlerta,
        DATE_FORMAT(fechaAlerta, '%Y-%m-%d %H:%i:%s') AS fechaAlerta
      FROM AlertaSistema
      ORDER BY FIELD(prioridad, 'CRITICA', 'ALTA', 'MEDIA', 'BAJA'), fechaAlerta DESC
      LIMIT 200
    `);
    return rows;
  }

  async updateAdminAlert(idAlerta, estadoAlerta) {
    const [result] = await this.pool.execute(
      'UPDATE AlertaSistema SET estadoAlerta = ? WHERE idAlerta = ?',
      [estadoAlerta, idAlerta]
    );
    if (!result.affectedRows) {
      const [rows] = await this.pool.execute(
        'SELECT idAlerta FROM AlertaSistema WHERE idAlerta = ?',
        [idAlerta]
      );
      if (rows.length) {
        return { mensaje: 'Estado de alerta actualizado correctamente.' };
      }
      const notFound = new Error('No se encontró la alerta solicitada.');
      notFound.statusCode = 404;
      throw notFound;
    }
    return { mensaje: 'Estado de alerta actualizado correctamente.' };
  }

  async getMemberPortal(cedulaSocio) {
    const [profileRows, subscriptionRows, trainerRows, paymentRows, attendanceRows] = await Promise.all([
      this.pool.execute(
        `SELECT cedulaSocio AS cedula, nombreSocio AS nombre, apellidoSocio AS apellido,
          telefonoSocio AS telefono, correoSocio AS correo, estadoSocio AS estado
         FROM Socio WHERE cedulaSocio = ?`,
        [cedulaSocio]
      ),
      this.pool.execute(
        `SELECT * FROM vw_socio_mi_suscripcion
         WHERE cedulaSocio = ? AND idSuscripcion IS NOT NULL
           AND estadoSuscripcion <> 'CANCELADA'
         ORDER BY fechaFin DESC`,
        [cedulaSocio]
      ),
      this.pool.execute(
        'SELECT * FROM vw_socio_mi_entrenador WHERE cedulaSocio = ? ORDER BY fechaAsignacion DESC',
        [cedulaSocio]
      ),
      this.pool.execute(
        `SELECT * FROM vw_socio_mis_pagos WHERE cedulaSocio = ?
         ORDER BY fechaPago DESC, idPago DESC LIMIT 100`,
        [cedulaSocio]
      ),
      this.pool.execute(
        `SELECT idAsistencia, fechaHoraEntrada, fechaHoraSalida, minutosEstancia, metodoAcceso
         FROM vw_socio_mi_asistencia WHERE cedulaSocio = ?
         ORDER BY fechaHoraEntrada DESC LIMIT 100`,
        [cedulaSocio]
      )
    ]);
    return {
      perfil: profileRows[0][0] || null,
      suscripciones: subscriptionRows[0],
      entrenadores: trainerRows[0],
      pagos: paymentRows[0],
      asistencias: attendanceRows[0]
    };
  }

  async cancelMemberSubscription(cedulaSocio, idSuscripcion) {
    return this.cancelSubscription(idSuscripcion, cedulaSocio);
  }

  async cancelAdminSubscription(idSuscripcion) {
    return this.cancelSubscription(idSuscripcion);
  }

  async cancelSubscription(idSuscripcion, cedulaSocio = null) {
    return withTransaction(this.pool, async (conn) => {
      const whereClause = cedulaSocio === null
        ? 'idSuscripcion = ?'
        : 'idSuscripcion = ? AND cedulaSocio = ?';
      const parameters = cedulaSocio === null
        ? [idSuscripcion]
        : [idSuscripcion, cedulaSocio];
      const [rows] = await conn.execute(
        `SELECT estadoSuscripcion FROM Suscripciones
         WHERE ${whereClause} FOR UPDATE`,
        parameters
      );
      if (!rows.length) {
        const notFound = new Error('No se encontró una suscripción del socio.');
        notFound.statusCode = 404;
        throw notFound;
      }
      if (rows[0].estadoSuscripcion !== 'ACTIVA') {
        const conflict = new Error('Solo se pueden cancelar suscripciones activas.');
        conflict.statusCode = 409;
        throw conflict;
      }

      await conn.execute(
        `UPDATE Suscripciones
         SET estadoSuscripcion = 'CANCELADA', renovacionAutomatica = FALSE
         WHERE ${whereClause}`,
        parameters
      );
      return { mensaje: 'Suscripción cancelada y retirada de las listas.' };
    });
  }

  async getTrainerPortal(cedulaEntrenador) {
    const [profileRows, specialtyRows, scheduleRows, assignmentRows] = await Promise.all([
      this.pool.execute(
        `SELECT cedulaEntrenador AS cedula, nombreEntrenador AS nombre,
          apellidoEntrenador AS apellido, telefonoEntrenador AS telefono,
          correoEntrenador AS correo, estadoEntrenador AS estado
         FROM Entrenador WHERE cedulaEntrenador = ?`,
        [cedulaEntrenador]
      ),
      this.pool.execute(
        `SELECT es.idEspecialidad, es.nombreEspecialidad, ee.nivelCertificacion, ee.fechaCertificacion
         FROM EspecialidadEntrenador ee
         INNER JOIN Especialidad es ON es.idEspecialidad = ee.idEspecialidad
         WHERE ee.cedulaEntrenador = ? ORDER BY es.nombreEspecialidad`,
        [cedulaEntrenador]
      ),
      this.pool.execute(
        'SELECT * FROM vw_entrenador_mis_horarios WHERE cedulaEntrenador = ? ORDER BY diaSemana, horaInicio',
        [cedulaEntrenador]
      ),
      this.pool.execute(
        'SELECT * FROM vw_entrenador_mis_socios WHERE cedulaEntrenador = ? ORDER BY diaSemana, horaInicio',
        [cedulaEntrenador]
      )
    ]);
    return {
      perfil: profileRows[0][0] || null,
      especialidades: specialtyRows[0],
      horarios: scheduleRows[0],
      sesiones: assignmentRows[0]
    };
  }

  async listAdminSubscriptions() {
    const [rows] = await this.pool.query(`
      SELECT
        s.idSuscripcion,
        s.cedulaSocio,
        CONCAT(so.nombreSocio, ' ', so.apellidoSocio) AS nombreSocio,
        s.idPlan,
        p.nombrePlan,
        DATE_FORMAT(s.fechaInicio, '%Y-%m-%d') AS fechaInicio,
        DATE_FORMAT(s.fechaFin, '%Y-%m-%d') AS fechaFin,
        s.estadoSuscripcion,
        s.renovacionAutomatica,
        pg.numeroFactura,
        pg.metodoPago,
        pg.tipoPago,
        pg.estadoPago,
        pg.montoTotal,
        COALESCE(pagos.montoPagadoCompletado, 0.00) AS montoPagadoCompletado,
        pg.referenciaPago
      FROM Suscripciones s
      INNER JOIN Socio so ON so.cedulaSocio = s.cedulaSocio
      INNER JOIN Planes p ON p.idPlan = s.idPlan
      LEFT JOIN Pagos pg
        ON pg.idPago = (
          SELECT MAX(pago.idPago)
          FROM Pagos pago
          WHERE pago.idSuscripcion = s.idSuscripcion
        )
      LEFT JOIN (
        SELECT idSuscripcion, SUM(montoTotal) AS montoPagadoCompletado
        FROM Pagos
        WHERE estadoPago = 'COMPLETADO'
        GROUP BY idSuscripcion
      ) pagos ON pagos.idSuscripcion = s.idSuscripcion
      WHERE s.estadoSuscripcion <> 'CANCELADA'
      ORDER BY s.fechaCreacion DESC, s.idSuscripcion DESC
    `);
    return rows.map((row) => ({
      ...row,
      renovacionAutomatica: Boolean(row.renovacionAutomatica),
      montoTotal: row.montoTotal === null ? null : Number(row.montoTotal),
      montoPagadoCompletado: Number(row.montoPagadoCompletado)
    }));
  }

  async contractAdminPlan(subscription) {
    const conn = await this.pool.getConnection();
    try {
      if (subscription.cambioInmediato) {
        await conn.query(
          'CALL sp_cambiar_plan_socio(?, ?, ?, ?, ?, ?, ?, @idSuscripcion, @numeroFactura, @creditoAplicado, @creditoDisponible)',
          [
            subscription.cedulaSocio,
            subscription.idPlan,
            subscription.metodoPago,
            subscription.referenciaPago,
            subscription.descuento,
            subscription.impuesto,
            subscription.renovacionAutomatica
          ]
        );
      } else {
        await conn.query(
          'CALL sp_contratar_o_renovar_suscripcion(?, ?, ?, ?, ?, ?, ?, @idSuscripcion, @numeroFactura)',
          [
            subscription.cedulaSocio,
            subscription.idPlan,
            subscription.metodoPago,
            subscription.referenciaPago,
            subscription.descuento,
            subscription.impuesto,
            subscription.renovacionAutomatica
          ]
        );
      }
      const [rows] = subscription.cambioInmediato
        ? await conn.query(
          'SELECT @idSuscripcion AS idSuscripcion, @numeroFactura AS numeroFactura, @creditoAplicado AS creditoAplicado, @creditoDisponible AS creditoDisponible'
        )
        : await conn.query(
          'SELECT @idSuscripcion AS idSuscripcion, @numeroFactura AS numeroFactura'
        );
      const creditoAplicado = subscription.cambioInmediato ? Number(rows[0].creditoAplicado) : undefined;
      const creditoDisponible = subscription.cambioInmediato ? Number(rows[0].creditoDisponible) : undefined;
      const [details] = await conn.execute(
        `SELECT
          s.idSuscripcion,
          s.cedulaSocio,
          s.idPlan,
          DATE_FORMAT(s.fechaInicio, '%Y-%m-%d') AS fechaInicio,
          DATE_FORMAT(s.fechaFin, '%Y-%m-%d') AS fechaFin,
          s.estadoSuscripcion,
          pg.tipoPago,
          pg.montoTotal
        FROM Suscripciones s
        INNER JOIN Pagos pg ON pg.idSuscripcion = s.idSuscripcion
        WHERE s.idSuscripcion = ?`,
        [rows[0].idSuscripcion]
      );
      return {
        ...details[0],
        numeroFactura: rows[0].numeroFactura,
        montoTotal: Number(details[0].montoTotal),
        ...(subscription.cambioInmediato ? { creditoAplicado, creditoDisponible } : {}),
        mensaje: subscription.cambioInmediato
          ? `Cambio de plan completado. Factura ${rows[0].numeroFactura}. Crédito aplicado: ${creditoAplicado.toFixed(2)}.${creditoDisponible > creditoAplicado ? ` El crédito restante de ${(creditoDisponible - creditoAplicado).toFixed(2)} no genera saldo ni devolución.` : ''}`
          : `Suscripción ${rows[0].idSuscripcion} creada y activada. Factura ${rows[0].numeroFactura}.`
      };
    } catch (err) {
      if (err.sqlState === '45000' && err.message.includes('El total de la factura debe ser mayor que cero.')) {
        const invalidPayment = new Error('El total de la factura debe ser mayor que cero.');
        invalidPayment.statusCode = 400;
        throw invalidPayment;
      }
      if (err.sqlState === '45000' || err.code === 'ER_DUP_ENTRY') {
        const conflict = new Error(err.message);
        conflict.statusCode = 409;
        throw conflict;
      }
      if (err.code === 'ER_CHECK_CONSTRAINT_VIOLATED') {
        const invalidPayment = new Error('El total de la factura debe ser mayor que cero.');
        invalidPayment.statusCode = 400;
        throw invalidPayment;
      }
      throw err;
    } finally {
      conn.release();
    }
  }

  async listAdminAttendance() {
    const [rows] = await this.pool.query(`
      SELECT
        a.idAsistencia,
        a.cedulaSocio,
        CONCAT(s.nombreSocio, ' ', s.apellidoSocio) AS nombreSocio,
        a.idSuscripcion,
        DATE_FORMAT(a.fechaHoraEntrada, '%Y-%m-%d %H:%i:%s') AS fechaHoraEntrada,
        DATE_FORMAT(a.fechaHoraSalida, '%Y-%m-%d %H:%i:%s') AS fechaHoraSalida,
        a.metodoAcceso,
        (a.fechaHoraSalida IS NULL) AS abierta
      FROM Asistencia a
      INNER JOIN Socio s ON s.cedulaSocio = a.cedulaSocio
      ORDER BY a.fechaHoraEntrada DESC
      LIMIT 100
    `);
    return rows.map((row) => ({ ...row, abierta: Boolean(row.abierta) }));
  }

  async listAdminPeakHours() {
    const [rows] = await this.pool.query(
      'SELECT diaSemana, horaDelDia, totalEntradas, promedioMinutosEstancia FROM vw_horas_pico_asistencia'
    );
    return rows.map((row) => ({
      ...row,
      horaDelDia: Number(row.horaDelDia),
      totalEntradas: Number(row.totalEntradas),
      promedioMinutosEstancia: row.promedioMinutosEstancia === null
        ? null
        : Number(row.promedioMinutosEstancia)
    }));
  }

  async registerAdminEntry({ cedulaSocio, metodoAcceso }) {
    const conn = await this.pool.getConnection();
    try {
      await conn.query(
        'CALL sp_registrar_entrada(?, ?, @idAsistencia, @permitido, @mensaje)',
        [cedulaSocio, metodoAcceso]
      );
      const [rows] = await conn.query(
        'SELECT @idAsistencia AS idAsistencia, @permitido AS permitido, @mensaje AS mensaje'
      );
      return {
        ...rows[0],
        permitido: Boolean(rows[0].permitido)
      };
    } finally {
      conn.release();
    }
  }

  async registerAdminExit(cedulaSocio) {
    const conn = await this.pool.getConnection();
    try {
      await conn.query(
        'CALL sp_registrar_salida(?, @mensaje)',
        [cedulaSocio]
      );
      const [rows] = await conn.query('SELECT @mensaje AS mensaje');
      const registrada = rows[0].mensaje === 'Salida registrada correctamente.';
      return { registrada, mensaje: rows[0].mensaje };
    } finally {
      conn.release();
    }
  }
}
