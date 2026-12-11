/**
 * Adaptador MySQL que ejecuta directamente los procedimientos almacenados
 * definidos en Proyecto_BD.sql usando mysql2/promise.
 */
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
}
