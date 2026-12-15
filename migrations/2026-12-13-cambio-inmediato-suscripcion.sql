USE Gimnasio;

DELIMITER //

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

DELIMITER ;
