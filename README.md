# Sistema de Gestión de Gimnasios

Aplicación web y base de datos para administrar la información de un gimnasio. El proyecto implementa una primera etapa de autenticación con registro por cédula, inicio de sesión y vistas de acceso según el rol: `ADMINISTRADOR`, `ENTRENADOR` y `SOCIO`.

La base de datos está diseñada para MySQL 8.0 o posterior e incluye socios, entrenadores, planes, suscripciones, pagos, asistencia, auditoría y alertas.

## Funcionalidad actual

- Verifica que una cédula pertenezca a una persona activa registrada en el gimnasio.
- Registra credenciales para administradores, entrenadores y socios.
- Permite iniciar sesión con nombre de usuario, correo o cédula.
- Almacena contraseñas mediante `scrypt` y bloquea temporalmente la cuenta tras cinco intentos fallidos.
- Muestra módulos según el rol de la persona autenticada.
- Ofrece al administrador módulos para consultar, registrar y editar fichas de socios y entrenadores, incluidos sus contactos de emergencia y estados; contratar o renovar planes de socios y registrar el pago para generar la factura y activar la suscripción.
- Puede ejecutarse con datos de desarrollo en memoria o conectarse a MySQL.

> La administración del catálogo de planes, especialidades y certificaciones de entrenadores, asignaciones, horarios y los portales funcionales del socio y entrenador están previstas para etapas posteriores. El procedimiento actual de contratación registra el pago como completado y activa la suscripción; no implementa una cola de aprobación de pagos pendientes.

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
   npm start
   ```

   La configuración de MySQL se define en `src/mysqlAuthStore.js`. El puerto web se puede cambiar con la variable `PORT` (por defecto, `3000`).

## Registro y datos de prueba

En la página, abre **Registrarse**, introduce una cédula y pulsa **Verificar**. Después completa el nombre de usuario, correo y contraseña. La contraseña debe tener al menos 8 caracteres; el nombre de usuario debe tener entre 4 y 40 caracteres.

Con los datos de prueba cargados, puedes registrar cuentas para estos roles:

| Rol | Cédula | Nombre de usuario sugerido | Correo |
|---|---:|---|---|
| Administrador | `15111222` | `valeria.admin` | `valeria.castillo@gimnasio.com` |
| Entrenador | `18452310` | `carlos.mendoza` | `carlos.mendoza@gimnasio.com` |
| Socio | `28123456` | `andrea.gomez` | `andrea.gomez@correo.com` |

Las cuentas no tienen contraseñas predefinidas: se crean al completar el registro. Una vez registradas, se puede iniciar sesión usando el nombre de usuario, el correo o la cédula.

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
| `PORT` | Puerto del servidor web | `3000` |
| `SESSION_SECRET` | Secreto para firmar tokens de sesión | Secreto de desarrollo |

Configura un valor privado para `SESSION_SECRET` antes de usar la aplicación fuera del entorno local. No guardes contraseñas ni secretos en el repositorio.
