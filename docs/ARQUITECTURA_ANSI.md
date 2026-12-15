# Arquitectura ANSI-SPARC — Sistema de Gestión de Gimnasios

Este documento guarda el diseño arquitectónico acordado para ir desarrollando el sistema de forma incremental por módulos y roles.

---

## 1. Los Tres Niveles de la Arquitectura ANSI-SPARC

### Nivel Interno (Almacenamiento Físico y Optimización)
- Motor transaccional `InnoDB` con soporte ACID y bloqueos por fila (`FOR UPDATE`).
- Particionamiento horizontal por año (`PARTITION BY RANGE (YEAR(fechaHoraEntrada))`) en la tabla `Asistencia`.
- Índices B-Tree compuestos en consultas críticas (`Suscripciones`, `Pagos`, `Asistencia`, `HorarioEntrenador`, `UsuarioSistema`).
- Índices `FULLTEXT` en `Planes` y `Especialidad`.
- Tablas de infraestructura interna: `Auditoria` y `AlertaSistema`.

### Nivel Conceptual (Esquema Lógico Global — 3FN / FNBC)
- Entidades de personas y seguridad: `Socio`, `Entrenador`, `Administrador`, `ContactoEmergencia`, `UsuarioSistema`.
- Entidades de negocio del gimnasio: `Especialidad`, `EspecialidadEntrenador`, `Planes`, `Suscripciones`, `Pagos`, `HorarioEntrenador`, `AsignacionEntrenador`, `Asistencia`.
- Lógica de negocio en servidor: triggers de auditoría/alertas y procedimientos almacenados transaccionales.

### Nivel Externo (Vistas y Permisos por Rol de Usuario)

El acceso al sistema se divide estrictamente en **3 roles**:

#### 1. Administrador (`rol_administrador` / `ADMINISTRADOR`)
- **Alcance:** Visión global e integral del negocio.
- **Funcionalidad implementada actualmente:**
  - Consultar, registrar y editar fichas de socios y entrenadores, incluidos datos personales, estado y contacto de emergencia.
  - Contratar o renovar planes para socios activos, o cambiar de inmediato cancelando sus suscripciones activas/programadas y aplicando crédito prorrateado por días no usados; registrar pagos y consultar suscripciones y facturas. Los procedimientos completan el pago y activan la suscripción en la misma operación. El excedente de crédito no genera saldo a favor ni devolución en efectivo.
  - Registrar entradas y salidas de socios con validación de suscripción vigente y límite diario del plan; consultar las visitas recientes y las horas pico recurrentes de `vw_horas_pico_asistencia`.
  - Administrar el catálogo de planes, especialidades y certificaciones de entrenadores.
  - Crear y actualizar horarios, cupos y asignaciones; las reglas de negocio validan la disponibilidad, las certificaciones y la suscripción del socio.
  - Consultar indicadores financieros y operativos (`vw_rendimiento_planes`, `vw_ingresos_mensuales`, `vw_estado_suscripciones`, `vw_socios_activos`).
  - Consultar eventos de auditoría y actualizar el estado de alertas del sistema.

#### 2. Entrenador (`rol_entrenador` / `ENTRENADOR`)
- **Alcance:** Operación técnica y seguimiento de sus clientes asignados.
- **Información y módulos:**
  - Ver los socios asociados/asignados a él (`vw_entrenador_mis_socios`, con datos sensibles enmascarados y sin información financiera).
  - Ver sus horarios, zonas asignadas y cupos ocupados/disponibles (`vw_entrenador_mis_horarios`, `vw_horarios_entrenadores`).
  - Consultar especialidades y actualizar estado/observaciones de sus sesiones (`AsignacionEntrenador`).

#### 3. Socio (`rol_socio` / `SOCIO`)
- **Alcance:** Autoservicio personal de su membresía y entrenamiento.
- **Información y módulos:**
  - Ver su perfil, suscripción vigente, fecha de vencimiento y días restantes (`vw_socio_mi_suscripcion`).
  - Ver su entrenador asignado, especialidad, horario y zona del gimnasio (`vw_socio_mi_entrenador`).
  - Consultar su historial de pagos/facturas (`vw_socio_mis_pagos`) y registro de asistencias (`vw_socio_mi_asistencia`).

---

## 2. Estado de Implementación

1. **Fase 1 (Actual) — Inicio de Sesión y Registro con Verificación de Cédula:**
   - Al registrarse, el usuario ingresa su **cédula** y establece sus credenciales (`nombreUsuario`, `correo`, `contraseña`).
   - El sistema verifica en la base de datos que la cédula exista y esté activa en `Socio`, `Entrenador` o `Administrador`, detecta automáticamente su rol y valida que no tenga credenciales previas antes de crear la cuenta en `UsuarioSistema`.
   - Inicio de sesión por usuario/correo/cédula con hash seguro (`scrypt`), bloqueo temporal tras intentos fallidos y redirección según rol (`ADMINISTRADOR`, `ENTRENADOR`, `SOCIO`).
   - La cuenta inicial `admin` puede crearse al iniciar el servidor si se configura `ADMIN_DEFAULT_PASSWORD`; la clave no está hardcodeada y no se reemplazan credenciales existentes.
2. **Portal del Socio:** Consulta de perfil, suscripciones, entrenador asignado, pagos y asistencias. La API limita la información a la cédula asociada a la sesión.
3. **Portal del Entrenador:** Consulta de especialidades, horarios y socios asignados; permite modificar estado y observaciones de sus sesiones. El acceso a sesiones se limita al entrenador autenticado y las cédulas de socios se muestran enmascaradas.
4. **Panel del Administrador:** Gestión de personas, planes, especialidades, certificaciones, horarios, asignaciones, suscripciones, visitas, horas pico, analítica, auditoría y alertas. Las operaciones administrativas requieren sesión con rol `ADMINISTRADOR`.

El almacenamiento en memoria sirve para desarrollo y pruebas; sus datos operativos no persisten al detener el proceso. Para conservarlos entre reinicios se debe usar MySQL.
