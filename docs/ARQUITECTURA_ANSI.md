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
  - Contratar o renovar planes para socios activos, registrar pagos y consultar suscripciones y facturas. El procedimiento actual completa el pago y activa la suscripción en la misma operación.
- **Módulos previstos:**
  - Gestión completa de socios, entrenadores, administradores y contactos de emergencia.
  - Gestión de especialidades y certificaciones de los entrenadores.
  - Administración del catálogo de planes y análisis financiero (`vw_rendimiento_planes`, `vw_ingresos_mensuales`, `vw_estado_suscripciones`).
  - Control de horarios, cupos de entrenadores y asistencias/horas pico (`vw_horas_pico_asistencia`, `vw_horarios_entrenadores`).
  - Panel de auditoría y alertas del sistema (`vw_admin_alertas_pendientes`, `Auditoria`).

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

## 2. Roadmap de Implementación Incremental

1. **Fase 1 (Actual) — Inicio de Sesión y Registro con Verificación de Cédula:**
   - Al registrarse, el usuario ingresa su **cédula** y establece sus credenciales (`nombreUsuario`, `correo`, `contraseña`).
   - El sistema verifica en la base de datos que la cédula exista y esté activa en `Socio`, `Entrenador` o `Administrador`, detecta automáticamente su rol y valida que no tenga credenciales previas antes de crear la cuenta en `UsuarioSistema`.
   - Inicio de sesión por usuario/correo/cédula con hash seguro (`scrypt`), bloqueo temporal tras intentos fallidos y redirección según rol (`ADMINISTRADOR`, `ENTRENADOR`, `SOCIO`).
2. **Fase 2 — Portal del Socio:** Vistas de suscripción, entrenador asignado, pagos y asistencias.
3. **Fase 3 — Portal del Entrenador:** Lista de socios asignados, horarios, cupos y seguimiento.
4. **Fase 4 — Panel del Administrador (en desarrollo):**
   - Entregas implementadas: consulta, alta y edición de fichas de socios y entrenadores; contratación y renovación de planes con registro de pago.
   - Siguientes entregas: especialidades y certificaciones, catálogo de planes, asignaciones de entrenadores, horarios, facturación analítica, horas pico, auditoría y alertas.

El estado de cada fase debe confirmarse en la aplicación; el roadmap describe trabajo previsto y no implica que todos sus módulos estén implementados.
