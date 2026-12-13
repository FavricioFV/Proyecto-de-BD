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
    const pool = mysql.createPool({
      host: env.DB_HOST || '127.0.0.1',
      port: Number(env.DB_PORT || 3306),
      user: env.DB_USER || 'root',
      password: env.DB_PASSWORD || '',
      database: env.DB_NAME || 'Gimnasio',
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
      ORDER BY s.fechaCreacion DESC, s.idSuscripcion DESC
    `);
    return rows.map((row) => ({
      ...row,
      renovacionAutomatica: Boolean(row.renovacionAutomatica),
      montoTotal: row.montoTotal === null ? null : Number(row.montoTotal)
    }));
  }

  async contractAdminPlan(subscription) {
    const conn = await this.pool.getConnection();
    try {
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
      const [rows] = await conn.query(
        'SELECT @idSuscripcion AS idSuscripcion, @numeroFactura AS numeroFactura'
      );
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
        mensaje: `Suscripción ${rows[0].idSuscripcion} creada y activada. Factura ${rows[0].numeroFactura}.`
      };
    } catch (err) {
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
}
