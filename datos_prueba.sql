-- ============================================================================
-- DATOS DE PRUEBA Y VALIDACIÓN FUNCIONAL - Sistema de Gestión de Gimnasios
-- Ejecutar después de Proyecto_BD.sql
-- ============================================================================

USE Gimnasio;

-- 1. Especialidades
INSERT INTO Especialidad (nombreEspecialidad, descripcion) VALUES
('Musculación e Hipertrofia', 'Entrenamiento de fuerza y desarrollo muscular con pesas libres y máquinas.'),
('Entrenamiento Funcional', 'Circuitos de alta intensidad, movilidad, agilidad y resistencia cardiovascular.'),
('Spinning y Cardio', 'Sesiones grupales de ciclismo indoor para quema calórica y resistencia.'),
('Pilates y Rehabilitación', 'Control postural, flexibilidad y fortalecimiento del core.');

-- 2. Entrenadores y sus contactos de emergencia
INSERT INTO Entrenador (
    cedulaEntrenador, nombreEntrenador, apellidoEntrenador,
    telefonoEntrenador, correoEntrenador, fechaNacEntrenador, estadoEntrenador
) VALUES
(18452310, 'Carlos', 'Mendoza', '0414-5551020', 'carlos.mendoza@gimnasio.com', '1990-05-14', 'ACTIVO'),
(20123987, 'Mariana', 'Rojas', '0424-5552030', 'mariana.rojas@gimnasio.com', '1993-09-22', 'ACTIVO'),
(19654321, 'Luis', 'Salazar', '0412-5553040', 'luis.salazar@gimnasio.com', '1988-11-03', 'ACTIVO');

INSERT INTO ContactoEmergencia (
    nombreContacto, apellidoContacto, telefonoContacto, parentesco, cedulaEntrenador
) VALUES
('Elena', 'Mendoza', '0414-9991001', 'Madre', 18452310),
('Pedro', 'Rojas', '0424-9992002', 'Esposo', 20123987),
('Ana', 'Salazar', '0412-9993003', 'Hermana', 19654321);

INSERT INTO EspecialidadEntrenador (idEspecialidad, cedulaEntrenador, nivelCertificacion, fechaCertificacion) VALUES
(1, 18452310, 'MASTER', '2020-03-15'),
(2, 18452310, 'AVANZADO', '2021-07-10'),
(2, 20123987, 'MASTER', '2021-01-20'),
(3, 20123987, 'AVANZADO', '2022-05-12'),
(4, 19654321, 'MASTER', '2019-08-30');

-- 2.1 Personal Administrativo
INSERT INTO Administrador (
    cedulaAdmin, nombreAdmin, apellidoAdmin, telefonoAdmin, correoAdmin, cargo
) VALUES
(15111222, 'Valeria', 'Castillo', '0414-1112233', 'valeria.castillo@gimnasio.com', 'Gerente General');

-- 3. Horarios de entrenadores
INSERT INTO HorarioEntrenador (
    cedulaEntrenador, idEspecialidad, diaSemana, horaInicio, horaFin, zonaGimnasio, cupoMaximo
) VALUES
(18452310, 1, 'LUNES', '07:00:00', '09:00:00', 'Área de Pesas', 8),
(18452310, 1, 'MIERCOLES', '17:00:00', '19:00:00', 'Área de Pesas', 8),
(20123987, 2, 'MARTES', '08:00:00', '09:30:00', 'Salón Funcional', 12),
(20123987, 3, 'JUEVES', '18:00:00', '19:00:00', 'Salón Spinning', 15),
(19654321, 4, 'VIERNES', '09:00:00', '10:30:00', 'Salón Pilates', 6);

-- 4. Planes de membresía
INSERT INTO Planes (
    nombrePlan, tipoPlan, descripcion, duracionDias, precio, incluyeEntrenador, maxVisitasDiarias
) VALUES
('Pase Diario', 'PASE_DIARIO', 'Acceso por un día a todas las máquinas y cardio.', 1, 5.00, FALSE, 1),
('Plan Básico Mensual', 'MENSUAL', 'Acceso mensual a zona de pesas y cardio sin entrenador asignado.', 30, 30.00, FALSE, 1),
('Plan Pro Mensual', 'MENSUAL', 'Acceso mensual completo con asesoría de entrenador y clases grupales.', 30, 50.00, TRUE, 2),
('Plan Trimestral VIP', 'TRIMESTRAL', 'Acceso ilimitado por 90 días con entrenador asignado y evaluación física.', 90, 130.00, TRUE, 2),
('Plan Estudiantil', 'ESTUDIANTIL', 'Tarifa preferencial mensual para estudiantes universitarios.', 30, 22.00, FALSE, 1);

-- 5. Registro de socios mediante el Stored Procedure transaccional
CALL sp_registrar_socio(
    28123456, 'Andrea', 'Gómez', '0414-7771122', 'andrea.gomez@correo.com',
    '2001-04-12', 'F', 'Av. Bolívar Norte',
    'Carmen', 'Gómez', '0414-7770001', 'Madre'
);

CALL sp_registrar_socio(
    26987654, 'Miguel', 'Torres', '0424-8883344', 'miguel.torres@correo.com',
    '1998-08-25', 'M', 'Urb. Los Sauces',
    'Roberto', 'Torres', '0424-8880002', 'Padre'
);

CALL sp_registrar_socio(
    30111222, 'Sofía', 'Ramírez', '0412-6664455', 'sofia.ramirez@correo.com',
    '2003-02-19', 'F', 'Residencias Campus',
    'Laura', 'Ramírez', '0412-6660003', 'Hermana'
);

-- 6. Contratación de suscripciones y facturación automática
CALL sp_contratar_o_renovar_suscripcion(28123456, 3, 'PAGO_MOVIL', 'PM-982341', 0.00, 0.00, TRUE, @susc1, @fac1);
CALL sp_contratar_o_renovar_suscripcion(26987654, 4, 'TARJETA_CREDITO', 'TC-451209', 10.00, 0.00, FALSE, @susc2, @fac2);
CALL sp_contratar_o_renovar_suscripcion(30111222, 5, 'EFECTIVO', NULL, 0.00, 0.00, FALSE, @susc3, @fac3);

SELECT @susc1 AS suscripcion_andrea, @fac1 AS factura_andrea,
       @susc2 AS suscripcion_miguel, @fac2 AS factura_miguel,
       @susc3 AS suscripcion_sofia, @fac3 AS factura_sofia;

-- 7. Asignación de entrenadores (solo planes con incluyeEntrenador = TRUE)
CALL sp_asignar_entrenador(28123456, 1, 'Objetivo: hipertrofia tren inferior', @asig1);
CALL sp_asignar_entrenador(26987654, 3, 'Objetivo: acondicionamiento general', @asig2);

-- 8. Registro de visitas diarias (entradas y salidas)
CALL sp_registrar_entrada(28123456, 'QR', @asis1, @ok1, @msg1);
SELECT @asis1 AS id_asistencia, @ok1 AS permitido, @msg1 AS mensaje;

CALL sp_registrar_entrada(26987654, 'CARNET', @asis2, @ok2, @msg2);
SELECT @asis2 AS id_asistencia, @ok2 AS permitido, @msg2 AS mensaje;

CALL sp_registrar_salida(28123456, @msg_salida1);
SELECT @msg_salida1 AS salida_andrea;

-- 9. Consultas de verificación sobre vistas analíticas y de roles
SELECT * FROM vw_estado_suscripciones;
SELECT * FROM vw_socios_activos;
SELECT * FROM vw_horas_pico_asistencia;
SELECT * FROM vw_rendimiento_planes;
SELECT * FROM vw_ingresos_mensuales;
SELECT * FROM vw_horarios_entrenadores;
SELECT * FROM vw_recepcion_socios;
SELECT * FROM vw_entrenador_mis_socios;
SELECT * FROM vw_admin_alertas_pendientes;
SELECT * FROM Auditoria ORDER BY fechaEvento DESC LIMIT 10;

-- 10. Verificación de cédula para registro de credenciales (Administrador, Entrenador, Socio)
CALL sp_verificar_cedula_asociada(15111222, @asoc_a, @rol_a, @nom_a, @cor_a, @reg_a, @msg_a);
SELECT @asoc_a AS asociado, @rol_a AS rol, @nom_a AS nombre, @reg_a AS ya_registrado, @msg_a AS mensaje;

CALL sp_verificar_cedula_asociada(18452310, @asoc_e, @rol_e, @nom_e, @cor_e, @reg_e, @msg_e);
SELECT @asoc_e AS asociado, @rol_e AS rol, @nom_e AS nombre, @reg_e AS ya_registrado, @msg_e AS mensaje;

CALL sp_verificar_cedula_asociada(28123456, @asoc_s, @rol_s, @nom_s, @cor_s, @reg_s, @msg_s);
SELECT @asoc_s AS asociado, @rol_s AS rol, @nom_s AS nombre, @reg_s AS ya_registrado, @msg_s AS mensaje;

-- Ejemplo de consulta de vistas externas del socio
SELECT * FROM vw_socio_mi_suscripcion WHERE cedulaSocio = 28123456;
SELECT * FROM vw_socio_mi_entrenador WHERE cedulaSocio = 28123456;
SELECT * FROM vw_socio_mis_pagos WHERE cedulaSocio = 28123456;
SELECT * FROM vw_socio_mi_asistencia WHERE cedulaSocio = 28123456;
