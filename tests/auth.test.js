import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AuthService } from '../src/authService.js';
import { MemoryAuthStore, createDefaultSeed } from '../src/memoryAuthStore.js';
import { createAppServer } from '../src/server.js';

describe('Verificación de cédula y registro de credenciales', () => {
  it('crea idempotentemente la cuenta inicial admin y no reemplaza credenciales existentes', async () => {
    const auth = new AuthService(new MemoryAuthStore());

    const created = await auth.bootstrapDefaultAdministrator('ClaveInicialSegura1');
    assert.equal(created.created, true);
    assert.equal((await auth.login({
      identificador: 'admin',
      password: 'ClaveInicialSegura1'
    })).usuario.rol, 'ADMINISTRADOR');

    const existing = await auth.bootstrapDefaultAdministrator('OtraClaveSegura2');
    assert.equal(existing.created, false);
    await assert.rejects(
      () => auth.login({ identificador: 'admin', password: 'OtraClaveSegura2' }),
      /Credenciales inválidas/
    );
  });

  it('requiere una contraseña inicial de al menos ocho caracteres', async () => {
    const auth = new AuthService(new MemoryAuthStore());
    await assert.rejects(
      () => auth.bootstrapDefaultAdministrator('corta'),
      /ADMIN_DEFAULT_PASSWORD debe tener al menos 8 caracteres/
    );
  });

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

      const entryRequest = () => fetch(`${base}/api/admin/asistencias/entrada`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ cedulaSocio: '25000112', metodoAcceso: 'Código QR' })
      });
      const firstEntryRes = await entryRequest();
      const firstEntry = await firstEntryRes.json();
      assert.equal(firstEntry.permitido, true);

      const duplicateEntryRes = await entryRequest();
      const duplicateEntry = await duplicateEntryRes.json();
      assert.equal(duplicateEntry.permitido, false);
      assert.match(duplicateEntry.mensaje, /entrada activa/);

      const openVisitsRes = await fetch(`${base}/api/admin/asistencias`, { headers });
      const openVisits = await openVisitsRes.json();
      assert.equal(openVisits.length, 1);
      assert.equal(openVisits[0].abierta, true);
      assert.equal(openVisits[0].metodoAcceso, 'QR');

      const exitRequest = () => fetch(`${base}/api/admin/asistencias/salida`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ cedulaSocio: '25000112' })
      });
      const firstExitRes = await exitRequest();
      assert.equal((await firstExitRes.json()).registrada, true);

      const secondEntryRes = await entryRequest();
      assert.equal((await secondEntryRes.json()).permitido, true);
      const secondExitRes = await exitRequest();
      assert.equal((await secondExitRes.json()).registrada, true);

      const thirdEntryRes = await entryRequest();
      const thirdEntry = await thirdEntryRes.json();
      assert.equal(thirdEntry.permitido, false);
      assert.match(thirdEntry.mensaje, /límite de visitas diarias/);

      const peakHoursRes = await fetch(`${base}/api/admin/horas-pico`, { headers });
      const peakHours = await peakHoursRes.json();
      assert.ok(peakHours.some((peak) => peak.totalEntradas === 2));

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
      const attendanceResponse = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/horas-pico`, {
        headers: { Authorization: `Bearer ${login.token}` }
      });
      assert.equal(attendanceResponse.status, 403);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

describe('Cambios inmediatos de suscripción', () => {
  it('prorratea el crédito, cancela suscripciones anteriores y limita el descuento al total positivo', async () => {
    const store = new MemoryAuthStore();
    const auth = new AuthService(store);
    await auth.register({
      cedula: '15111222',
      nombreUsuario: 'valeria.admin',
      correo: 'valeria.castillo@gimnasio.com',
      password: 'AdminPassword1',
      confirmPassword: 'AdminPassword1'
    });
    const admin = await auth.login({
      identificador: 'valeria.admin',
      password: 'AdminPassword1'
    });
    const today = new Date().toISOString().slice(0, 10);
    const addDays = (date, days) => {
      const result = new Date(`${date}T00:00:00.000Z`);
      result.setUTCDate(result.getUTCDate() + days);
      return result.toISOString().slice(0, 10);
    };
    const initial = await auth.contractAdminPlan(admin.token, {
      cedulaSocio: '28123456',
      idPlan: 3,
      metodoPago: 'EFECTIVO',
      referenciaPago: null,
      descuento: 10,
      impuesto: 0,
      renovacionAutomatica: false
    });
    const original = store.suscripciones.find((item) => item.idSuscripcion === initial.idSuscripcion);
    original.fechaInicio = addDays(today, -15);
    original.fechaFin = addDays(today, 15);

    const changed = await auth.contractAdminPlan(admin.token, {
      cedulaSocio: '28123456',
      idPlan: 2,
      metodoPago: 'EFECTIVO',
      referenciaPago: null,
      descuento: 0,
      impuesto: 0,
      renovacionAutomatica: false,
      cambioInmediato: true
    });

    assert.equal(changed.fechaInicio, today);
    assert.equal(changed.creditoDisponible, 20);
    assert.equal(changed.creditoAplicado, 20);
    assert.equal(changed.montoTotal, 10);
    assert.equal(original.estadoSuscripcion, 'CANCELADA');
    assert.equal(
      store.suscripciones.find((item) => item.idSuscripcion === changed.idSuscripcion).idSuscripcionAnterior,
      original.idSuscripcion
    );

    const cappedChange = await auth.contractAdminPlan(admin.token, {
      cedulaSocio: '28123456',
      idPlan: 1,
      metodoPago: 'EFECTIVO',
      referenciaPago: null,
      descuento: 0,
      impuesto: 0,
      renovacionAutomatica: false,
      cambioInmediato: true
    });

    assert.equal(cappedChange.creditoDisponible, 10);
    assert.equal(cappedChange.creditoAplicado, 4.99);
    assert.equal(cappedChange.montoTotal, 0.01);
    assert.match(cappedChange.mensaje, /no genera saldo ni devolución/);
    assert.equal(
      store.suscripciones.find((item) => item.idSuscripcion === changed.idSuscripcion).estadoSuscripcion,
      'CANCELADA'
    );
  });

  it('rechaza un cambio inmediato si no hay suscripción vigente o programada', async () => {
    const auth = new AuthService(new MemoryAuthStore());
    await auth.register({
      cedula: '15111222',
      nombreUsuario: 'valeria.admin',
      correo: 'valeria.castillo@gimnasio.com',
      password: 'AdminPassword1',
      confirmPassword: 'AdminPassword1'
    });
    const admin = await auth.login({
      identificador: 'valeria.admin',
      password: 'AdminPassword1'
    });

    await assert.rejects(
      () => auth.contractAdminPlan(admin.token, {
        cedulaSocio: '28123456',
        idPlan: 2,
        metodoPago: 'EFECTIVO',
        referenciaPago: null,
        descuento: 0,
        impuesto: 0,
        renovacionAutomatica: false,
        cambioInmediato: true
      }),
      (error) => error.statusCode === 409 && /no tiene una suscripción activa o programada/.test(error.message)
    );
  });
});

describe('Módulos ANSI y portales por rol', () => {
  it('gestiona especialidades, horarios y sesiones con acceso aislado para socios y entrenadores', async () => {
    const auth = new AuthService(new MemoryAuthStore());
    const accounts = [
      ['15111222', 'valeria.admin', 'valeria.castillo@gimnasio.com', 'AdminPassword1'],
      ['18452310', 'carlos.trainer', 'carlos.mendoza@gimnasio.com', 'TrainerPassword1'],
      ['28123456', 'andrea.gomez', 'andrea.gomez@correo.com', 'MemberPassword1']
    ];
    for (const [cedula, nombreUsuario, correo, password] of accounts) {
      await auth.register({
        cedula,
        nombreUsuario,
        correo,
        password,
        confirmPassword: password
      });
    }

    const tokens = {};
    for (const [, nombreUsuario, , password] of accounts) {
      tokens[nombreUsuario] = (await auth.login({ identificador: nombreUsuario, password })).token;
    }

    const server = createAppServer(auth);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const request = (path, token, method = 'GET', body) => fetch(`${base}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });

    try {
      const adminToken = tokens['valeria.admin'];
      const newPlan = await request('/api/admin/planes', adminToken, 'POST', {
        nombrePlan: 'Plan Boxeo',
        tipoPlan: 'MENSUAL',
        descripcion: 'Plan de prueba para sesiones de boxeo.',
        duracionDias: 30,
        precio: 45,
        incluyeEntrenador: true,
        maxVisitasDiarias: 2,
        estadoPlan: 'ACTIVO'
      });
      assert.equal(newPlan.status, 201);
      const plan = await newPlan.json();
      const updatedPlan = await request(`/api/admin/planes/${plan.idPlan}`, adminToken, 'PUT', {
        nombrePlan: 'Plan Boxeo Plus',
        tipoPlan: 'MENSUAL',
        descripcion: 'Plan actualizado para sesiones de boxeo.',
        duracionDias: 30,
        precio: 49,
        incluyeEntrenador: true,
        maxVisitasDiarias: 2,
        estadoPlan: 'ACTIVO'
      });
      assert.equal(updatedPlan.status, 200);

      const specialtyResponse = await request('/api/admin/especialidades', adminToken, 'POST', {
        nombreEspecialidad: 'Boxeo',
        descripcion: 'Técnica y acondicionamiento de boxeo.'
      });
      assert.equal(specialtyResponse.status, 201);
      let specialty = await specialtyResponse.json();

      const updateSpecialty = await request(
        `/api/admin/especialidades/${specialty.idEspecialidad}`,
        adminToken,
        'PUT',
        {
          nombreEspecialidad: 'Boxeo y defensa',
          descripcion: 'Técnica y acondicionamiento de boxeo y defensa personal.'
        }
      );
      assert.equal(updateSpecialty.status, 200);
      const specialties = await request('/api/admin/especialidades', adminToken);
      specialty = (await specialties.json()).find((item) => item.idEspecialidad === specialty.idEspecialidad);
      assert.equal(specialty.nombreEspecialidad, 'Boxeo y defensa');

      const certification = await request('/api/admin/certificaciones', adminToken, 'POST', {
        cedulaEntrenador: '18452310',
        idEspecialidad: specialty.idEspecialidad,
        nivelCertificacion: 'AVANZADO',
        fechaCertificacion: '2024-01-15'
      });
      assert.equal(certification.status, 201);

      const overlap = await request('/api/admin/horarios', adminToken, 'POST', {
        cedulaEntrenador: '18452310',
        idEspecialidad: 1,
        diaSemana: 'LUNES',
        horaInicio: '08:00',
        horaFin: '09:00',
        zonaGimnasio: 'Área de Pesas',
        cupoMaximo: 8,
        estadoHorario: 'DISPONIBLE'
      });
      assert.equal(overlap.status, 409);

      const schedule = await request('/api/admin/horarios', adminToken, 'POST', {
        cedulaEntrenador: '18452310',
        idEspecialidad: specialty.idEspecialidad,
        diaSemana: 'LUNES',
        horaInicio: '09:00',
        horaFin: '10:00',
        zonaGimnasio: 'Salón de Boxeo',
        cupoMaximo: 4,
        estadoHorario: 'DISPONIBLE'
      });
      assert.equal(schedule.status, 201);

      const contract = await request('/api/admin/suscripciones', adminToken, 'POST', {
        cedulaSocio: '28123456',
        idPlan: 3,
        metodoPago: 'EFECTIVO',
        descuento: 0,
        impuesto: 0,
        renovacionAutomatica: false
      });
      assert.equal(contract.status, 201);

      const assignment = await request('/api/admin/asignaciones', adminToken, 'POST', {
        cedulaSocio: '28123456',
        idHorario: 1,
        observaciones: 'Enfoque en técnica inicial.'
      });
      assert.equal(assignment.status, 201);
      const { idAsignacion } = await assignment.json();

      const duplicateActiveAssignment = await request('/api/admin/asignaciones', adminToken, 'POST', {
        cedulaSocio: '28123456',
        idHorario: 1,
        observaciones: 'Intento duplicado mientras la sesión sigue activa.'
      });
      assert.equal(duplicateActiveAssignment.status, 409);

      const trainerResponse = await request('/api/portal/entrenador', tokens['carlos.trainer']);
      assert.equal(trainerResponse.status, 200);
      const trainerPortal = await trainerResponse.json();
      assert.equal(trainerPortal.sesiones.length, 1);
      assert.equal(trainerPortal.sesiones[0].cedulaEnmascarada, '***3456');
      assert.equal(JSON.stringify(trainerPortal).includes('28123456'), false);

      const updateSession = await request(
        `/api/portal/entrenador/sesiones/${idAsignacion}`,
        tokens['carlos.trainer'],
        'PUT',
        { estadoAsignacion: 'COMPLETADA', observaciones: 'Sesión completada.' }
      );
      assert.equal(updateSession.status, 200);

      const reassignment = await request('/api/admin/asignaciones', adminToken, 'POST', {
        cedulaSocio: '28123456',
        idHorario: 1,
        observaciones: 'Nueva actividad después de completar la anterior.'
      });
      assert.equal(reassignment.status, 201);

      const memberPortal = await request('/api/portal/socio', tokens['andrea.gomez']);
      assert.equal(memberPortal.status, 200);
      const memberData = await memberPortal.json();
      assert.equal(memberData.perfil.cedula, 28123456);
      assert.equal(memberData.suscripciones.length, 1);
      const subscriptionId = memberData.suscripciones[0].idSuscripcion;
      assert.deepEqual(
        memberData.entrenadores.map((item) => item.estadoAsignacion),
        ['COMPLETADA', 'ACTIVA']
      );

      await assert.rejects(
        () => auth.store.cancelMemberSubscription(99999999, subscriptionId),
        (error) => error.statusCode === 404
      );
      assert.equal(
        auth.store.suscripciones.find((item) => item.idSuscripcion === subscriptionId).estadoSuscripcion,
        'ACTIVA'
      );

      const forbiddenCancellation = await request(
        `/api/portal/socio/suscripciones/${subscriptionId}`,
        tokens['carlos.trainer'],
        'DELETE'
      );
      assert.equal(forbiddenCancellation.status, 403);

      const cancelSubscription = await request(
        `/api/portal/socio/suscripciones/${subscriptionId}`,
        tokens['andrea.gomez'],
        'DELETE'
      );
      assert.equal(cancelSubscription.status, 200);
      assert.equal(
        auth.store.suscripciones.find((item) => item.idSuscripcion === subscriptionId).estadoSuscripcion,
        'CANCELADA'
      );

      const memberAfterCancellation = await request('/api/portal/socio', tokens['andrea.gomez']);
      const memberAfterCancellationData = await memberAfterCancellation.json();
      assert.deepEqual(memberAfterCancellationData.suscripciones, []);
      assert.equal(memberAfterCancellationData.pagos.length, 1);

      const adminSubscriptionsAfterCancellation = await request('/api/admin/suscripciones', adminToken);
      const adminSubscriptions = await adminSubscriptionsAfterCancellation.json();
      assert.equal(adminSubscriptions.some((item) => item.idSuscripcion === subscriptionId), false);

      const repeatedCancellation = await request(
        `/api/portal/socio/suscripciones/${subscriptionId}`,
        tokens['andrea.gomez'],
        'DELETE'
      );
      assert.equal(repeatedCancellation.status, 409);

      const secondContract = await request('/api/admin/suscripciones', adminToken, 'POST', {
        cedulaSocio: '28123456',
        idPlan: 3,
        metodoPago: 'EFECTIVO',
        descuento: 0,
        impuesto: 0,
        renovacionAutomatica: false
      });
      assert.equal(secondContract.status, 201);
      const adminCancelledSubscriptionId = (await secondContract.json()).idSuscripcion;
      const forbiddenAdminCancellation = await request(
        `/api/admin/suscripciones/${adminCancelledSubscriptionId}`,
        tokens['andrea.gomez'],
        'DELETE'
      );
      assert.equal(forbiddenAdminCancellation.status, 403);

      const adminCancellation = await request(
        `/api/admin/suscripciones/${adminCancelledSubscriptionId}`,
        adminToken,
        'DELETE'
      );
      assert.equal(adminCancellation.status, 200);
      assert.equal(
        auth.store.suscripciones.find((item) => item.idSuscripcion === adminCancelledSubscriptionId)
          .estadoSuscripcion,
        'CANCELADA'
      );
      const adminSubscriptionList = await request('/api/admin/suscripciones', adminToken);
      assert.equal(
        (await adminSubscriptionList.json())
          .some((item) => item.idSuscripcion === adminCancelledSubscriptionId),
        false
      );

      const forbiddenTrainerView = await request('/api/portal/entrenador', tokens['andrea.gomez']);
      assert.equal(forbiddenTrainerView.status, 403);
      const forbiddenAdminView = await request('/api/admin/analitica', tokens['andrea.gomez']);
      assert.equal(forbiddenAdminView.status, 403);

      for (const path of ['/api/admin/analitica', '/api/admin/auditoria', '/api/admin/alertas']) {
        const response = await request(path, adminToken);
        assert.equal(response.status, 200);
      }
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
