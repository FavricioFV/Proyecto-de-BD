import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AuthService } from '../src/authService.js';
import { MemoryAuthStore, createDefaultSeed } from '../src/memoryAuthStore.js';
import { createAppServer } from '../src/server.js';

describe('Verificación de cédula y registro de credenciales', () => {
  it('rechaza una cédula no asociada al gimnasio', async () => {
    const auth = new AuthService(new MemoryAuthStore());
    const check = await auth.checkCedula('99999999');
    assert.equal(check.asociado, false);
    assert.equal(check.rol, null);

    await assert.rejects(
      () =>
        auth.register({
          cedula: '99999999',
          nombreUsuario: 'nuevo.user',
          correo: 'nuevo@correo.com',
          password: 'Password123',
          confirmPassword: 'Password123'
        }),
      /no está asociada al gimnasio/
    );
  });

  it('rechaza registro de un socio en estado SUSPENDIDO o INACTIVO', async () => {
    const seed = createDefaultSeed();
    seed.socios.push({
      cedula: 25000111,
      nombreCompleto: 'Pedro Pérez',
      correo: 'pedro@correo.com',
      estado: 'SUSPENDIDO'
    });
    const auth = new AuthService(new MemoryAuthStore(seed));

    const check = await auth.checkCedula('25000111');
    assert.equal(check.asociado, false);
    assert.match(check.mensaje, /SUSPENDIDO/);
  });

  it('detecta correctamente los roles ANSI (ADMINISTRADOR, ENTRENADOR, SOCIO) al verificar cédula', async () => {
    const auth = new AuthService(new MemoryAuthStore());

    const admin = await auth.checkCedula('15111222');
    assert.equal(admin.asociado, true);
    assert.equal(admin.rol, 'ADMINISTRADOR');

    const trainer = await auth.checkCedula('18452310');
    assert.equal(trainer.asociado, true);
    assert.equal(trainer.rol, 'ENTRENADOR');

    const member = await auth.checkCedula('28123456');
    assert.equal(member.asociado, true);
    assert.equal(member.rol, 'SOCIO');
  });

  it('registra credenciales, evita duplicados y permite iniciar sesión por usuario, correo o cédula', async () => {
    const auth = new AuthService(new MemoryAuthStore());

    const created = await auth.register({
      cedula: '28123456',
      nombreUsuario: 'andrea.gomez',
      correo: 'andrea.gomez@correo.com',
      password: 'MiClaveSegura1',
      confirmPassword: 'MiClaveSegura1'
    });
    assert.equal(created.rol, 'SOCIO');

    const checkAfter = await auth.checkCedula('28123456');
    assert.equal(checkAfter.yaRegistrado, true);

    await assert.rejects(
      () =>
        auth.register({
          cedula: '28123456',
          nombreUsuario: 'andrea.otra',
          correo: 'otra@correo.com',
          password: 'MiClaveSegura1',
          confirmPassword: 'MiClaveSegura1'
        }),
      /ya posee credenciales/
    );

    const byUsername = await auth.login({ identificador: 'andrea.gomez', password: 'MiClaveSegura1' });
    assert.equal(byUsername.usuario.rol, 'SOCIO');
    assert.ok(auth.verifyToken(byUsername.token));

    const byEmail = await auth.login({ identificador: 'andrea.gomez@correo.com', password: 'MiClaveSegura1' });
    assert.equal(byEmail.usuario.cedulaAsociada, 28123456);

    const byCedula = await auth.login({ identificador: '28123456', password: 'MiClaveSegura1' });
    assert.equal(byCedula.vistaAnsi.titulo, 'Portal del Socio');
  });

  it('bloquea la cuenta temporalmente tras 5 intentos fallidos de inicio de sesión', async () => {
    const auth = new AuthService(new MemoryAuthStore());
    await auth.register({
      cedula: '18452310',
      nombreUsuario: 'carlos.trainer',
      correo: 'carlos.mendoza@gimnasio.com',
      password: 'TrainerPass99',
      confirmPassword: 'TrainerPass99'
    });

    for (let i = 0; i < 4; i++) {
      await assert.rejects(
        () => auth.login({ identificador: 'carlos.trainer', password: 'WrongPassword' }),
        /Credenciales inválidas/
      );
    }

    await assert.rejects(
      () => auth.login({ identificador: 'carlos.trainer', password: 'WrongPassword' }),
      /Cuenta bloqueada por 15 minutos/
    );

    await assert.rejects(
      () => auth.login({ identificador: 'carlos.trainer', password: 'TrainerPass99' }),
      /Cuenta bloqueada temporalmente/
    );
  });
});

describe('API HTTP de autenticación', () => {
  it('verifica cédula, registra usuario y autentica vía HTTP', async () => {
    const server = createAppServer(new AuthService(new MemoryAuthStore()));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

    try {
      const { port } = server.address();
      const base = `http://127.0.0.1:${port}`;

      const verifyRes = await fetch(`${base}/api/auth/verificar-cedula`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cedula: '15111222' })
      });
      assert.equal(verifyRes.status, 200);
      const verifyBody = await verifyRes.json();
      assert.equal(verifyBody.rol, 'ADMINISTRADOR');

      const regRes = await fetch(`${base}/api/auth/registro`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cedula: '15111222',
          nombreUsuario: 'valeria.admin',
          correo: 'valeria.castillo@gimnasio.com',
          password: 'AdminPassword1',
          confirmPassword: 'AdminPassword1'
        })
      });
      assert.equal(regRes.status, 201);

      const loginRes = await fetch(`${base}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identificador: 'valeria.admin', password: 'AdminPassword1' })
      });
      assert.equal(loginRes.status, 200);
      const loginBody = await loginRes.json();
      assert.equal(loginBody.usuario.rol, 'ADMINISTRADOR');

      const meRes = await fetch(`${base}/api/auth/sesion`, {
        headers: { Authorization: `Bearer ${loginBody.token}` }
      });
      assert.equal(meRes.status, 200);
      const meBody = await meRes.json();
      assert.equal(meBody.usuario.nombreUsuario, 'valeria.admin');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

describe('Gestión administrativa de fichas', () => {
  it('protege las rutas administrativas y permite crear, listar y editar socios y entrenadores', async () => {
    const auth = new AuthService(new MemoryAuthStore());
    const server = createAppServer(auth);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

    try {
      const { port } = server.address();
      const base = `http://127.0.0.1:${port}`;
      const denied = await fetch(`${base}/api/admin/personas`);
      assert.equal(denied.status, 401);

      await auth.register({
        cedula: '15111222',
        nombreUsuario: 'valeria.admin',
        correo: 'valeria.castillo@gimnasio.com',
        password: 'AdminPassword1',
        confirmPassword: 'AdminPassword1'
      });
      const adminLogin = await auth.login({
        identificador: 'valeria.admin',
        password: 'AdminPassword1'
      });
      const headers = {
        Authorization: `Bearer ${adminLogin.token}`,
        'Content-Type': 'application/json'
      };

      const member = {
        rol: 'SOCIO',
        cedula: '25000112',
        nombre: 'Pedro',
        apellido: 'Pérez',
        telefono: '0412-1234567',
        correo: 'pedro.perez@example.com',
        fechaNacimiento: '1997-08-03',
        genero: 'M',
        direccion: 'Av. Central',
        estado: 'ACTIVO',
        contacto: {
          nombre: 'Laura',
          apellido: 'Pérez',
          telefono: '0412-7654321',
          parentesco: 'Hermana'
        }
      };
      const createMember = await fetch(`${base}/api/admin/personas`, {
        method: 'POST',
        headers,
        body: JSON.stringify(member)
      });
      assert.equal(createMember.status, 201);
      const newMemberCheck = await auth.checkCedula('25000112');
      assert.equal(newMemberCheck.rol, 'SOCIO');
      await auth.register({
        cedula: '25000112',
        nombreUsuario: 'pedro.nuevo',
        correo: 'pedro.perez@example.com',
        password: 'MemberPassword1',
        confirmPassword: 'MemberPassword1'
      });

      const plansRes = await fetch(`${base}/api/admin/planes`, { headers });
      assert.equal(plansRes.status, 200);
      assert.equal((await plansRes.json()).length, 5);

      const invalidMoney = await fetch(`${base}/api/admin/suscripciones`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          cedulaSocio: '25000112',
          idPlan: 3,
          metodoPago: 'EFECTIVO',
          descuento: ' ',
          impuesto: 0,
          renovacionAutomatica: false
        })
      });
      assert.equal(invalidMoney.status, 400);

      const contractRes = await fetch(`${base}/api/admin/suscripciones`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          cedulaSocio: '25000112',
          idPlan: 3,
          metodoPago: 'PAGO_MOVIL',
          referenciaPago: 'PM-TEST-25000112',
          descuento: 1.25,
          impuesto: 0.25,
          renovacionAutomatica: false
        })
      });
      assert.equal(contractRes.status, 201);
      const firstContract = await contractRes.json();
      assert.equal(firstContract.estadoSuscripcion, 'ACTIVA');
      assert.equal(firstContract.montoTotal, 49);

      const renewalRes = await fetch(`${base}/api/admin/suscripciones`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          cedulaSocio: '25000112',
          idPlan: 4,
          metodoPago: 'EFECTIVO',
          referenciaPago: '',
          descuento: 0,
          impuesto: 0,
          renovacionAutomatica: true
        })
      });
      assert.equal(renewalRes.status, 201);
      const renewal = await renewalRes.json();
      const expectedRenewalStart = new Date(`${firstContract.fechaFin}T00:00:00.000Z`);
      expectedRenewalStart.setUTCDate(expectedRenewalStart.getUTCDate() + 1);
      assert.equal(renewal.fechaInicio, expectedRenewalStart.toISOString().slice(0, 10));
      assert.equal(renewal.tipoPago, 'RENOVACION');

      const subscriptionsRes = await fetch(`${base}/api/admin/suscripciones`, { headers });
      const subscriptions = await subscriptionsRes.json();
      assert.equal(subscriptions.length, 2);
      assert.equal(subscriptions[0].nombreSocio, 'Pedro Pérez');

      const listRes = await fetch(`${base}/api/admin/personas`, { headers });
      assert.equal(listRes.status, 200);
      const people = await listRes.json();
      const savedMember = people.find((person) => person.cedula === 25000112);
      assert.equal(savedMember.contacto.parentesco, 'Hermana');

      const updateRes = await fetch(`${base}/api/admin/personas/25000112`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ ...member, estado: 'SUSPENDIDO', telefono: '0412-7654000' })
      });
      assert.equal(updateRes.status, 200);
      const suspendedCheck = await auth.checkCedula('25000112');
      assert.equal(suspendedCheck.asociado, false);
      assert.match(suspendedCheck.mensaje, /SUSPENDIDO/);

      const trainer = {
        rol: 'ENTRENADOR',
        cedula: '25000113',
        nombre: 'Lucía',
        apellido: 'García',
        telefono: '0412-2233445',
        correo: 'lucia.garcia@example.com',
        fechaNacimiento: '1992-03-10',
        fechaContratacion: '2022-01-15',
        estado: 'ACTIVO',
        contacto: {
          nombre: 'Mario',
          apellido: 'García',
          telefono: '0412-3344556',
          parentesco: 'Padre'
        }
      };
      const createTrainer = await fetch(`${base}/api/admin/personas`, {
        method: 'POST',
        headers,
        body: JSON.stringify(trainer)
      });
      assert.equal(createTrainer.status, 201);
      assert.equal((await auth.checkCedula('25000113')).rol, 'ENTRENADOR');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('rechaza la gestión de fichas para una sesión que no sea de administrador', async () => {
    const auth = new AuthService(new MemoryAuthStore());
    const member = await auth.register({
      cedula: '28123456',
      nombreUsuario: 'andrea.gomez',
      correo: 'andrea.gomez@correo.com',
      password: 'MemberPassword1',
      confirmPassword: 'MemberPassword1'
    });
    const login = await auth.login({
      identificador: 'andrea.gomez',
      password: 'MemberPassword1'
    });
    assert.equal(member.rol, 'SOCIO');

    const server = createAppServer(auth);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/personas`, {
        headers: { Authorization: `Bearer ${login.token}` }
      });
      assert.equal(response.status, 403);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
