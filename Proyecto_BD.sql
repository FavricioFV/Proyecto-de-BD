-- ============================================================================
-- PROYECTO FINAL DE BASE DE DATOS
-- Sistema de Gestión de Gimnasios (MySQL 8.0+ / 9.x)
-- ============================================================================
-- Incluye:
--   1. Modelo relacional normalizado (3FN / FNBC) con integridad referencial y CHECKs
--   2. Estrategia de indexación (B-Tree compuestos + Full-Text) y particionamiento
--   3. Triggers de auditoría, integridad de negocio y alertas automáticas
--   4. Procedimientos almacenados transaccionales (ACID) y control de concurrencia
--   5. Vistas analíticas, paneles de control y enmascaramiento de datos (Data Masking)
--   6. Control de acceso basado en roles (RBAC)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS Gimnasio
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE Gimnasio;
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ============================================================================
-- 1. TABLAS PRINCIPALES DEL MODELO DE DATOS (3FN / FNBC)
-- ============================================================================

-- 1.1 Socios del gimnasio
CREATE TABLE Socio (
    cedulaSocio INT UNSIGNED PRIMARY KEY,
    nombreSocio VARCHAR(50) NOT NULL,
    apellidoSocio VARCHAR(50) NOT NULL,
    telefonoSocio VARCHAR(12) NOT NULL UNIQUE,
    correoSocio VARCHAR(100) NULL UNIQUE,
    fechaNacSocio DATE NOT NULL,
    genero ENUM('M', 'F', 'Otro') NOT NULL DEFAULT 'Otro',
    direccion VARCHAR(150) NULL,
    estadoSocio ENUM('ACTIVO', 'INACTIVO', 'SUSPENDIDO') NOT NULL DEFAULT 'ACTIVO',
    fechaRegistro DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fechaActualizacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT chk_socio_cedula CHECK (cedulaSocio BETWEEN 100000 AND 999999999),
    CONSTRAINT chk_socio_nombre CHECK (nombreSocio REGEXP '^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ ]{2,50}$'),
    CONSTRAINT chk_socio_apellido CHECK (apellidoSocio REGEXP '^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ ]{2,50}$'),
    CONSTRAINT chk_socio_telefono CHECK (telefonoSocio REGEXP '^[0-9]{4}-[0-9]{7}$'),
    CONSTRAINT chk_socio_correo CHECK (
        correoSocio IS NULL OR correoSocio REGEXP '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$'
    ),

    INDEX idx_socio_nombre_apellido (apellidoSocio, nombreSocio),
    INDEX idx_socio_estado (estadoSocio)
) ENGINE=InnoDB;

-- 1.2 Entrenadores
CREATE TABLE Entrenador (
    cedulaEntrenador INT UNSIGNED PRIMARY KEY,
    nombreEntrenador VARCHAR(50) NOT NULL,
    apellidoEntrenador VARCHAR(50) NOT NULL,
    telefonoEntrenador VARCHAR(12) NOT NULL UNIQUE,
    correoEntrenador VARCHAR(100) NULL UNIQUE,
    fechaNacEntrenador DATE NOT NULL,
    fechaContratacion DATE NOT NULL DEFAULT (CURRENT_DATE),
    estadoEntrenador ENUM('ACTIVO', 'INACTIVO', 'LICENCIA') NOT NULL DEFAULT 'ACTIVO',
    fechaActualizacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT chk_entrenador_cedula CHECK (cedulaEntrenador BETWEEN 100000 AND 999999999),
    CONSTRAINT chk_entrenador_nombre CHECK (nombreEntrenador REGEXP '^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ ]{2,50}$'),
    CONSTRAINT chk_entrenador_apellido CHECK (apellidoEntrenador REGEXP '^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ ]{2,50}$'),
    CONSTRAINT chk_entrenador_telefono CHECK (telefonoEntrenador REGEXP '^[0-9]{4}-[0-9]{7}$'),
    CONSTRAINT chk_entrenador_correo CHECK (
        correoEntrenador IS NULL OR correoEntrenador REGEXP '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$'
    ),

    INDEX idx_entrenador_estado (estadoEntrenador)
) ENGINE=InnoDB;

-- 1.3 Especialidades de entrenamiento
CREATE TABLE Especialidad (
    idEspecialidad INT AUTO_INCREMENT PRIMARY KEY,
    nombreEspecialidad VARCHAR(50) NOT NULL UNIQUE,
    descripcion VARCHAR(200) NOT NULL,

    FULLTEXT INDEX idx_ft_especialidad (nombreEspecialidad, descripcion)
) ENGINE=InnoDB;

-- 1.4 Relación N:M entre Entrenador y Especialidad
CREATE TABLE EspecialidadEntrenador (
    idEspecialidadEntrenador INT AUTO_INCREMENT PRIMARY KEY,
    idEspecialidad INT NOT NULL,
    cedulaEntrenador INT UNSIGNED NOT NULL,
    nivelCertificacion ENUM('BASICO', 'INTERMEDIO', 'AVANZADO', 'MASTER') NOT NULL DEFAULT 'INTERMEDIO',
    fechaCertificacion DATE NULL,

    CONSTRAINT uq_entrenador_especialidad UNIQUE (cedulaEntrenador, idEspecialidad),
    CONSTRAINT fk_ee_especialidad FOREIGN KEY (idEspecialidad)
        REFERENCES Especialidad(idEspecialidad) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_ee_entrenador FOREIGN KEY (cedulaEntrenador)
        REFERENCES Entrenador(cedulaEntrenador) ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

-- 1.5 Contactos de emergencia (relación exclusiva XOR entre Socio y Entrenador)
CREATE TABLE ContactoEmergencia (
    idContacto INT AUTO_INCREMENT PRIMARY KEY,
    nombreContacto VARCHAR(50) NOT NULL,
    apellidoContacto VARCHAR(50) NOT NULL,
    telefonoContacto VARCHAR(12) NOT NULL,
    parentesco VARCHAR(30) NOT NULL,
    cedulaSocio INT UNSIGNED NULL,
    cedulaEntrenador INT UNSIGNED NULL,

    CONSTRAINT chk_contacto_nombre CHECK (nombreContacto REGEXP '^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ ]{2,50}$'),
    CONSTRAINT chk_contacto_apellido CHECK (apellidoContacto REGEXP '^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ ]{2,50}$'),
    CONSTRAINT chk_contacto_telefono CHECK (telefonoContacto REGEXP '^[0-9]{4}-[0-9]{7}$'),
    CONSTRAINT fk_contacto_socio FOREIGN KEY (cedulaSocio)
        REFERENCES Socio(cedulaSocio) ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_contacto_entrenador FOREIGN KEY (cedulaEntrenador)
        REFERENCES Entrenador(cedulaEntrenador) ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

-- 1.6 Planes de membresía
CREATE TABLE Planes (
    idPlan INT AUTO_INCREMENT PRIMARY KEY,
    nombrePlan VARCHAR(50) NOT NULL UNIQUE,
    tipoPlan ENUM('PASE_DIARIO', 'MENSUAL', 'TRIMESTRAL', 'SEMESTRAL', 'ANUAL', 'ESTUDIANTIL', 'CORPORATIVO') NOT NULL,
    descripcion VARCHAR(250) NOT NULL,
    duracionDias INT NOT NULL,
    precio DECIMAL(10,2) NOT NULL,
    incluyeEntrenador BOOLEAN NOT NULL DEFAULT FALSE,
    maxVisitasDiarias TINYINT UNSIGNED NOT NULL DEFAULT 1,
    estadoPlan ENUM('ACTIVO', 'INACTIVO') NOT NULL DEFAULT 'ACTIVO',

    CONSTRAINT chk_plan_duracion CHECK (duracionDias > 0),
    CONSTRAINT chk_plan_precio CHECK (precio > 0),
    CONSTRAINT chk_plan_visitas CHECK (maxVisitasDiarias >= 1),

    INDEX idx_plan_tipo_estado (tipoPlan, estadoPlan),
    FULLTEXT INDEX idx_ft_planes (nombrePlan, descripcion)
) ENGINE=InnoDB;

-- 1.7 Suscripciones de socios a planes
CREATE TABLE Suscripciones (
    idSuscripcion INT AUTO_INCREMENT PRIMARY KEY,
    cedulaSocio INT UNSIGNED NOT NULL,
    idPlan INT NOT NULL,
    fechaInicio DATE NOT NULL,
    fechaFin DATE NOT NULL,
    estadoSuscripcion ENUM('PENDIENTE', 'ACTIVA', 'VENCIDA', 'CANCELADA', 'RENOVADA') NOT NULL DEFAULT 'PENDIENTE',
    renovacionAutomatica BOOLEAN NOT NULL DEFAULT FALSE,
    idSuscripcionAnterior INT NULL,
    fechaCreacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fechaActualizacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT chk_suscripcion_fechas CHECK (fechaFin >= fechaInicio),
    CONSTRAINT fk_susc_socio FOREIGN KEY (cedulaSocio)
        REFERENCES Socio(cedulaSocio) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_susc_plan FOREIGN KEY (idPlan)
        REFERENCES Planes(idPlan) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_susc_anterior FOREIGN KEY (idSuscripcionAnterior)
        REFERENCES Suscripciones(idSuscripcion) ON UPDATE CASCADE ON DELETE SET NULL,

    -- Índice compuesto para validar rápidamente accesos y vencimientos
    INDEX idx_susc_socio_estado_fin (cedulaSocio, estadoSuscripcion, fechaFin),
    INDEX idx_susc_plan_estado (idPlan, estadoSuscripcion),
    INDEX idx_susc_fechas (fechaInicio, fechaFin)
) ENGINE=InnoDB;

-- 1.8 Pagos y facturación de membresías
CREATE TABLE Pagos (
    idPago INT AUTO_INCREMENT PRIMARY KEY,
    numeroFactura VARCHAR(30) NOT NULL UNIQUE,
    idSuscripcion INT NOT NULL,
    cedulaSocio INT UNSIGNED NOT NULL,
    monto DECIMAL(10,2) NOT NULL,
    descuento DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    impuesto DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    montoTotal DECIMAL(10,2) GENERATED ALWAYS AS (monto - descuento + impuesto) STORED,
    metodoPago ENUM('EFECTIVO', 'TARJETA_DEBITO', 'TARJETA_CREDITO', 'TRANSFERENCIA', 'PAGO_MOVIL') NOT NULL,
    tipoPago ENUM('ALTA', 'RENOVACION', 'RECARGO') NOT NULL DEFAULT 'ALTA',
    referenciaPago VARCHAR(60) NULL UNIQUE,
    estadoPago ENUM('COMPLETADO', 'PENDIENTE', 'ANULADO', 'REEMBOLSADO') NOT NULL DEFAULT 'COMPLETADO',
    fechaPago DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    observaciones VARCHAR(200) NULL,

    CONSTRAINT chk_pago_monto CHECK (monto > 0),
    CONSTRAINT chk_pago_descuento CHECK (descuento >= 0),
    CONSTRAINT chk_pago_impuesto CHECK (impuesto >= 0),
    CONSTRAINT chk_pago_total CHECK ((monto - descuento + impuesto) > 0),

    CONSTRAINT fk_pago_suscripcion FOREIGN KEY (idSuscripcion)
        REFERENCES Suscripciones(idSuscripcion) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_pago_socio FOREIGN KEY (cedulaSocio)
        REFERENCES Socio(cedulaSocio) ON UPDATE CASCADE ON DELETE RESTRICT,

    INDEX idx_pagos_fecha_estado (fechaPago, estadoPago),
    INDEX idx_pagos_socio_fecha (cedulaSocio, fechaPago),
    INDEX idx_pagos_suscripcion (idSuscripcion)
) ENGINE=InnoDB;

-- 1.9 Horarios y plazas de entrenadores
CREATE TABLE HorarioEntrenador (
    idHorario INT AUTO_INCREMENT PRIMARY KEY,
    cedulaEntrenador INT UNSIGNED NOT NULL,
    idEspecialidad INT NOT NULL,
    diaSemana ENUM('LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO', 'DOMINGO') NOT NULL,
    horaInicio TIME NOT NULL,
    horaFin TIME NOT NULL,
    zonaGimnasio VARCHAR(50) NOT NULL,
    cupoMaximo TINYINT UNSIGNED NOT NULL DEFAULT 10,
    cuposOcupados TINYINT UNSIGNED NOT NULL DEFAULT 0,
    estadoHorario ENUM('DISPONIBLE', 'LLENO', 'INACTIVO') NOT NULL DEFAULT 'DISPONIBLE',

    CONSTRAINT chk_horario_horas CHECK (horaFin > horaInicio),
    CONSTRAINT chk_horario_cupo CHECK (cupoMaximo > 0 AND cuposOcupados <= cupoMaximo),

    CONSTRAINT fk_horario_entrenador FOREIGN KEY (cedulaEntrenador)
        REFERENCES Entrenador(cedulaEntrenador) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_horario_especialidad FOREIGN KEY (idEspecialidad)
        REFERENCES Especialidad(idEspecialidad) ON UPDATE CASCADE ON DELETE RESTRICT,

    INDEX idx_horario_entrenador_dia (cedulaEntrenador, diaSemana, horaInicio),
    INDEX idx_horario_estado (estadoHorario, diaSemana)
) ENGINE=InnoDB;

-- 1.10 Asignación de socios a horarios/plazas de entrenador
CREATE TABLE AsignacionEntrenador (
    idAsignacion INT AUTO_INCREMENT PRIMARY KEY,
    cedulaSocio INT UNSIGNED NOT NULL,
    idHorario INT NOT NULL,
    idSuscripcion INT NOT NULL,
    fechaAsignacion DATE NOT NULL DEFAULT (CURRENT_DATE),
    estadoAsignacion ENUM('ACTIVA', 'COMPLETADA', 'CANCELADA') NOT NULL DEFAULT 'ACTIVA',
    asignacionActivaUnica TINYINT
        GENERATED ALWAYS AS (CASE WHEN estadoAsignacion = 'ACTIVA' THEN 1 ELSE NULL END) STORED,
    observaciones VARCHAR(200) NULL,

    CONSTRAINT uq_asignacion_socio_horario_activa
        UNIQUE (cedulaSocio, idHorario, fechaAsignacion, asignacionActivaUnica),
    CONSTRAINT fk_asig_socio FOREIGN KEY (cedulaSocio)
        REFERENCES Socio(cedulaSocio) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_asig_horario FOREIGN KEY (idHorario)
        REFERENCES HorarioEntrenador(idHorario) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_asig_suscripcion FOREIGN KEY (idSuscripcion)
        REFERENCES Suscripciones(idSuscripcion) ON UPDATE CASCADE ON DELETE RESTRICT,

    INDEX idx_asig_horario_estado (idHorario, estadoAsignacion),
    INDEX idx_asig_socio_estado (cedulaSocio, estadoAsignacion)
) ENGINE=InnoDB;

-- 1.11 Registro diario de asistencia (Tabla particionada por año)
-- NOTA TÉCNICA MYSQL: Las tablas particionadas en MySQL no soportan claves foráneas (FOREIGN KEY)
-- ni índices FULLTEXT, y la columna de partición debe formar parte de toda clave primaria/única.
-- La integridad referencial de cedulaSocio e idSuscripcion se garantiza mediante el trigger
-- trg_asistencia_before_insert y los procedimientos almacenados de entrada/salida.
CREATE TABLE Asistencia (
    idAsistencia BIGINT AUTO_INCREMENT,
    cedulaSocio INT UNSIGNED NOT NULL,
    idSuscripcion INT NOT NULL,
    fechaHoraEntrada DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fechaHoraSalida DATETIME NULL,
    metodoAcceso ENUM('CARNET', 'HUELLA', 'QR', 'CEDULA') NOT NULL DEFAULT 'CEDULA',
    observaciones VARCHAR(200) NULL,

    PRIMARY KEY (idAsistencia, fechaHoraEntrada),
    CONSTRAINT chk_asistencia_salida CHECK (
        fechaHoraSalida IS NULL OR fechaHoraSalida >= fechaHoraEntrada
    ),

    INDEX idx_asistencia_socio_fecha (cedulaSocio, fechaHoraEntrada),
    INDEX idx_asistencia_susc_fecha (idSuscripcion, fechaHoraEntrada),
    INDEX idx_asistencia_entrada_salida (fechaHoraEntrada, fechaHoraSalida)
) ENGINE=InnoDB
PARTITION BY RANGE (YEAR(fechaHoraEntrada)) (
    PARTITION p2024 VALUES LESS THAN (2025),
    PARTITION p2025 VALUES LESS THAN (2026),
    PARTITION p2026 VALUES LESS THAN (2027),
    PARTITION p2027 VALUES LESS THAN (2028),
    PARTITION p2028 VALUES LESS THAN (2029),
    PARTITION p_futuro VALUES LESS THAN MAXVALUE
);

-- 1.12 Personal Administrativo del gimnasio
CREATE TABLE Administrador (
    cedulaAdmin INT UNSIGNED PRIMARY KEY,
    nombreAdmin VARCHAR(50) NOT NULL,
    apellidoAdmin VARCHAR(50) NOT NULL,
    telefonoAdmin VARCHAR(12) NOT NULL UNIQUE,
    correoAdmin VARCHAR(100) NULL UNIQUE,
    cargo VARCHAR(50) NOT NULL DEFAULT 'Administrador General',
    estadoAdmin ENUM('ACTIVO', 'INACTIVO') NOT NULL DEFAULT 'ACTIVO',
    fechaRegistro DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_admin_cedula CHECK (cedulaAdmin BETWEEN 100000 AND 999999999),
    CONSTRAINT chk_admin_nombre CHECK (nombreAdmin REGEXP '^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ ]{2,50}$'),
    CONSTRAINT chk_admin_apellido CHECK (apellidoAdmin REGEXP '^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ ]{2,50}$'),
    CONSTRAINT chk_admin_telefono CHECK (telefonoAdmin REGEXP '^[0-9]{4}-[0-9]{7}$'),
    CONSTRAINT chk_admin_correo CHECK (
        correoAdmin IS NULL OR correoAdmin REGEXP '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$'
    )
) ENGINE=InnoDB;

-- 1.13 Cuentas de usuario y credenciales (Autenticación y división por rol ANSI)
-- Garantiza que cada cuenta esté vinculada exactamente a una persona asociada al gimnasio
-- mediante su cédula en Administrador, Entrenador o Socio.
CREATE TABLE UsuarioSistema (
    idUsuario INT AUTO_INCREMENT PRIMARY KEY,
    nombreUsuario VARCHAR(40) NOT NULL UNIQUE,
    correoLogin VARCHAR(100) NOT NULL UNIQUE,
    passwordHash VARCHAR(255) NOT NULL,
    rol ENUM('ADMINISTRADOR', 'ENTRENADOR', 'SOCIO') NOT NULL,
    cedulaAdmin INT UNSIGNED NULL UNIQUE,
    cedulaEntrenador INT UNSIGNED NULL UNIQUE,
    cedulaSocio INT UNSIGNED NULL UNIQUE,
    estadoCuenta ENUM('ACTIVA', 'BLOQUEADA', 'INACTIVA') NOT NULL DEFAULT 'ACTIVA',
    intentosFallidos TINYINT UNSIGNED NOT NULL DEFAULT 0,
    bloqueadoHasta DATETIME NULL,
    ultimoAcceso DATETIME NULL,
    fechaCreacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fechaActualizacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT chk_usuario_nombre CHECK (nombreUsuario REGEXP '^[a-zA-Z0-9._-]{4,40}$'),
    CONSTRAINT chk_usuario_correo CHECK (
        correoLogin REGEXP '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$'
    ),
    CONSTRAINT fk_usuario_admin FOREIGN KEY (cedulaAdmin)
        REFERENCES Administrador(cedulaAdmin) ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_usuario_entrenador FOREIGN KEY (cedulaEntrenador)
        REFERENCES Entrenador(cedulaEntrenador) ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_usuario_socio FOREIGN KEY (cedulaSocio)
        REFERENCES Socio(cedulaSocio) ON UPDATE CASCADE ON DELETE CASCADE,

    INDEX idx_usuario_rol_estado (rol, estadoCuenta)
) ENGINE=InnoDB;

-- ============================================================================
-- 2. TABLAS DE AUDITORÍA Y ALERTAS DEL SISTEMA
-- ============================================================================

CREATE TABLE Auditoria (
    idAuditoria BIGINT AUTO_INCREMENT PRIMARY KEY,
    tablaAfectada VARCHAR(50) NOT NULL,
    operacion ENUM('INSERT', 'UPDATE', 'DELETE') NOT NULL,
    idRegistro VARCHAR(50) NOT NULL,
    usuarioDB VARCHAR(100) NOT NULL,
    fechaEvento DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    datosAnteriores JSON NULL,
    datosNuevos JSON NULL,

    INDEX idx_auditoria_tabla_fecha (tablaAfectada, fechaEvento),
    INDEX idx_auditoria_operacion (operacion, fechaEvento)
) ENGINE=InnoDB;

CREATE TABLE AlertaSistema (
    idAlerta BIGINT AUTO_INCREMENT PRIMARY KEY,
    tipoAlerta ENUM(
        'SUSCRIPCION_POR_VENCER',
        'SUSCRIPCION_VENCIDA',
        'ACCESO_DENEGADO',
        'PAGO_ANULADO',
        'CUPO_LLENO',
        'CAMBIO_CRITICO'
    ) NOT NULL,
    prioridad ENUM('BAJA', 'MEDIA', 'ALTA', 'CRITICA') NOT NULL DEFAULT 'MEDIA',
    cedulaSocio INT UNSIGNED NULL,
    idReferencia INT NULL,
    mensaje VARCHAR(255) NOT NULL,
    estadoAlerta ENUM('PENDIENTE', 'REVISADA', 'RESUELTA') NOT NULL DEFAULT 'PENDIENTE',
    fechaAlerta DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_alerta_socio FOREIGN KEY (cedulaSocio)
        REFERENCES Socio(cedulaSocio) ON UPDATE CASCADE ON DELETE SET NULL,

    INDEX idx_alerta_estado_prioridad (estadoAlerta, prioridad, fechaAlerta),
    INDEX idx_alerta_tipo_fecha (tipoAlerta, fechaAlerta)
) ENGINE=InnoDB;

-- ============================================================================
-- 3. TRIGGERS DE AUDITORÍA, VALIDACIÓN Y ALERTAS AUTOMÁTICAS
-- ============================================================================

DELIMITER //

CREATE TRIGGER trg_contacto_before_insert
BEFORE INSERT ON ContactoEmergencia
FOR EACH ROW
BEGIN
    IF (NEW.cedulaSocio IS NULL AND NEW.cedulaEntrenador IS NULL)
       OR (NEW.cedulaSocio IS NOT NULL AND NEW.cedulaEntrenador IS NOT NULL) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'El contacto debe pertenecer exactamente a un socio o entrenador.';
    END IF;
END //

CREATE TRIGGER trg_contacto_before_update
BEFORE UPDATE ON ContactoEmergencia
FOR EACH ROW
BEGIN
    IF (NEW.cedulaSocio IS NULL AND NEW.cedulaEntrenador IS NULL)
       OR (NEW.cedulaSocio IS NOT NULL AND NEW.cedulaEntrenador IS NOT NULL) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'El contacto debe pertenecer exactamente a un socio o entrenador.';
    END IF;
END //

CREATE TRIGGER trg_usuario_before_insert
BEFORE INSERT ON UsuarioSistema
FOR EACH ROW
BEGIN
    IF NOT (
        (NEW.rol = 'ADMINISTRADOR' AND NEW.cedulaAdmin IS NOT NULL AND NEW.cedulaEntrenador IS NULL AND NEW.cedulaSocio IS NULL)
        OR
        (NEW.rol = 'ENTRENADOR' AND NEW.cedulaEntrenador IS NOT NULL AND NEW.cedulaAdmin IS NULL AND NEW.cedulaSocio IS NULL)
        OR
        (NEW.rol = 'SOCIO' AND NEW.cedulaSocio IS NOT NULL AND NEW.cedulaAdmin IS NULL AND NEW.cedulaEntrenador IS NULL)
    ) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'El rol debe corresponder a una única cédula asociada.';
    END IF;
END //

CREATE TRIGGER trg_usuario_before_update
BEFORE UPDATE ON UsuarioSistema
FOR EACH ROW
BEGIN
    IF NOT (
        (NEW.rol = 'ADMINISTRADOR' AND NEW.cedulaAdmin IS NOT NULL AND NEW.cedulaEntrenador IS NULL AND NEW.cedulaSocio IS NULL)
        OR
        (NEW.rol = 'ENTRENADOR' AND NEW.cedulaEntrenador IS NOT NULL AND NEW.cedulaAdmin IS NULL AND NEW.cedulaSocio IS NULL)
        OR
        (NEW.rol = 'SOCIO' AND NEW.cedulaSocio IS NOT NULL AND NEW.cedulaAdmin IS NULL AND NEW.cedulaEntrenador IS NULL)
    ) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'El rol debe corresponder a una única cédula asociada.';
    END IF;
END //

-- 3.1 Auditoría de modificaciones y eliminaciones en Socio
CREATE TRIGGER trg_socio_after_update
AFTER UPDATE ON Socio
FOR EACH ROW
BEGIN
    INSERT INTO Auditoria (
        tablaAfectada, operacion, idRegistro, usuarioDB, datosAnteriores, datosNuevos
    ) VALUES (
        'Socio',
        'UPDATE',
        CAST(NEW.cedulaSocio AS CHAR),
        CURRENT_USER(),
        JSON_OBJECT(
            'nombre', OLD.nombreSocio,
            'apellido', OLD.apellidoSocio,
            'telefono', OLD.telefonoSocio,
            'correo', OLD.correoSocio,
            'estado', OLD.estadoSocio
        ),
        JSON_OBJECT(
            'nombre', NEW.nombreSocio,
            'apellido', NEW.apellidoSocio,
            'telefono', NEW.telefonoSocio,
            'correo', NEW.correoSocio,
            'estado', NEW.estadoSocio
        )
    );

    IF OLD.estadoSocio <> NEW.estadoSocio AND NEW.estadoSocio = 'SUSPENDIDO' THEN
        INSERT INTO AlertaSistema (tipoAlerta, prioridad, cedulaSocio, mensaje)
        VALUES (
            'CAMBIO_CRITICO',
            'ALTA',
            NEW.cedulaSocio,
            CONCAT('El socio ', NEW.nombreSocio, ' ', NEW.apellidoSocio, ' ha sido SUSPENDIDO.')
        );
    END IF;
END //

CREATE TRIGGER trg_socio_after_delete
AFTER DELETE ON Socio
FOR EACH ROW
BEGIN
    INSERT INTO Auditoria (
        tablaAfectada, operacion, idRegistro, usuarioDB, datosAnteriores
    ) VALUES (
        'Socio',
        'DELETE',
        CAST(OLD.cedulaSocio AS CHAR),
        CURRENT_USER(),
        JSON_OBJECT(
            'nombre', OLD.nombreSocio,
            'apellido', OLD.apellidoSocio,
            'telefono', OLD.telefonoSocio,
            'estado', OLD.estadoSocio
        )
    );
END //

-- 3.2 Validación de Suscripciones antes de insertar
CREATE TRIGGER trg_suscripcion_before_insert
BEFORE INSERT ON Suscripciones
FOR EACH ROW
BEGIN
    DECLARE v_duracion INT;
    DECLARE v_estadoPlan VARCHAR(15);

    SELECT duracionDias, estadoPlan
    INTO v_duracion, v_estadoPlan
    FROM Planes
    WHERE idPlan = NEW.idPlan;

    IF v_estadoPlan <> 'ACTIVO' THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'No se puede crear una suscripción con un plan INACTIVO.';
    END IF;

    -- Si fechaFin viene igual a fechaInicio o nula lógica, calcula según duración del plan
    IF NEW.fechaFin = NEW.fechaInicio AND v_duracion > 1 THEN
        SET NEW.fechaFin = DATE_ADD(NEW.fechaInicio, INTERVAL v_duracion DAY);
    END IF;

    IF NEW.fechaFin < CURRENT_DATE AND NEW.estadoSuscripcion = 'ACTIVA' THEN
        SET NEW.estadoSuscripcion = 'VENCIDA';
    END IF;
END //

-- 3.3 Auditoría y alertas en Suscripciones
CREATE TRIGGER trg_suscripcion_after_update
AFTER UPDATE ON Suscripciones
FOR EACH ROW
BEGIN
    INSERT INTO Auditoria (
        tablaAfectada, operacion, idRegistro, usuarioDB, datosAnteriores, datosNuevos
    ) VALUES (
        'Suscripciones',
        'UPDATE',
        CAST(NEW.idSuscripcion AS CHAR),
        CURRENT_USER(),
        JSON_OBJECT(
            'idPlan', OLD.idPlan,
            'fechaInicio', OLD.fechaInicio,
            'fechaFin', OLD.fechaFin,
            'estado', OLD.estadoSuscripcion
        ),
        JSON_OBJECT(
            'idPlan', NEW.idPlan,
            'fechaInicio', NEW.fechaInicio,
            'fechaFin', NEW.fechaFin,
            'estado', NEW.estadoSuscripcion
        )
    );

    IF OLD.estadoSuscripcion <> NEW.estadoSuscripcion THEN
        IF NEW.estadoSuscripcion = 'VENCIDA' THEN
            INSERT INTO AlertaSistema (tipoAlerta, prioridad, cedulaSocio, idReferencia, mensaje)
            VALUES (
                'SUSCRIPCION_VENCIDA',
                'MEDIA',
                NEW.cedulaSocio,
                NEW.idSuscripcion,
                CONCAT('Suscripción #', NEW.idSuscripcion, ' venció el ', DATE_FORMAT(NEW.fechaFin, '%Y-%m-%d'), '.')
            );
        ELSEIF NEW.estadoSuscripcion = 'CANCELADA' THEN
            INSERT INTO AlertaSistema (tipoAlerta, prioridad, cedulaSocio, idReferencia, mensaje)
            VALUES (
                'CAMBIO_CRITICO',
                'ALTA',
                NEW.cedulaSocio,
                NEW.idSuscripcion,
                CONCAT('Suscripción #', NEW.idSuscripcion, ' fue CANCELADA.')
            );
        END IF;
    END IF;
END //

CREATE TRIGGER trg_suscripcion_after_delete
AFTER DELETE ON Suscripciones
FOR EACH ROW
BEGIN
    INSERT INTO Auditoria (
        tablaAfectada, operacion, idRegistro, usuarioDB, datosAnteriores
    ) VALUES (
        'Suscripciones',
        'DELETE',
        CAST(OLD.idSuscripcion AS CHAR),
        CURRENT_USER(),
        JSON_OBJECT(
            'cedulaSocio', OLD.cedulaSocio,
            'idPlan', OLD.idPlan,
            'fechaInicio', OLD.fechaInicio,
            'fechaFin', OLD.fechaFin,
            'estado', OLD.estadoSuscripcion
        )
    );
END //

-- 3.4 Activación automática y auditoría al registrar o modificar Pagos
CREATE TRIGGER trg_pagos_after_insert
AFTER INSERT ON Pagos
FOR EACH ROW
BEGIN
    INSERT INTO Auditoria (
        tablaAfectada, operacion, idRegistro, usuarioDB, datosNuevos
    ) VALUES (
        'Pagos',
        'INSERT',
        CAST(NEW.idPago AS CHAR),
        CURRENT_USER(),
        JSON_OBJECT(
            'numeroFactura', NEW.numeroFactura,
            'idSuscripcion', NEW.idSuscripcion,
            'cedulaSocio', NEW.cedulaSocio,
            'montoTotal', NEW.montoTotal,
            'metodoPago', NEW.metodoPago,
            'estadoPago', NEW.estadoPago
        )
    );

    IF NEW.estadoPago = 'COMPLETADO' THEN
        UPDATE Suscripciones
        SET estadoSuscripcion = 'ACTIVA'
        WHERE idSuscripcion = NEW.idSuscripcion
          AND estadoSuscripcion = 'PENDIENTE';
    END IF;
END //

CREATE TRIGGER trg_pagos_after_update
AFTER UPDATE ON Pagos
FOR EACH ROW
BEGIN
    INSERT INTO Auditoria (
        tablaAfectada, operacion, idRegistro, usuarioDB, datosAnteriores, datosNuevos
    ) VALUES (
        'Pagos',
        'UPDATE',
        CAST(NEW.idPago AS CHAR),
        CURRENT_USER(),
        JSON_OBJECT('estadoPago', OLD.estadoPago, 'montoTotal', OLD.montoTotal),
        JSON_OBJECT('estadoPago', NEW.estadoPago, 'montoTotal', NEW.montoTotal)
    );

    IF OLD.estadoPago <> NEW.estadoPago AND NEW.estadoPago IN ('ANULADO', 'REEMBOLSADO') THEN
        INSERT INTO AlertaSistema (tipoAlerta, prioridad, cedulaSocio, idReferencia, mensaje)
        VALUES (
            'PAGO_ANULADO',
            'ALTA',
            NEW.cedulaSocio,
            NEW.idPago,
            CONCAT('Factura ', NEW.numeroFactura, ' pasó a estado ', NEW.estadoPago, '.')
        );
    END IF;
END //

-- 3.5 Validación de integridad referencial y vigencia en Asistencia (tabla particionada)
CREATE TRIGGER trg_asistencia_before_insert
BEFORE INSERT ON Asistencia
FOR EACH ROW
BEGIN
    DECLARE v_estadoSocio VARCHAR(15);
    DECLARE v_suscValida INT DEFAULT 0;

    SELECT estadoSocio INTO v_estadoSocio
    FROM Socio
    WHERE cedulaSocio = NEW.cedulaSocio;

    IF v_estadoSocio IS NULL THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Integridad: el socio especificado no existe.';
    END IF;

    IF v_estadoSocio <> 'ACTIVO' THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Acceso denegado: el socio no se encuentra ACTIVO.';
    END IF;

    SELECT COUNT(*) INTO v_suscValida
    FROM Suscripciones
    WHERE idSuscripcion = NEW.idSuscripcion
      AND cedulaSocio = NEW.cedulaSocio
      AND estadoSuscripcion = 'ACTIVA'
      AND DATE(NEW.fechaHoraEntrada) BETWEEN fechaInicio AND fechaFin;

    IF v_suscValida = 0 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Acceso denegado: la suscripción no está ACTIVA o no está vigente para la fecha.';
    END IF;
END //

-- 3.6 Control automático de cupos en HorarioEntrenador al asignar o cancelar
CREATE TRIGGER trg_asignacion_after_insert
AFTER INSERT ON AsignacionEntrenador
FOR EACH ROW
BEGIN
    DECLARE v_ocupados TINYINT UNSIGNED;
    DECLARE v_maximo TINYINT UNSIGNED;

    IF NEW.estadoAsignacion = 'ACTIVA' THEN
        UPDATE HorarioEntrenador
        SET cuposOcupados = cuposOcupados + 1
        WHERE idHorario = NEW.idHorario;

        SELECT cuposOcupados, cupoMaximo
        INTO v_ocupados, v_maximo
        FROM HorarioEntrenador
        WHERE idHorario = NEW.idHorario;

        IF v_ocupados >= v_maximo THEN
            UPDATE HorarioEntrenador
            SET estadoHorario = 'LLENO'
            WHERE idHorario = NEW.idHorario;

            INSERT INTO AlertaSistema (tipoAlerta, prioridad, idReferencia, mensaje)
            VALUES (
                'CUPO_LLENO',
                'BAJA',
                NEW.idHorario,
                CONCAT('El horario de entrenador #', NEW.idHorario, ' alcanzó su cupo máximo (', v_maximo, ').')
            );
        END IF;
    END IF;
END //

CREATE TRIGGER trg_asignacion_after_update
AFTER UPDATE ON AsignacionEntrenador
FOR EACH ROW
BEGIN
    IF OLD.estadoAsignacion = 'ACTIVA' AND NEW.estadoAsignacion IN ('CANCELADA', 'COMPLETADA') THEN
        UPDATE HorarioEntrenador
        SET cuposOcupados = GREATEST(cuposOcupados - 1, 0),
            estadoHorario = IF(estadoHorario = 'LLENO', 'DISPONIBLE', estadoHorario)
        WHERE idHorario = NEW.idHorario;
    END IF;
END //

-- 3.7 Auditoría y alerta de bloqueo en UsuarioSistema
CREATE TRIGGER trg_usuario_after_insert
AFTER INSERT ON UsuarioSistema
FOR EACH ROW
BEGIN
    INSERT INTO Auditoria (
        tablaAfectada, operacion, idRegistro, usuarioDB, datosNuevos
    ) VALUES (
        'UsuarioSistema',
        'INSERT',
        CAST(NEW.idUsuario AS CHAR),
        CURRENT_USER(),
        JSON_OBJECT(
            'nombreUsuario', NEW.nombreUsuario,
            'correoLogin', NEW.correoLogin,
            'rol', NEW.rol,
            'cedulaAsociada', COALESCE(NEW.cedulaAdmin, NEW.cedulaEntrenador, NEW.cedulaSocio)
        )
    );
END //

CREATE TRIGGER trg_usuario_after_update
AFTER UPDATE ON UsuarioSistema
FOR EACH ROW
BEGIN
    IF OLD.estadoCuenta <> NEW.estadoCuenta OR OLD.rol <> NEW.rol THEN
        INSERT INTO Auditoria (
            tablaAfectada, operacion, idRegistro, usuarioDB, datosAnteriores, datosNuevos
        ) VALUES (
            'UsuarioSistema',
            'UPDATE',
            CAST(NEW.idUsuario AS CHAR),
            CURRENT_USER(),
            JSON_OBJECT('estadoCuenta', OLD.estadoCuenta, 'rol', OLD.rol, 'intentosFallidos', OLD.intentosFallidos),
            JSON_OBJECT('estadoCuenta', NEW.estadoCuenta, 'rol', NEW.rol, 'intentosFallidos', NEW.intentosFallidos)
        );
    END IF;

    IF OLD.estadoCuenta <> 'BLOQUEADA' AND NEW.estadoCuenta = 'BLOQUEADA' THEN
        INSERT INTO AlertaSistema (tipoAlerta, prioridad, cedulaSocio, idReferencia, mensaje)
        VALUES (
            'ACCESO_DENEGADO',
            'ALTA',
            NEW.cedulaSocio,
            NEW.idUsuario,
            CONCAT('Cuenta "', NEW.nombreUsuario, '" bloqueada por múltiples intentos fallidos de inicio de sesión.')
        );
    END IF;
END //

DELIMITER ;

-- ============================================================================
-- 4. PROCEDIMIENTOS ALMACENADOS Y MANEJO DE CONCURRENCIA (ACID)
-- ============================================================================

DELIMITER //

-- 4.1 Registrar nuevo socio con su contacto de emergencia (Transacción atómica)
CREATE PROCEDURE sp_registrar_socio (
    IN p_cedulaSocio INT UNSIGNED,
    IN p_nombreSocio VARCHAR(50),
    IN p_apellidoSocio VARCHAR(50),
    IN p_telefonoSocio VARCHAR(12),
    IN p_correoSocio VARCHAR(100),
    IN p_fechaNacSocio DATE,
    IN p_genero ENUM('M', 'F', 'Otro'),
    IN p_direccion VARCHAR(150),
    IN p_nombreContacto VARCHAR(50),
    IN p_apellidoContacto VARCHAR(50),
    IN p_telefonoContacto VARCHAR(12),
    IN p_parentesco VARCHAR(30)
)
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
    START TRANSACTION;

    INSERT INTO Socio (
        cedulaSocio, nombreSocio, apellidoSocio, telefonoSocio,
        correoSocio, fechaNacSocio, genero, direccion
    ) VALUES (
        p_cedulaSocio, p_nombreSocio, p_apellidoSocio, p_telefonoSocio,
        p_correoSocio, p_fechaNacSocio, p_genero, p_direccion
    );

    INSERT INTO ContactoEmergencia (
        nombreContacto, apellidoContacto, telefonoContacto, parentesco, cedulaSocio
    ) VALUES (
        p_nombreContacto, p_apellidoContacto, p_telefonoContacto, p_parentesco, p_cedulaSocio
    );

    COMMIT;
END //

-- 4.2 Contratar o renovar suscripción + generar factura y pago (Concurrencia segura)
CREATE PROCEDURE sp_contratar_o_renovar_suscripcion (
    IN p_cedulaSocio INT UNSIGNED,
    IN p_idPlan INT,
    IN p_metodoPago ENUM('EFECTIVO', 'TARJETA_DEBITO', 'TARJETA_CREDITO', 'TRANSFERENCIA', 'PAGO_MOVIL'),
    IN p_referenciaPago VARCHAR(60),
    IN p_descuento DECIMAL(10,2),
    IN p_impuesto DECIMAL(10,2),
    IN p_renovacionAuto BOOLEAN,
    OUT p_idSuscripcion INT,
    OUT p_numeroFactura VARCHAR(30)
)
BEGIN
    DECLARE v_estadoSocio VARCHAR(15);
    DECLARE v_duracion INT;
    DECLARE v_precio DECIMAL(10,2);
    DECLARE v_estadoPlan VARCHAR(15);
    DECLARE v_idSuscAnterior INT DEFAULT NULL;
    DECLARE v_fechaFinAnterior DATE DEFAULT NULL;
    DECLARE v_fechaInicio DATE;
    DECLARE v_fechaFin DATE;
    DECLARE v_tipoPago ENUM('ALTA', 'RENOVACION') DEFAULT 'ALTA';

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    -- Bloqueo pesimista bajo SERIALIZABLE/REPEATABLE READ para evitar doble cobro o renovación simultánea
    SET TRANSACTION ISOLATION LEVEL REPEATABLE READ;
    START TRANSACTION;

    SELECT estadoSocio INTO v_estadoSocio
    FROM Socio
    WHERE cedulaSocio = p_cedulaSocio
    FOR UPDATE;

    IF v_estadoSocio IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El socio no existe.';
    ELSEIF v_estadoSocio <> 'ACTIVO' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El socio no está ACTIVO para contratar planes.';
    END IF;

    SELECT duracionDias, precio, estadoPlan
    INTO v_duracion, v_precio, v_estadoPlan
    FROM Planes
    WHERE idPlan = p_idPlan;

    IF v_duracion IS NULL OR v_estadoPlan <> 'ACTIVO' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El plan seleccionado no existe o está INACTIVO.';
    END IF;

    -- Verificar si existe una suscripción previa activa o más reciente (bloqueo de fila)
    SELECT idSuscripcion, fechaFin
    INTO v_idSuscAnterior, v_fechaFinAnterior
    FROM Suscripciones
    WHERE cedulaSocio = p_cedulaSocio
      AND estadoSuscripcion IN ('ACTIVA', 'VENCIDA')
    ORDER BY fechaFin DESC
    LIMIT 1
    FOR UPDATE;

    IF v_idSuscAnterior IS NOT NULL THEN
        SET v_tipoPago = 'RENOVACION';
        IF v_fechaFinAnterior >= CURRENT_DATE THEN
            -- Extiende desde el día siguiente al vencimiento actual sin interrumpir la vigencia en curso
            SET v_fechaInicio = DATE_ADD(v_fechaFinAnterior, INTERVAL 1 DAY);
        ELSE
            SET v_fechaInicio = CURRENT_DATE;
            UPDATE Suscripciones
            SET estadoSuscripcion = 'RENOVADA'
            WHERE idSuscripcion = v_idSuscAnterior;
        END IF;
    ELSE
        SET v_fechaInicio = CURRENT_DATE;
    END IF;

    SET v_fechaFin = DATE_ADD(v_fechaInicio, INTERVAL v_duracion DAY);

    INSERT INTO Suscripciones (
        cedulaSocio, idPlan, fechaInicio, fechaFin,
        estadoSuscripcion, renovacionAutomatica, idSuscripcionAnterior
    ) VALUES (
        p_cedulaSocio, p_idPlan, v_fechaInicio, v_fechaFin,
        'PENDIENTE', p_renovacionAuto, v_idSuscAnterior
    );

    SET p_idSuscripcion = LAST_INSERT_ID();
    SET p_numeroFactura = CONCAT('FAC-', DATE_FORMAT(CURRENT_TIMESTAMP, '%Y%m%d'), '-', LPAD(p_idSuscripcion, 6, '0'));

    -- Al insertar pago COMPLETADO, trg_pagos_after_insert activa automáticamente la suscripción
    INSERT INTO Pagos (
        numeroFactura, idSuscripcion, cedulaSocio, monto, descuento, impuesto,
        metodoPago, tipoPago, referenciaPago, estadoPago
    ) VALUES (
        p_numeroFactura, p_idSuscripcion, p_cedulaSocio, v_precio,
        IFNULL(p_descuento, 0.00), IFNULL(p_impuesto, 0.00),
        p_metodoPago, v_tipoPago, p_referenciaPago, 'COMPLETADO'
    );

    COMMIT;
END //

-- 4.2.1 Cambiar de inmediato el plan y aplicar crédito por días no usados
DROP PROCEDURE IF EXISTS sp_cambiar_plan_socio;
CREATE PROCEDURE sp_cambiar_plan_socio (
    IN p_cedulaSocio INT UNSIGNED,
    IN p_idPlan INT,
    IN p_metodoPago ENUM('EFECTIVO', 'TARJETA_DEBITO', 'TARJETA_CREDITO', 'TRANSFERENCIA', 'PAGO_MOVIL'),
    IN p_referenciaPago VARCHAR(60),
    IN p_descuento DECIMAL(10,2),
    IN p_impuesto DECIMAL(10,2),
    IN p_renovacionAuto BOOLEAN,
    OUT p_idSuscripcion INT,
    OUT p_numeroFactura VARCHAR(30),
    OUT p_creditoAplicado DECIMAL(10,2),
    OUT p_creditoDisponible DECIMAL(10,2)
)
BEGIN
    DECLARE v_estadoSocio VARCHAR(15);
    DECLARE v_duracion INT;
    DECLARE v_precio DECIMAL(10,2);
    DECLARE v_estadoPlan VARCHAR(15);
    DECLARE v_idSuscAnterior INT DEFAULT NULL;
    DECLARE v_suscripcionesVigentes INT DEFAULT 0;
    DECLARE v_creditoDisponible DECIMAL(10,2) DEFAULT 0.00;
    DECLARE v_descuentoTotal DECIMAL(10,2) DEFAULT 0.00;
    DECLARE v_fechaFin DATE;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    SET TRANSACTION ISOLATION LEVEL REPEATABLE READ;
    START TRANSACTION;

    SELECT estadoSocio INTO v_estadoSocio
    FROM Socio
    WHERE cedulaSocio = p_cedulaSocio
    FOR UPDATE;

    IF v_estadoSocio IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El socio no existe.';
    ELSEIF v_estadoSocio <> 'ACTIVO' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El socio no está ACTIVO para cambiar de plan.';
    END IF;

    SELECT duracionDias, precio, estadoPlan
    INTO v_duracion, v_precio, v_estadoPlan
    FROM Planes
    WHERE idPlan = p_idPlan
    FOR UPDATE;

    IF v_duracion IS NULL OR v_estadoPlan <> 'ACTIVO' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El plan seleccionado no existe o está INACTIVO.';
    END IF;

    IF IFNULL(p_descuento, 0.00) >= v_precio + IFNULL(p_impuesto, 0.00) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El total de la factura debe ser mayor que cero.';
    END IF;

    SELECT COUNT(*) INTO v_suscripcionesVigentes
    FROM Suscripciones
    WHERE cedulaSocio = p_cedulaSocio
      AND estadoSuscripcion = 'ACTIVA'
      AND fechaFin >= CURRENT_DATE;

    IF v_suscripcionesVigentes = 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El socio no tiene una suscripción activa o programada para cambiar.';
    END IF;

    SELECT idSuscripcion INTO v_idSuscAnterior
    FROM Suscripciones
    WHERE cedulaSocio = p_cedulaSocio
      AND estadoSuscripcion = 'ACTIVA'
      AND fechaFin >= CURRENT_DATE
    ORDER BY
        CASE WHEN fechaInicio <= CURRENT_DATE THEN 0 ELSE 1 END,
        fechaInicio ASC,
        idSuscripcion DESC
    LIMIT 1
    FOR UPDATE;

    SELECT COALESCE(SUM(
        ROUND(
            pagos.montoPagado
            * GREATEST(DATEDIFF(s.fechaFin, GREATEST(s.fechaInicio, CURRENT_DATE)), 0)
            / NULLIF(DATEDIFF(s.fechaFin, s.fechaInicio), 0),
            2
        )
    ), 0.00)
    INTO v_creditoDisponible
    FROM Suscripciones s
    INNER JOIN (
        SELECT idSuscripcion, SUM(montoTotal) AS montoPagado
        FROM Pagos
        WHERE estadoPago = 'COMPLETADO'
        GROUP BY idSuscripcion
    ) pagos ON pagos.idSuscripcion = s.idSuscripcion
    WHERE s.cedulaSocio = p_cedulaSocio
      AND s.estadoSuscripcion = 'ACTIVA'
      AND s.fechaFin >= CURRENT_DATE;

    SET p_creditoDisponible = ROUND(v_creditoDisponible, 2);
    SET p_creditoAplicado = LEAST(
        v_creditoDisponible,
        GREATEST(
            0.00,
            v_precio + IFNULL(p_impuesto, 0.00) - IFNULL(p_descuento, 0.00) - 0.01
        )
    );
    SET p_creditoAplicado = ROUND(p_creditoAplicado, 2);
    SET v_descuentoTotal = IFNULL(p_descuento, 0.00) + p_creditoAplicado;

    UPDATE Suscripciones
    SET estadoSuscripcion = 'CANCELADA'
    WHERE cedulaSocio = p_cedulaSocio
      AND estadoSuscripcion = 'ACTIVA';

    SET v_fechaFin = DATE_ADD(CURRENT_DATE, INTERVAL v_duracion DAY);

    INSERT INTO Suscripciones (
        cedulaSocio, idPlan, fechaInicio, fechaFin,
        estadoSuscripcion, renovacionAutomatica, idSuscripcionAnterior
    ) VALUES (
        p_cedulaSocio, p_idPlan, CURRENT_DATE, v_fechaFin,
        'PENDIENTE', p_renovacionAuto, v_idSuscAnterior
    );

    SET p_idSuscripcion = LAST_INSERT_ID();
    SET p_numeroFactura = CONCAT(
        'FAC-', DATE_FORMAT(CURRENT_TIMESTAMP, '%Y%m%d'), '-',
        LPAD(p_idSuscripcion, 6, '0')
    );

    INSERT INTO Pagos (
        numeroFactura, idSuscripcion, cedulaSocio, monto, descuento, impuesto,
        metodoPago, tipoPago, referenciaPago, estadoPago
    ) VALUES (
        p_numeroFactura, p_idSuscripcion, p_cedulaSocio, v_precio,
        v_descuentoTotal, IFNULL(p_impuesto, 0.00),
        p_metodoPago, 'RENOVACION', p_referenciaPago, 'COMPLETADO'
    );

    COMMIT;
END //

-- 4.3 Registrar entrada diaria validando membresía activa y límite de visitas
CREATE PROCEDURE sp_registrar_entrada (
    IN p_cedulaSocio INT UNSIGNED,
    IN p_metodoAcceso ENUM('CARNET', 'HUELLA', 'QR', 'CEDULA'),
    OUT p_idAsistencia BIGINT,
    OUT p_permitido BOOLEAN,
    OUT p_mensaje VARCHAR(200)
)
BEGIN
    DECLARE v_estadoSocio VARCHAR(15);
    DECLARE v_idSuscripcion INT;
    DECLARE v_maxVisitas TINYINT UNSIGNED;
    DECLARE v_visitasHoy INT DEFAULT 0;
    DECLARE v_visitaAbierta INT DEFAULT 0;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    SET p_idAsistencia = NULL;
    SET p_permitido = FALSE;

    -- READ COMMITTED para minimizar bloqueos en horas pico de acceso
    SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
    START TRANSACTION;

    SELECT estadoSocio INTO v_estadoSocio
    FROM Socio
    WHERE cedulaSocio = p_cedulaSocio;

    IF v_estadoSocio IS NULL THEN
        SET p_mensaje = 'Socio no registrado en el sistema.';
        COMMIT;
    ELSEIF v_estadoSocio <> 'ACTIVO' THEN
        INSERT INTO AlertaSistema (tipoAlerta, prioridad, cedulaSocio, mensaje)
        VALUES ('ACCESO_DENEGADO', 'ALTA', p_cedulaSocio,
                CONCAT('Intento de acceso de socio en estado ', v_estadoSocio, '.'));
        SET p_mensaje = CONCAT('Acceso denegado: socio en estado ', v_estadoSocio, '.');
        COMMIT;
    ELSE
        -- Buscar suscripción activa vigente para hoy
        SELECT s.idSuscripcion, p.maxVisitasDiarias
        INTO v_idSuscripcion, v_maxVisitas
        FROM Suscripciones s
        INNER JOIN Planes p ON s.idPlan = p.idPlan
        WHERE s.cedulaSocio = p_cedulaSocio
          AND s.estadoSuscripcion = 'ACTIVA'
          AND CURRENT_DATE BETWEEN s.fechaInicio AND s.fechaFin
        ORDER BY s.fechaFin DESC
        LIMIT 1
        FOR UPDATE;

        IF v_idSuscripcion IS NULL THEN
            INSERT INTO AlertaSistema (tipoAlerta, prioridad, cedulaSocio, mensaje)
            VALUES ('ACCESO_DENEGADO', 'MEDIA', p_cedulaSocio,
                    'Intento de acceso sin suscripción activa o con plan vencido.');
            SET p_mensaje = 'Acceso denegado: no posee una suscripción activa vigente.';
            COMMIT;
        ELSE
            SELECT COUNT(*) INTO v_visitaAbierta
            FROM Asistencia
            WHERE cedulaSocio = p_cedulaSocio
              AND fechaHoraEntrada >= TIMESTAMP(CURRENT_DATE, '00:00:00')
              AND fechaHoraEntrada < TIMESTAMP(DATE_ADD(CURRENT_DATE, INTERVAL 1 DAY), '00:00:00')
              AND fechaHoraSalida IS NULL;

            SELECT COUNT(*) INTO v_visitasHoy
            FROM Asistencia
            WHERE cedulaSocio = p_cedulaSocio
              AND fechaHoraEntrada >= TIMESTAMP(CURRENT_DATE, '00:00:00')
              AND fechaHoraEntrada < TIMESTAMP(DATE_ADD(CURRENT_DATE, INTERVAL 1 DAY), '00:00:00');

            IF v_visitaAbierta > 0 THEN
                SET p_mensaje = 'El socio ya tiene una entrada activa sin salida registrada hoy.';
                COMMIT;
            ELSEIF v_visitasHoy >= v_maxVisitas THEN
                INSERT INTO AlertaSistema (tipoAlerta, prioridad, cedulaSocio, idReferencia, mensaje)
                VALUES ('ACCESO_DENEGADO', 'BAJA', p_cedulaSocio, v_idSuscripcion,
                        'Límite máximo de visitas diarias alcanzado para su plan.');
                SET p_mensaje = 'Acceso denegado: límite de visitas diarias alcanzado.';
                COMMIT;
            ELSE
                INSERT INTO Asistencia (cedulaSocio, idSuscripcion, metodoAcceso)
                VALUES (p_cedulaSocio, v_idSuscripcion, p_metodoAcceso);

                SET p_idAsistencia = LAST_INSERT_ID();
                SET p_permitido = TRUE;
                SET p_mensaje = 'Acceso permitido. ¡Bienvenido al gimnasio!';
                COMMIT;
            END IF;
        END IF;
    END IF;
END //

-- 4.4 Registrar salida diaria
CREATE PROCEDURE sp_registrar_salida (
    IN p_cedulaSocio INT UNSIGNED,
    OUT p_mensaje VARCHAR(200)
)
BEGIN
    DECLARE v_idAsistencia BIGINT;
    DECLARE v_fechaEntrada DATETIME;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
    START TRANSACTION;

    SELECT idAsistencia, fechaHoraEntrada
    INTO v_idAsistencia, v_fechaEntrada
    FROM Asistencia
    WHERE cedulaSocio = p_cedulaSocio
      AND fechaHoraSalida IS NULL
    ORDER BY fechaHoraEntrada DESC
    LIMIT 1
    FOR UPDATE;

    IF v_idAsistencia IS NULL THEN
        SET p_mensaje = 'No se encontró una entrada abierta para este socio.';
    ELSE
        UPDATE Asistencia
        SET fechaHoraSalida = CURRENT_TIMESTAMP
        WHERE idAsistencia = v_idAsistencia
          AND fechaHoraEntrada = v_fechaEntrada;

        SET p_mensaje = 'Salida registrada correctamente.';
    END IF;

    COMMIT;
END //

-- 4.5 Asignar plaza de entrenador con bloqueo pesimista contra overbooking
CREATE PROCEDURE sp_asignar_entrenador (
    IN p_cedulaSocio INT UNSIGNED,
    IN p_idHorario INT,
    IN p_observaciones VARCHAR(200),
    OUT p_idAsignacion INT
)
BEGIN
    DECLARE v_idSuscripcion INT;
    DECLARE v_incluyeEntrenador BOOLEAN;
    DECLARE v_cuposOcupados TINYINT UNSIGNED;
    DECLARE v_cupoMaximo TINYINT UNSIGNED;
    DECLARE v_estadoHorario VARCHAR(15);
    DECLARE v_asignacionActiva INT DEFAULT 0;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    SET TRANSACTION ISOLATION LEVEL REPEATABLE READ;
    START TRANSACTION;

    -- Verificar suscripción activa del socio
    SELECT s.idSuscripcion, p.incluyeEntrenador
    INTO v_idSuscripcion, v_incluyeEntrenador
    FROM Suscripciones s
    INNER JOIN Planes p ON s.idPlan = p.idPlan
    WHERE s.cedulaSocio = p_cedulaSocio
      AND s.estadoSuscripcion = 'ACTIVA'
      AND CURRENT_DATE BETWEEN s.fechaInicio AND s.fechaFin
    ORDER BY s.fechaFin DESC
    LIMIT 1;

    IF v_idSuscripcion IS NULL THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'El socio no tiene una suscripción activa vigente.';
    END IF;

    IF v_incluyeEntrenador = FALSE THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'El plan actual del socio no incluye asesoría de entrenador.';
    END IF;

    -- Bloqueo FOR UPDATE sobre la fila del horario para evitar sobreventa de cupos
    SELECT cuposOcupados, cupoMaximo, estadoHorario
    INTO v_cuposOcupados, v_cupoMaximo, v_estadoHorario
    FROM HorarioEntrenador
    WHERE idHorario = p_idHorario
    FOR UPDATE;

    IF v_estadoHorario IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El horario seleccionado no existe.';
    ELSEIF v_estadoHorario <> 'DISPONIBLE' OR v_cuposOcupados >= v_cupoMaximo THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'No hay cupos disponibles en este horario.';
    END IF;

    SELECT COUNT(*) INTO v_asignacionActiva
    FROM AsignacionEntrenador
    WHERE cedulaSocio = p_cedulaSocio
      AND idHorario = p_idHorario
      AND fechaAsignacion = CURRENT_DATE
      AND estadoAsignacion = 'ACTIVA';

    IF v_asignacionActiva > 0 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'El socio ya tiene una asignación activa en este horario para hoy.';
    END IF;

    INSERT INTO AsignacionEntrenador (
        cedulaSocio, idHorario, idSuscripcion, fechaAsignacion, observaciones
    ) VALUES (
        p_cedulaSocio, p_idHorario, v_idSuscripcion, CURRENT_DATE, p_observaciones
    );

    SET p_idAsignacion = LAST_INSERT_ID();
    COMMIT;
END //

-- 4.6 Proceso de mantenimiento: expiración de suscripciones y alertas de vencimiento
CREATE PROCEDURE sp_actualizar_suscripciones_vencidas ()
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

    -- Marcar como vencidas las suscripciones activas cuya fechaFin ya pasó
    UPDATE Suscripciones
    SET estadoSuscripcion = 'VENCIDA'
    WHERE estadoSuscripcion = 'ACTIVA'
      AND fechaFin < CURRENT_DATE;

    -- Generar alerta preventiva para suscripciones que vencen en los próximos 5 días
    -- (evitando duplicar alertas pendientes para la misma suscripción)
    INSERT INTO AlertaSistema (tipoAlerta, prioridad, cedulaSocio, idReferencia, mensaje)
    SELECT
        'SUSCRIPCION_POR_VENCER',
        'MEDIA',
        s.cedulaSocio,
        s.idSuscripcion,
        CONCAT('Suscripción #', s.idSuscripcion, ' vence el ', DATE_FORMAT(s.fechaFin, '%Y-%m-%d'), '.')
    FROM Suscripciones s
    WHERE s.estadoSuscripcion = 'ACTIVA'
      AND s.fechaFin BETWEEN CURRENT_DATE AND DATE_ADD(CURRENT_DATE, INTERVAL 5 DAY)
      AND NOT EXISTS (
          SELECT 1
          FROM AlertaSistema a
          WHERE a.tipoAlerta = 'SUSCRIPCION_POR_VENCER'
            AND a.idReferencia = s.idSuscripcion
            AND a.estadoAlerta = 'PENDIENTE'
      );

    COMMIT;
END //

-- 4.7 Verificar si una cédula está asociada y activa en el gimnasio antes del registro
CREATE PROCEDURE sp_verificar_cedula_asociada (
    IN p_cedula INT UNSIGNED,
    OUT p_asociado BOOLEAN,
    OUT p_rolDetectado VARCHAR(20),
    OUT p_nombreCompleto VARCHAR(110),
    OUT p_correoSugerido VARCHAR(100),
    OUT p_yaRegistrado BOOLEAN,
    OUT p_mensaje VARCHAR(200)
)
BEGIN
    DECLARE v_estado VARCHAR(20);
    DECLARE v_cuentaId INT DEFAULT NULL;

    SET p_asociado = FALSE;
    SET p_rolDetectado = NULL;
    SET p_nombreCompleto = NULL;
    SET p_correoSugerido = NULL;
    SET p_yaRegistrado = FALSE;

    -- 1) Buscar en Administrador
    SELECT CONCAT(nombreAdmin, ' ', apellidoAdmin), correoAdmin, estadoAdmin
    INTO p_nombreCompleto, p_correoSugerido, v_estado
    FROM Administrador
    WHERE cedulaAdmin = p_cedula;

    IF v_estado IS NOT NULL THEN
        IF v_estado <> 'ACTIVO' THEN
            SET p_mensaje = CONCAT('El administrador con esta cédula se encuentra ', v_estado, '.');
        ELSE
            SET p_asociado = TRUE;
            SET p_rolDetectado = 'ADMINISTRADOR';
            SELECT idUsuario INTO v_cuentaId FROM UsuarioSistema WHERE cedulaAdmin = p_cedula LIMIT 1;
        END IF;
    ELSE
        -- 2) Buscar en Entrenador
        SELECT CONCAT(nombreEntrenador, ' ', apellidoEntrenador), correoEntrenador, estadoEntrenador
        INTO p_nombreCompleto, p_correoSugerido, v_estado
        FROM Entrenador
        WHERE cedulaEntrenador = p_cedula;

        IF v_estado IS NOT NULL THEN
            IF v_estado <> 'ACTIVO' THEN
                SET p_mensaje = CONCAT('El entrenador con esta cédula se encuentra en estado ', v_estado, '.');
            ELSE
                SET p_asociado = TRUE;
                SET p_rolDetectado = 'ENTRENADOR';
                SELECT idUsuario INTO v_cuentaId FROM UsuarioSistema WHERE cedulaEntrenador = p_cedula LIMIT 1;
            END IF;
        ELSE
            -- 3) Buscar en Socio
            SELECT CONCAT(nombreSocio, ' ', apellidoSocio), correoSocio, estadoSocio
            INTO p_nombreCompleto, p_correoSugerido, v_estado
            FROM Socio
            WHERE cedulaSocio = p_cedula;

            IF v_estado IS NOT NULL THEN
                IF v_estado <> 'ACTIVO' THEN
                    SET p_mensaje = CONCAT('El socio con esta cédula se encuentra en estado ', v_estado, '.');
                ELSE
                    SET p_asociado = TRUE;
                    SET p_rolDetectado = 'SOCIO';
                    SELECT idUsuario INTO v_cuentaId FROM UsuarioSistema WHERE cedulaSocio = p_cedula LIMIT 1;
                END IF;
            ELSE
                SET p_mensaje = 'La cédula ingresada no está asociada al gimnasio. Contacta a recepción.';
            END IF;
        END IF;
    END IF;

    IF p_asociado = TRUE THEN
        IF v_cuentaId IS NOT NULL THEN
            SET p_yaRegistrado = TRUE;
            SET p_mensaje = 'Esta cédula ya posee credenciales registradas en el sistema.';
        ELSE
            SET p_mensaje = CONCAT('Cédula verificada como ', p_rolDetectado, '. Puedes establecer tus credenciales.');
        END IF;
    END IF;
END //

-- 4.8 Registrar credenciales de usuario verificando asociación por cédula (ACID)
CREATE PROCEDURE sp_registrar_credenciales_usuario (
    IN p_cedula INT UNSIGNED,
    IN p_nombreUsuario VARCHAR(40),
    IN p_correoLogin VARCHAR(100),
    IN p_passwordHash VARCHAR(255),
    OUT p_idUsuario INT,
    OUT p_rol VARCHAR(20),
    OUT p_mensaje VARCHAR(200)
)
BEGIN
    DECLARE v_asociado BOOLEAN DEFAULT FALSE;
    DECLARE v_nombreCompleto VARCHAR(110);
    DECLARE v_correoSugerido VARCHAR(100);
    DECLARE v_yaRegistrado BOOLEAN DEFAULT FALSE;
    DECLARE v_existeUsuario INT DEFAULT 0;
    DECLARE v_errMsg VARCHAR(128);

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    SET p_idUsuario = NULL;
    SET p_rol = NULL;

    SET TRANSACTION ISOLATION LEVEL REPEATABLE READ;
    START TRANSACTION;

    CALL sp_verificar_cedula_asociada(
        p_cedula, v_asociado, p_rol, v_nombreCompleto, v_correoSugerido, v_yaRegistrado, p_mensaje
    );

    IF v_asociado = FALSE OR v_yaRegistrado = TRUE THEN
        SET v_errMsg = LEFT(p_mensaje, 128);
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_errMsg;
    END IF;

    SELECT COUNT(*) INTO v_existeUsuario
    FROM UsuarioSistema
    WHERE nombreUsuario = p_nombreUsuario OR correoLogin = p_correoLogin
    FOR UPDATE;

    IF v_existeUsuario > 0 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'El nombre de usuario o correo electrónico ya está en uso.';
    END IF;

    INSERT INTO UsuarioSistema (
        nombreUsuario, correoLogin, passwordHash, rol,
        cedulaAdmin, cedulaEntrenador, cedulaSocio
    ) VALUES (
        p_nombreUsuario,
        p_correoLogin,
        p_passwordHash,
        p_rol,
        IF(p_rol = 'ADMINISTRADOR', p_cedula, NULL),
        IF(p_rol = 'ENTRENADOR', p_cedula, NULL),
        IF(p_rol = 'SOCIO', p_cedula, NULL)
    );

    SET p_idUsuario = LAST_INSERT_ID();
    SET p_mensaje = CONCAT('Credenciales creadas exitosamente para ', v_nombreCompleto, ' (', p_rol, ').');
    COMMIT;
END //

-- 4.9 Consultar cuenta para autenticación (por usuario, correo o cédula)
CREATE PROCEDURE sp_obtener_usuario_login (
    IN p_identificador VARCHAR(100)
)
BEGIN
    SELECT
        u.idUsuario,
        u.nombreUsuario,
        u.correoLogin,
        u.passwordHash,
        u.rol,
        COALESCE(u.cedulaAdmin, u.cedulaEntrenador, u.cedulaSocio) AS cedulaAsociada,
        COALESCE(
            CONCAT(a.nombreAdmin, ' ', a.apellidoAdmin),
            CONCAT(e.nombreEntrenador, ' ', e.apellidoEntrenador),
            CONCAT(s.nombreSocio, ' ', s.apellidoSocio)
        ) AS nombreCompleto,
        COALESCE(a.estadoAdmin, e.estadoEntrenador, s.estadoSocio) AS estadoPersona,
        u.estadoCuenta,
        u.intentosFallidos,
        u.bloqueadoHasta,
        u.ultimoAcceso
    FROM UsuarioSistema u
    LEFT JOIN Administrador a ON u.cedulaAdmin = a.cedulaAdmin
    LEFT JOIN Entrenador e ON u.cedulaEntrenador = e.cedulaEntrenador
    LEFT JOIN Socio s ON u.cedulaSocio = s.cedulaSocio
    WHERE u.nombreUsuario = p_identificador
       OR u.correoLogin = p_identificador
       OR CAST(COALESCE(u.cedulaAdmin, u.cedulaEntrenador, u.cedulaSocio) AS CHAR) = p_identificador
    LIMIT 1;
END //

-- 4.10 Actualizar estado tras intento de inicio de sesión (bloqueo automático tras 5 fallos)
CREATE PROCEDURE sp_registrar_resultado_login (
    IN p_idUsuario INT,
    IN p_exito BOOLEAN,
    OUT p_estadoCuenta VARCHAR(20),
    OUT p_intentosFallidos TINYINT UNSIGNED,
    OUT p_bloqueadoHasta DATETIME
)
BEGIN
    DECLARE v_intentosActual TINYINT UNSIGNED DEFAULT 0;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
    START TRANSACTION;

    SELECT intentosFallidos, estadoCuenta, bloqueadoHasta
    INTO v_intentosActual, p_estadoCuenta, p_bloqueadoHasta
    FROM UsuarioSistema
    WHERE idUsuario = p_idUsuario
    FOR UPDATE;

    IF p_exito = TRUE THEN
        UPDATE UsuarioSistema
        SET intentosFallidos = 0,
            estadoCuenta = IF(estadoCuenta = 'BLOQUEADA', 'ACTIVA', estadoCuenta),
            bloqueadoHasta = NULL,
            ultimoAcceso = CURRENT_TIMESTAMP
        WHERE idUsuario = p_idUsuario;

        SET p_estadoCuenta = 'ACTIVA';
        SET p_intentosFallidos = 0;
        SET p_bloqueadoHasta = NULL;
    ELSE
        SET p_intentosFallidos = v_intentosActual + 1;

        IF p_intentosFallidos >= 5 THEN
            SET p_estadoCuenta = 'BLOQUEADA';
            SET p_bloqueadoHasta = DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 15 MINUTE);
        ELSE
            SET p_bloqueadoHasta = NULL;
        END IF;

        UPDATE UsuarioSistema
        SET intentosFallidos = p_intentosFallidos,
            estadoCuenta = p_estadoCuenta,
            bloqueadoHasta = p_bloqueadoHasta
        WHERE idUsuario = p_idUsuario;
    END IF;

    COMMIT;
END //

DELIMITER ;

-- ============================================================================
-- 5. VISTAS ANALÍTICAS, PANELES DE CONTROL Y ACCESO BASADO EN ROLES (MASKING)
-- ============================================================================

-- 5.1 Panel de control: planes activos, por vencer y caducados
CREATE OR REPLACE VIEW vw_estado_suscripciones AS
SELECT
    s.idSuscripcion,
    so.cedulaSocio,
    CONCAT(so.nombreSocio, ' ', so.apellidoSocio) AS nombreCompleto,
    p.nombrePlan,
    p.tipoPlan,
    s.fechaInicio,
    s.fechaFin,
    DATEDIFF(s.fechaFin, CURRENT_DATE) AS diasRestantes,
    CASE
        WHEN s.estadoSuscripcion = 'ACTIVA' AND s.fechaFin < CURRENT_DATE THEN 'CADUCADA_PENDIENTE_CIERRE'
        WHEN s.estadoSuscripcion = 'ACTIVA' AND DATEDIFF(s.fechaFin, CURRENT_DATE) <= 5 THEN 'POR_VENCER'
        ELSE s.estadoSuscripcion
    END AS estadoOperativo
FROM Suscripciones s
INNER JOIN Socio so ON s.cedulaSocio = so.cedulaSocio
INNER JOIN Planes p ON s.idPlan = p.idPlan;

-- 5.2 Miembros activos con su plan vigente y visitas del mes actual
CREATE OR REPLACE VIEW vw_socios_activos AS
SELECT
    so.cedulaSocio,
    CONCAT(so.nombreSocio, ' ', so.apellidoSocio) AS nombreCompleto,
    p.nombrePlan,
    s.fechaInicio,
    s.fechaFin,
    COUNT(a.idAsistencia) AS visitasMesActual
FROM Socio so
INNER JOIN Suscripciones s
    ON so.cedulaSocio = s.cedulaSocio
   AND s.estadoSuscripcion = 'ACTIVA'
   AND CURRENT_DATE BETWEEN s.fechaInicio AND s.fechaFin
INNER JOIN Planes p ON s.idPlan = p.idPlan
LEFT JOIN Asistencia a
    ON so.cedulaSocio = a.cedulaSocio
   AND a.fechaHoraEntrada >= DATE_FORMAT(CURRENT_DATE, '%Y-%m-01')
   AND a.fechaHoraEntrada < DATE_ADD(DATE_FORMAT(CURRENT_DATE, '%Y-%m-01'), INTERVAL 1 MONTH)
WHERE so.estadoSocio = 'ACTIVO'
GROUP BY so.cedulaSocio, so.nombreSocio, so.apellidoSocio, p.nombrePlan, s.fechaInicio, s.fechaFin;

-- 5.3 Análisis de horas pico (hora punta) y duración promedio de visitas
CREATE OR REPLACE VIEW vw_horas_pico_asistencia AS
SELECT
    DAYNAME(fechaHoraEntrada) AS diaSemana,
    HOUR(fechaHoraEntrada) AS horaDelDia,
    COUNT(*) AS totalEntradas,
    ROUND(AVG(TIMESTAMPDIFF(MINUTE, fechaHoraEntrada, fechaHoraSalida)), 1) AS promedioMinutosEstancia
FROM Asistencia
GROUP BY DAYNAME(fechaHoraEntrada), HOUR(fechaHoraEntrada)
ORDER BY totalEntradas DESC, horaDelDia ASC;

-- 5.4 Rendimiento comercial por plan
CREATE OR REPLACE VIEW vw_rendimiento_planes AS
SELECT
    p.idPlan,
    p.nombrePlan,
    p.tipoPlan,
    p.precio AS precioLista,
    COUNT(DISTINCT s.idSuscripcion) AS totalSuscripciones,
    COUNT(DISTINCT CASE WHEN s.estadoSuscripcion = 'ACTIVA' THEN s.idSuscripcion END) AS suscripcionesActivas,
    COUNT(DISTINCT CASE WHEN s.estadoSuscripcion = 'VENCIDA' THEN s.idSuscripcion END) AS suscripcionesVencidas,
    COALESCE(SUM(CASE WHEN pg.estadoPago = 'COMPLETADO' THEN pg.montoTotal ELSE 0 END), 0.00) AS ingresosTotales
FROM Planes p
LEFT JOIN Suscripciones s ON p.idPlan = s.idPlan
LEFT JOIN Pagos pg ON s.idSuscripcion = pg.idSuscripcion
GROUP BY p.idPlan, p.nombrePlan, p.tipoPlan, p.precio;

-- 5.5 Resumen financiero mensual de ingresos y renovaciones
CREATE OR REPLACE VIEW vw_ingresos_mensuales AS
SELECT
    DATE_FORMAT(fechaPago, '%Y-%m') AS periodo,
    tipoPago,
    metodoPago,
    COUNT(*) AS cantidadPagos,
    SUM(montoTotal) AS totalRecaudado
FROM Pagos
WHERE estadoPago = 'COMPLETADO'
GROUP BY DATE_FORMAT(fechaPago, '%Y-%m'), tipoPago, metodoPago
ORDER BY periodo DESC, totalRecaudado DESC;

-- 5.6 Disponibilidad y carga de horarios de entrenadores
CREATE OR REPLACE VIEW vw_horarios_entrenadores AS
SELECT
    h.idHorario,
    CONCAT(e.nombreEntrenador, ' ', e.apellidoEntrenador) AS entrenador,
    es.nombreEspecialidad AS especialidad,
    h.diaSemana,
    h.horaInicio,
    h.horaFin,
    h.zonaGimnasio,
    h.cuposOcupados,
    h.cupoMaximo,
    (h.cupoMaximo - h.cuposOcupados) AS cuposDisponibles,
    h.estadoHorario
FROM HorarioEntrenador h
INNER JOIN Entrenador e ON h.cedulaEntrenador = e.cedulaEntrenador
INNER JOIN Especialidad es ON h.idEspecialidad = es.idEspecialidad;

-- 5.7 Vistas basadas en Roles con Enmascaramiento de Datos (Data Masking)

-- Vista para Recepción: teléfono parcialmente enmascarado y estado de membresía sin detalles financieros
CREATE OR REPLACE VIEW vw_recepcion_socios AS
SELECT
    so.cedulaSocio,
    CONCAT(so.nombreSocio, ' ', so.apellidoSocio) AS nombreCompleto,
    CONCAT('****-', RIGHT(so.telefonoSocio, 4)) AS telefonoEnmascarado,
    so.estadoSocio,
    COALESCE(
        (SELECT s.estadoSuscripcion
         FROM Suscripciones s
         WHERE s.cedulaSocio = so.cedulaSocio
         ORDER BY s.fechaFin DESC
         LIMIT 1),
        'SIN_SUSCRIPCION'
    ) AS ultimoEstadoPlan,
    (SELECT s.fechaFin
     FROM Suscripciones s
     WHERE s.cedulaSocio = so.cedulaSocio
     ORDER BY s.fechaFin DESC
     LIMIT 1) AS fechaVencimientoPlan
FROM Socio so;

-- Vista para Entrenadores: solo socios asignados, sin cédula completa ni pagos
CREATE OR REPLACE VIEW vw_entrenador_mis_socios AS
SELECT
    a.idAsignacion,
    h.cedulaEntrenador,
    CONCAT('***', RIGHT(CAST(so.cedulaSocio AS CHAR), 4)) AS cedulaEnmascarada,
    CONCAT(so.nombreSocio, ' ', so.apellidoSocio) AS nombreSocio,
    es.nombreEspecialidad,
    h.diaSemana,
    h.horaInicio,
    h.horaFin,
    a.estadoAsignacion,
    a.observaciones
FROM AsignacionEntrenador a
INNER JOIN Socio so ON a.cedulaSocio = so.cedulaSocio
INNER JOIN HorarioEntrenador h ON a.idHorario = h.idHorario
INNER JOIN Especialidad es ON h.idEspecialidad = es.idEspecialidad;

-- Vista para Entrenadores: solo sus horarios asignados y cupos
CREATE OR REPLACE VIEW vw_entrenador_mis_horarios AS
SELECT
    h.idHorario,
    h.cedulaEntrenador,
    es.nombreEspecialidad,
    h.diaSemana,
    h.horaInicio,
    h.horaFin,
    h.zonaGimnasio,
    h.cuposOcupados,
    h.cupoMaximo,
    (h.cupoMaximo - h.cuposOcupados) AS cuposDisponibles,
    h.estadoHorario
FROM HorarioEntrenador h
INNER JOIN Especialidad es ON h.idEspecialidad = es.idEspecialidad;

-- Vistas Externas ANSI-SPARC para el Socio (suscripción, entrenador, pagos y asistencia)
CREATE OR REPLACE VIEW vw_socio_mi_suscripcion AS
SELECT
    so.cedulaSocio,
    CONCAT(so.nombreSocio, ' ', so.apellidoSocio) AS nombreCompleto,
    so.estadoSocio,
    s.idSuscripcion,
    p.nombrePlan,
    p.tipoPlan,
    p.descripcion AS descripcionPlan,
    p.incluyeEntrenador,
    p.maxVisitasDiarias,
    s.fechaInicio,
    s.fechaFin,
    DATEDIFF(s.fechaFin, CURRENT_DATE) AS diasRestantes,
    s.estadoSuscripcion,
    s.renovacionAutomatica
FROM Socio so
LEFT JOIN Suscripciones s ON so.cedulaSocio = s.cedulaSocio
LEFT JOIN Planes p ON s.idPlan = p.idPlan;

CREATE OR REPLACE VIEW vw_socio_mi_entrenador AS
SELECT
    a.idAsignacion,
    a.cedulaSocio,
    CONCAT(e.nombreEntrenador, ' ', e.apellidoEntrenador) AS nombreEntrenador,
    es.nombreEspecialidad,
    h.diaSemana,
    h.horaInicio,
    h.horaFin,
    h.zonaGimnasio,
    a.fechaAsignacion,
    a.estadoAsignacion,
    a.observaciones
FROM AsignacionEntrenador a
INNER JOIN HorarioEntrenador h ON a.idHorario = h.idHorario
INNER JOIN Entrenador e ON h.cedulaEntrenador = e.cedulaEntrenador
INNER JOIN Especialidad es ON h.idEspecialidad = es.idEspecialidad;

CREATE OR REPLACE VIEW vw_socio_mis_pagos AS
SELECT
    pg.idPago,
    pg.cedulaSocio,
    pg.numeroFactura,
    pl.nombrePlan,
    pg.monto,
    pg.descuento,
    pg.impuesto,
    pg.montoTotal,
    pg.metodoPago,
    pg.tipoPago,
    pg.estadoPago,
    pg.fechaPago
FROM Pagos pg
INNER JOIN Suscripciones s ON pg.idSuscripcion = s.idSuscripcion
INNER JOIN Planes pl ON s.idPlan = pl.idPlan;

CREATE OR REPLACE VIEW vw_socio_mi_asistencia AS
SELECT
    a.idAsistencia,
    a.cedulaSocio,
    a.fechaHoraEntrada,
    a.fechaHoraSalida,
    TIMESTAMPDIFF(MINUTE, a.fechaHoraEntrada, a.fechaHoraSalida) AS minutosEstancia,
    a.metodoAcceso
FROM Asistencia a;

-- Vista para Administración / Auditoría
CREATE OR REPLACE VIEW vw_admin_alertas_pendientes AS
SELECT
    al.idAlerta,
    al.tipoAlerta,
    al.prioridad,
    al.cedulaSocio,
    CONCAT(so.nombreSocio, ' ', so.apellidoSocio) AS nombreSocio,
    al.mensaje,
    al.fechaAlerta
FROM AlertaSistema al
LEFT JOIN Socio so ON al.cedulaSocio = so.cedulaSocio
WHERE al.estadoAlerta = 'PENDIENTE'
ORDER BY FIELD(al.prioridad, 'CRITICA', 'ALTA', 'MEDIA', 'BAJA'), al.fechaAlerta DESC;

-- ============================================================================
-- 6. SEGURIDAD Y CONTROL DE ACCESO BASADO EN ROLES (RBAC)
-- ============================================================================

CREATE ROLE IF NOT EXISTS 'rol_administrador', 'rol_entrenador', 'rol_socio', 'rol_recepcionista';

-- Permisos para Administrador (gestión total del esquema)
GRANT ALL PRIVILEGES ON Gimnasio.* TO 'rol_administrador';

-- Permisos para Recepción (operación diaria sin borrado ni acceso a auditoría)
GRANT SELECT ON Gimnasio.vw_recepcion_socios TO 'rol_recepcionista';
GRANT SELECT ON Gimnasio.vw_estado_suscripciones TO 'rol_recepcionista';
GRANT SELECT ON Gimnasio.vw_socios_activos TO 'rol_recepcionista';
GRANT SELECT ON Gimnasio.vw_horarios_entrenadores TO 'rol_recepcionista';
GRANT SELECT ON Gimnasio.vw_horas_pico_asistencia TO 'rol_recepcionista';
GRANT SELECT ON Gimnasio.Planes TO 'rol_recepcionista';
GRANT SELECT ON Gimnasio.HorarioEntrenador TO 'rol_recepcionista';
GRANT EXECUTE ON PROCEDURE Gimnasio.sp_registrar_socio TO 'rol_recepcionista';
GRANT EXECUTE ON PROCEDURE Gimnasio.sp_contratar_o_renovar_suscripcion TO 'rol_recepcionista';
GRANT EXECUTE ON PROCEDURE Gimnasio.sp_registrar_entrada TO 'rol_recepcionista';
GRANT EXECUTE ON PROCEDURE Gimnasio.sp_registrar_salida TO 'rol_recepcionista';
GRANT EXECUTE ON PROCEDURE Gimnasio.sp_asignar_entrenador TO 'rol_recepcionista';

-- Permisos para Entrenadores (solo vistas operativas y sus horarios)
GRANT SELECT ON Gimnasio.vw_entrenador_mis_socios TO 'rol_entrenador';
GRANT SELECT ON Gimnasio.vw_entrenador_mis_horarios TO 'rol_entrenador';
GRANT SELECT ON Gimnasio.vw_horarios_entrenadores TO 'rol_entrenador';
GRANT SELECT ON Gimnasio.Especialidad TO 'rol_entrenador';
GRANT SELECT ON Gimnasio.HorarioEntrenador TO 'rol_entrenador';
GRANT SELECT, UPDATE ON Gimnasio.AsignacionEntrenador TO 'rol_entrenador';

-- Permisos para Socios (solo sus vistas externas ANSI de membresía, entrenador, pagos y asistencia)
GRANT SELECT ON Gimnasio.vw_socio_mi_suscripcion TO 'rol_socio';
GRANT SELECT ON Gimnasio.vw_socio_mi_entrenador TO 'rol_socio';
GRANT SELECT ON Gimnasio.vw_socio_mis_pagos TO 'rol_socio';
GRANT SELECT ON Gimnasio.vw_socio_mi_asistencia TO 'rol_socio';
GRANT SELECT ON Gimnasio.Planes TO 'rol_socio';

-- ============================================================================
-- 7. AUTOMATIZACIÓN PROGRAMADA (EVENT SCHEDULER)
-- ============================================================================
-- Nota: Requiere SET GLOBAL event_scheduler = ON; en la instancia MySQL.
CREATE EVENT IF NOT EXISTS evt_diario_vencimiento_suscripciones
ON SCHEDULE EVERY 1 DAY
STARTS (TIMESTAMP(CURRENT_DATE, '00:05:00') + INTERVAL 1 DAY)
DO
    CALL sp_actualizar_suscripciones_vencidas();
