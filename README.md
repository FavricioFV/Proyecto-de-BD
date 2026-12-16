# Sistema de Gestión de Gimnasios

Aplicación web y base de datos para administrar la información de un gimnasio. Implementa autenticación con registro por cédula y vistas de acceso según los roles `ADMINISTRADOR`, `ENTRENADOR` y `SOCIO`.

La base de datos está diseñada para MySQL 8.0 o posterior e incluye socios, entrenadores, planes, suscripciones, pagos, asistencia, auditoría y alertas.

## Funcionalidad actual

- Verifica que una cédula pertenezca a una persona activa registrada en el gimnasio.
- Registra credenciales para administradores, entrenadores y socios.
- Permite iniciar sesión con nombre de usuario, correo o cédula.
- Almacena contraseñas mediante `scrypt` y bloquea temporalmente la cuenta tras cinco intentos fallidos.
- Muestra módulos según el rol de la persona autenticada.
- Ofrece al administrador módulos para consultar, registrar y editar fichas de socios y entrenadores, planes y especialidades; registrar certificaciones, horarios, cupos y asignaciones; contratar y renovar planes, cambiar de inmediato aplicando crédito prorrateado por días no usados o cancelar suscripciones activas con una opción de devolución solo visual; registrar entradas y salidas con validación de suscripción y límite diario; y consultar analítica, auditoría y alertas.
- Ofrece al socio un portal de autoservicio para consultar sus datos, suscripciones, entrenador, pagos y asistencias; puede cancelar una suscripción activa, que se retira de las listas del socio y del administrador conservando su factura. La opción de devolución es solo visual y no procesa pagos.
- Ofrece al entrenador un portal para consultar sus certificaciones, horarios, cupos y socios asignados con cédulas enmascaradas; permite actualizar el estado y las observaciones de sus sesiones, y muestra el botón de guardado solo cuando hay cambios pendientes.
- Puede ejecutarse con datos de desarrollo en memoria o conectarse a MySQL.

> En el modo en memoria, los registros operativos creados durante la ejecución se pierden al detener el servidor. La contratación registra el pago como completado y activa la suscripción en la misma operación; no implementa una cola de aprobación de pagos pendientes. Las horas pico se calculan sobre el historial de asistencias disponible.

Al cambiar un plan de inmediato, se cancelan las suscripciones activas o programadas del socio y la nueva vigencia comienza ese día. El crédito se calcula proporcionalmente a los días completos no usados y a los pagos completados. Se aplica hasta dejar un total de factura positivo; cualquier excedente no genera saldo a favor ni devolución en efectivo. La renovación normal mantiene el comportamiento de iniciar después del vencimiento vigente.

## Requisitos

- Node.js 18 o posterior.
- npm.
- MySQL 8.0 o posterior, solo si se desea usar persistencia MySQL.

## Instalación

Desde la carpeta del proyecto:

```bash
npm install
```

La dependencia `mysql2` es necesaria para conectar la aplicación con MySQL. Si no quedó instalada automáticamente:

```bash
npm install mysql2
```

## Iniciar en modo de desarrollo

Sin configuración adicional, la aplicación utiliza datos en memoria:

```bash
npm start
```

Abre [http://localhost:3000](http://localhost:3000). Los datos en memoria se reinician al detener el servidor.

Para crear automáticamente la cuenta inicial del administrador al iniciar, configura una contraseña privada de al menos 8 caracteres. En Linux/macOS:

```bash
ADMIN_DEFAULT_PASSWORD='elige-una-clave-segura' npm start
```

Inicia sesión con el usuario `admin` y la contraseña configurada. La cuenta se crea solo si el administrador de cédula `15111222` aún no tiene credenciales. Si ya hay credenciales para esa persona, no se cambian. En modo memoria, el usuario se vuelve a crear al iniciar el proceso, pero la cuenta no persiste al detenerlo.

## Configurar MySQL

1. Inicia el servidor MySQL.
2. Desde la raíz del proyecto, importa primero el esquema y luego los datos de prueba:

   ```bash
   mysql -u root -p < Proyecto_BD.sql
   mysql -u root -p < datos_prueba.sql
   ```

   MySQL solicitará la contraseña del usuario. El primer script crea la base `Gimnasio`; el segundo carga registros de ejemplo. También puedes abrir y ejecutar ambos archivos, en ese orden, desde MySQL Workbench.

3. Configura la conexión e inicia la aplicación en la misma terminal:

   ```bash
   export DB_DRIVER=mysql
   export DB_HOST=127.0.0.1
   export DB_PORT=3306
   export DB_USER=root
   export DB_PASSWORD='tu_contraseña_de_mysql'
   export DB_NAME=Gimnasio
   # Si MySQL requiere TLS, configura la CA de confianza:
   export DB_SSL_CA=/ruta/a/ca.pem
   # Solo si el certificado usa un nombre distinto a DB_HOST:
   export DB_SSL_SERVER_NAME=nombre-del-certificado
   export ADMIN_DEFAULT_PASSWORD='elige-una-clave-segura'
   npm start
   ```

   Si el administrador de cédula `15111222` no tiene credenciales, se crea la cuenta `admin` con la contraseña configurada. MySQL conserva las credenciales entre reinicios. La configuración de conexión se define en `src/mysqlAuthStore.js`. El puerto web se puede cambiar con la variable `PORT` (por defecto, `3000`).

Si la base `Gimnasio` ya existe, aplica solo la migración de cambio inmediato antes de iniciar la versión nueva, sin volver a importar el esquema:

```bash
mysql -u root -p < migrations/2026-12-13-cambio-inmediato-suscripcion.sql
```

La migración reemplaza únicamente el procedimiento `sp_cambiar_plan_socio`; no borra tablas ni registros.

## Registro y datos de prueba

En la página, abre **Registrarse**, introduce una cédula y pulsa **Verificar**. Después completa el nombre de usuario, correo y contraseña. La contraseña debe tener al menos 8 caracteres; el nombre de usuario debe tener entre 4 y 40 caracteres.

Con los datos de prueba cargados, puedes registrar cuentas para estos roles:

| Rol | Cédula | Nombre de usuario sugerido | Correo |
|---|---:|---|---|
| Administrador | `15111222` | `valeria.admin` | `valeria.castillo@gimnasio.com` |
| Entrenador | `18452310` | `carlos.mendoza` | `carlos.mendoza@gimnasio.com` |
| Socio | `28123456` | `andrea.gomez` | `andrea.gomez@correo.com` |

Las cuentas no tienen contraseñas predefinidas: se crean al completar el registro. Una vez registradas, se puede iniciar sesión usando el nombre de usuario, el correo o la cédula.

La excepción es la cuenta inicial `admin`, que se crea al definir `ADMIN_DEFAULT_PASSWORD` y arrancar la aplicación, siempre que el administrador asociado aún no tenga credenciales.

## Pruebas automatizadas

Las pruebas usan el almacenamiento en memoria y no requieren una conexión MySQL:

```bash
npm test
```

## Estructura del proyecto

```text
.
├── Proyecto_BD.sql          # Esquema, procedimientos, vistas, triggers y roles MySQL
├── datos_prueba.sql         # Datos de ejemplo y consultas de verificación
├── docs/
│   └── ARQUITECTURA_ANSI.md # Descripción de la arquitectura y los roles
├── public/                  # Interfaz web
├── src/                     # Servidor, autenticación y almacenamiento
└── tests/                   # Pruebas automatizadas
```

## Variables de entorno

| Variable | Uso | Valor por defecto |
|---|---|---|
| `DB_DRIVER` | Usa `mysql` para habilitar MySQL; cualquier otro valor usa memoria | Memoria |
| `DB_HOST` | Servidor MySQL | `127.0.0.1` |
| `DB_PORT` | Puerto MySQL | `3306` |
| `DB_USER` | Usuario MySQL | `root` |
| `DB_PASSWORD` | Contraseña MySQL | Vacía |
| `DB_NAME` | Base de datos | `Gimnasio` |
| `DB_SSL_CA` | Ruta al certificado CA de confianza para conexiones TLS MySQL | Sin TLS explícito |
| `DB_SSL_SERVER_NAME` | Nombre esperado del certificado TLS cuando difiere de `DB_HOST` | `DB_HOST` |
| `ADMIN_DEFAULT_PASSWORD` | Contraseña inicial para crear la cuenta `admin`; si ya existe una cuenta para la cédula inicial, no se modifica | No configurada |
| `PORT` | Puerto del servidor web | `3000` |
| `SESSION_SECRET` | Secreto para firmar tokens de sesión | Secreto de desarrollo |

Configura un valor privado para `SESSION_SECRET` antes de usar la aplicación fuera del entorno local. No guardes contraseñas ni secretos en el repositorio.
