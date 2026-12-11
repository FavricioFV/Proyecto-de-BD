# Sistema de Gestión de Gimnasios (Base de Datos MySQL)

Base de datos relacional en MySQL 8.0+ / 9.x para la gestión integral de un gimnasio: socios, contactos de emergencia, entrenadores, especialidades, horarios y cupos, planes de membresía, suscripciones, pagos/facturación, asistencia diaria, auditoría y control de acceso basado en roles.

## Archivos del repositorio

- `Proyecto_BD.sql`: Definición completa del esquema (3FN/FNBC), restricciones, índices, particionamiento de `Asistencia`, triggers de auditoría y alertas, procedimientos almacenados transaccionales, vistas analíticas/enmascaradas, roles RBAC y evento programado diario.
- `datos_prueba.sql`: Script de datos iniciales y consultas de verificación sobre vistas y procedimientos.
