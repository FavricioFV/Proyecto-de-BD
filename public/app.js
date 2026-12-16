const tabs = document.querySelectorAll('.tab');
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const feedback = document.getElementById('feedback');
const authCard = document.getElementById('auth-card');
const sessionCard = document.getElementById('session-card');
const adminPanel = document.getElementById('admin-panel');
const adminFeedback = document.getElementById('admin-feedback');
const adminPeopleList = document.getElementById('admin-people-list');
const adminEmptyList = document.getElementById('admin-empty-list');
const adminSubscriptionsList = document.getElementById('admin-subscriptions-list');
const adminEmptySubscriptions = document.getElementById('admin-empty-subscriptions');
const adminAttendanceList = document.getElementById('admin-attendance-list');
const adminEmptyAttendance = document.getElementById('admin-empty-attendance');
const adminPeakHoursList = document.getElementById('admin-peak-hours-list');
const adminEmptyPeakHours = document.getElementById('admin-empty-peak-hours');
const adminPersonForm = document.getElementById('admin-person-form');
const adminSubscriptionForm = document.getElementById('admin-subscription-form');
const subscriptionMemberSelect = document.getElementById('subscription-member');
const subscriptionPlanSelect = document.getElementById('subscription-plan');
const subscriptionChangePanel = document.getElementById('subscription-change-panel');
const subscriptionChangeMode = document.getElementById('subscription-change-mode');
const subscriptionChangePreview = document.getElementById('subscription-change-preview');
const adminAttendanceForm = document.getElementById('admin-attendance-form');
const adminStateSelect = document.getElementById('admin-estado');

const regCedulaInput = document.getElementById('reg-cedula');
const btnVerifyCedula = document.getElementById('btn-verify-cedula');
const cedulaResult = document.getElementById('cedula-result');
const credentialsFieldset = document.getElementById('credentials-fieldset');
const regEmailInput = document.getElementById('reg-email');

const EMAIL_PATTERN = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const PHONE_PATTERN = /^\d{4}-\d{7}$/;

let verifiedCedula = null;
let sessionToken = null;
let adminPeople = [];
let adminPlans = [];
let adminSubscriptions = [];
let adminAttendance = [];
let adminPeakHours = [];
let adminSpecialties = [];
let adminCertifications = [];
let adminSchedules = [];
let adminAssignments = [];
let adminAnalytics = {};
let adminAudit = [];
let adminAlerts = [];
let editingCedula = null;
let adminFormRole = 'SOCIO';
let selectedCancellationSubscription = null;

function showFeedback(message, isError = false) {
  feedback.textContent = message;
  feedback.className = `feedback ${isError ? 'err' : 'ok'}`;
}

function clearFeedback() {
  feedback.className = 'feedback hidden';
  feedback.textContent = '';
}

function showAdminFeedback(message, isError = false) {
  adminFeedback.textContent = message;
  adminFeedback.className = `feedback ${isError ? 'err' : 'ok'}`;
}

function clearAdminFeedback() {
  adminFeedback.className = 'feedback hidden';
  adminFeedback.textContent = '';
}

function showFieldValidation(input, feedbackElement, message) {
  input.setCustomValidity(message);
  input.setAttribute('aria-invalid', String(Boolean(message)));
  feedbackElement.textContent = message;
  feedbackElement.classList.toggle('hidden', !message);
}

function setupEmailValidation(inputId, feedbackId, { required = false, maxLength = 100 } = {}) {
  const input = document.getElementById(inputId);
  const feedbackElement = document.getElementById(feedbackId);
  const validate = () => {
    const email = input.value.trim();
    let message = '';
    if (!email && required) {
      message = 'El correo electrónico es obligatorio.';
    } else if (email && email.length > maxLength) {
      message = `El correo no puede superar ${maxLength} caracteres.`;
    } else if (email && !EMAIL_PATTERN.test(email)) {
      message = 'Ingresa un correo válido, por ejemplo nombre@dominio.com.';
    }
    showFieldValidation(input, feedbackElement, message);
  };

  input.addEventListener('input', validate);
  input.addEventListener('blur', validate);
  input.addEventListener('invalid', validate);
  input.form.addEventListener('reset', () => showFieldValidation(input, feedbackElement, ''));
}

function setupPhoneValidation(inputId, feedbackId) {
  const input = document.getElementById(inputId);
  const feedbackElement = document.getElementById(feedbackId);
  const validate = () => {
    const phone = input.value.trim();
    const message = !phone
      ? 'El teléfono es obligatorio.'
      : PHONE_PATTERN.test(phone)
        ? ''
        : 'Ingresa 11 dígitos, por ejemplo 0414-1234567.';
    showFieldValidation(input, feedbackElement, message);
  };

  input.addEventListener('input', () => {
    const cursor = input.selectionStart ?? input.value.length;
    const digitsBeforeCursor = input.value.slice(0, cursor).replace(/\D/g, '').length;
    const digits = input.value.replace(/\D/g, '').slice(0, 11);
    input.value = digits.length > 4 ? `${digits.slice(0, 4)}-${digits.slice(4)}` : digits;
    const formattedCursor = Math.min(
      digitsBeforeCursor + (digitsBeforeCursor > 4 ? 1 : 0),
      input.value.length
    );
    input.setSelectionRange(formattedCursor, formattedCursor);
    validate();
  });
  input.addEventListener('blur', validate);
  input.addEventListener('invalid', validate);
  input.form.addEventListener('reset', () => showFieldValidation(input, feedbackElement, ''));
}

setupEmailValidation('reg-email', 'reg-email-feedback', { required: true });
setupEmailValidation('admin-correo', 'admin-correo-feedback', { required: false });
setupPhoneValidation('admin-telefono', 'admin-telefono-feedback');
setupPhoneValidation('admin-contacto-telefono', 'admin-contacto-telefono-feedback');

function switchTab(target) {
  clearFeedback();
  tabs.forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === target));
  loginForm.classList.toggle('hidden', target !== 'login');
  registerForm.classList.toggle('hidden', target !== 'register');
}

tabs.forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

async function apiPost(url, payload) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Error en la solicitud.');
  return data;
}

async function adminRequest(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: `Bearer ${sessionToken}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {})
    }
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'No se pudo completar la operación.');
  return data;
}

function resetVerification() {
  verifiedCedula = null;
  credentialsFieldset.disabled = true;
  cedulaResult.className = 'verify-box hidden';
  cedulaResult.textContent = '';
}

regCedulaInput.addEventListener('input', resetVerification);

btnVerifyCedula.addEventListener('click', async () => {
  clearFeedback();
  resetVerification();

  try {
    const data = await apiPost('/api/auth/verificar-cedula', { cedula: regCedulaInput.value });
    if (data.asociado && !data.yaRegistrado) {
      verifiedCedula = regCedulaInput.value.trim();
      credentialsFieldset.disabled = false;
      if (data.correoSugerido) regEmailInput.value = data.correoSugerido;
      cedulaResult.textContent = `${data.nombreCompleto} — Rol asignado: ${data.rol}. ${data.mensaje}`;
      cedulaResult.className = 'verify-box ok';
    } else {
      cedulaResult.textContent = data.mensaje;
      cedulaResult.className = 'verify-box err';
    }
  } catch (err) {
    showFeedback(err.message, true);
  }
});

registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearFeedback();

  if (!verifiedCedula) {
    showFeedback('Primero verifica tu cédula en el Paso 1.', true);
    return;
  }

  try {
    const data = await apiPost('/api/auth/registro', {
      cedula: verifiedCedula,
      nombreUsuario: document.getElementById('reg-username').value,
      correo: regEmailInput.value,
      password: document.getElementById('reg-password').value,
      confirmPassword: document.getElementById('reg-confirm').value
    });

    registerForm.reset();
    resetVerification();
    switchTab('login');
    showFeedback(`${data.mensaje} Ya puedes iniciar sesión.`);
  } catch (err) {
    showFeedback(err.message, true);
  }
});

function renderSession(sessionData) {
  const { usuario, vistaAnsi } = sessionData;
  document.getElementById('session-role-badge').textContent = `ROL: ${usuario.rol}`;
  document.getElementById('session-title').textContent = vistaAnsi.titulo;
  document.getElementById('session-user-meta').textContent =
    `${usuario.nombreCompleto} (${usuario.nombreUsuario}) · Cédula ${usuario.cedulaAsociada}`;
  document.getElementById('session-desc').textContent = vistaAnsi.descripcion;

  const list = document.getElementById('session-modules');
  list.replaceChildren(
    ...vistaAnsi.modulos.map((mod) => {
      const li = document.createElement('li');
      li.textContent = mod;
      return li;
    })
  );

  authCard.classList.add('hidden');
  sessionCard.classList.remove('hidden');
  document.body.classList.add('session-active');
  const isAdministrator = usuario.rol === 'ADMINISTRADOR';
  const isMember = usuario.rol === 'SOCIO';
  const isTrainer = usuario.rol === 'ENTRENADOR';
  sessionCard.classList.toggle('has-admin-sidebar', isAdministrator);
  document.getElementById('admin-sidebar').classList.toggle('hidden', !isAdministrator);
  document.getElementById('session-modules-box').classList.add('hidden');
  adminPanel.classList.toggle('hidden', !isAdministrator);
  document.getElementById('member-portal').classList.toggle('hidden', !isMember);
  document.getElementById('trainer-portal').classList.toggle('hidden', !isTrainer);
  for (const id of ['member-feedback', 'trainer-feedback']) {
    const element = document.getElementById(id);
    element.className = 'feedback hidden';
    element.textContent = '';
  }
  if (isAdministrator) {
    clearAdminFeedback();
    Promise.all([
      loadAdminPeople(),
      loadAdminSubscriptionData(),
      loadAdminAttendanceData(),
      loadAdminStaffData(),
      loadAdminSchedules(),
      loadAdminAssignments(),
      loadAdminReports()
    ])
      .catch((err) => showAdminFeedback(err.message, true));
  } else if (isMember) {
    loadMemberPortal().catch((err) => showRoleFeedback('member-feedback', err.message));
  } else if (isTrainer) {
    loadTrainerPortal().catch((err) => showRoleFeedback('trainer-feedback', err.message));
  } else {
    adminPersonForm.classList.add('hidden');
  }
}

function showRoleFeedback(id, message, isError = true) {
  const element = document.getElementById(id);
  element.textContent = message;
  element.className = `feedback ${isError ? 'err' : 'ok'}`;
}

function showCancellationFeedback(message = '') {
  const element = document.getElementById('cancellation-feedback');
  element.textContent = message;
  element.className = message ? 'feedback err' : 'feedback hidden';
}

function updateAdminFormFields() {
  const isTrainer = adminFormRole === 'ENTRENADOR';
  document.getElementById('admin-gender-field').classList.toggle('hidden', isTrainer);
  document.getElementById('admin-address-field').classList.toggle('hidden', isTrainer);
  document.getElementById('admin-hire-date-field').classList.toggle('hidden', !isTrainer);

  const states = isTrainer
    ? [['ACTIVO', 'Activo'], ['INACTIVO', 'Inactivo'], ['LICENCIA', 'En licencia']]
    : [['ACTIVO', 'Activo'], ['INACTIVO', 'Inactivo'], ['SUSPENDIDO', 'Suspendido']];
  adminStateSelect.replaceChildren(
    ...states.map(([value, label]) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      return option;
    })
  );
}

function setAdminForm(person = null, role = 'SOCIO') {
  editingCedula = person?.cedula ?? null;
  adminFormRole = person?.rol || role;
  adminPersonForm.reset();
  updateAdminFormFields();

  document.getElementById('admin-form-title').textContent =
    person ? `Editar ${person.rol === 'SOCIO' ? 'socio' : 'entrenador'}` : `Nueva ficha de ${role === 'SOCIO' ? 'socio' : 'entrenador'}`;
  document.getElementById('admin-save-person').textContent = person ? 'Guardar cambios' : 'Guardar ficha';
  document.getElementById('admin-cedula').readOnly = Boolean(person);

  if (person) {
    document.getElementById('admin-cedula').value = person.cedula;
    document.getElementById('admin-nombre').value = person.nombre;
    document.getElementById('admin-apellido').value = person.apellido;
    document.getElementById('admin-telefono').value = person.telefono;
    document.getElementById('admin-correo').value = person.correo || '';
    document.getElementById('admin-fecha-nacimiento').value = person.fechaNacimiento;
    document.getElementById('admin-genero').value = person.genero || 'Otro';
    document.getElementById('admin-direccion').value = person.direccion || '';
    document.getElementById('admin-fecha-contratacion').value = person.fechaContratacion || '';
    adminStateSelect.value = person.estado;
    document.getElementById('admin-contacto-nombre').value = person.contacto?.nombre || '';
    document.getElementById('admin-contacto-apellido').value = person.contacto?.apellido || '';
    document.getElementById('admin-contacto-telefono').value = person.contacto?.telefono || '';
    document.getElementById('admin-contacto-parentesco').value = person.contacto?.parentesco || '';
  }

  adminPersonForm.classList.remove('hidden');
  adminPersonForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
  document.getElementById(person ? 'admin-nombre' : 'admin-cedula').focus({ preventScroll: true });
}

function renderAdminPeople() {
  const roleFilter = document.getElementById('admin-role-filter').value;
  const search = document.getElementById('admin-search').value.trim().toLowerCase();
  const visiblePeople = adminPeople.filter((person) => {
    const matchesRole = roleFilter === 'TODOS' || person.rol === roleFilter;
    const matchesSearch = [
      person.nombre,
      person.apellido,
      person.cedula,
      person.correo
    ].some((value) => String(value || '').toLowerCase().includes(search));
    return matchesRole && matchesSearch;
  });

  adminPeopleList.replaceChildren(...visiblePeople.map((person) => {
    const row = document.createElement('tr');
    const nameCell = document.createElement('td');
    const name = document.createElement('span');
    name.className = 'person-name';
    name.textContent = `${person.nombre} ${person.apellido}`;
    nameCell.append(name);

    const idCell = document.createElement('td');
    idCell.textContent = person.cedula;

    const roleCell = document.createElement('td');
    roleCell.textContent = person.rol === 'SOCIO' ? 'Socio' : 'Entrenador';

    const contactCell = document.createElement('td');
    const contactText = document.createElement('span');
    contactText.className = 'person-contact';
    contactText.textContent = [person.telefono, person.correo].filter(Boolean).join(' · ');
    contactCell.append(contactText);

    const stateCell = document.createElement('td');
    const status = document.createElement('span');
    status.className = `status-pill ${person.estado}`;
    status.textContent = person.estado;
    stateCell.append(status);

    const actionCell = document.createElement('td');
    const editButton = document.createElement('button');
    editButton.type = 'button';
    editButton.className = 'btn secondary admin-edit-person';
    editButton.dataset.cedula = person.cedula;
    editButton.textContent = 'Editar';
    actionCell.append(editButton);

    row.append(nameCell, idCell, roleCell, contactCell, stateCell, actionCell);
    return row;
  }));
  adminEmptyList.classList.toggle('hidden', visiblePeople.length > 0);
}

async function loadAdminPeople() {
  adminPeople = await adminRequest('/api/admin/personas');
  renderAdminPeople();
  renderAdminPlanSelections();
}

function renderAdminPlanSelections() {
  const memberSelect = document.getElementById('subscription-member');
  const attendanceMemberSelect = document.getElementById('attendance-member');
  const assignmentMemberSelect = document.getElementById('admin-assignment-member');
  const assignmentScheduleSelect = document.getElementById('admin-assignment-schedule');
  const planSelect = document.getElementById('subscription-plan');
  const activeMembers = adminPeople.filter((person) => person.rol === 'SOCIO' && person.estado === 'ACTIVO');
  const activeTrainers = adminPeople.filter((person) => person.rol === 'ENTRENADOR' && person.estado === 'ACTIVO');
  const activePlans = adminPlans.filter((plan) => plan.estadoPlan === 'ACTIVO');
  const availableSchedules = adminSchedules.filter((schedule) =>
    schedule.estadoHorario === 'DISPONIBLE' && schedule.cuposOcupados < schedule.cupoMaximo
  );

  memberSelect.replaceChildren(new Option('Selecciona un socio', ''));
  attendanceMemberSelect.replaceChildren(new Option('Selecciona un socio', ''));
  assignmentMemberSelect.replaceChildren(new Option('Selecciona un socio', ''));
  for (const member of activeMembers) {
    const label = `${member.nombre} ${member.apellido} — ${member.cedula}`;
    memberSelect.add(new Option(label, member.cedula));
    attendanceMemberSelect.add(new Option(label, member.cedula));
    assignmentMemberSelect.add(new Option(label, member.cedula));
  }
  planSelect.replaceChildren(new Option('Selecciona un plan', ''));
  for (const plan of activePlans) {
    const coachNote = plan.incluyeEntrenador ? ' · incluye entrenador' : '';
    planSelect.add(new Option(
      `${plan.nombrePlan} · ${plan.duracionDias} días · ${Number(plan.precio).toFixed(2)}${coachNote}`,
      plan.idPlan
    ));
  }
  assignmentScheduleSelect.replaceChildren(new Option('Selecciona un horario con cupo', ''));
  for (const schedule of availableSchedules) {
    assignmentScheduleSelect.add(new Option(
      `${schedule.entrenador} · ${schedule.nombreEspecialidad} · ${schedule.diaSemana} ${schedule.horaInicio}-${schedule.horaFin} · ${schedule.cuposOcupados}/${schedule.cupoMaximo}`,
      schedule.idHorario
    ));
  }
  for (const selectId of ['admin-cert-trainer', 'admin-schedule-trainer']) {
    const select = document.getElementById(selectId);
    select.replaceChildren(new Option('Selecciona un entrenador', ''));
    for (const trainer of activeTrainers) {
      select.add(new Option(`${trainer.nombre} ${trainer.apellido}`, trainer.cedula));
    }
    select.disabled = activeTrainers.length === 0;
  }
  for (const selectId of ['admin-cert-specialty', 'admin-schedule-specialty']) {
    const select = document.getElementById(selectId);
    select.replaceChildren(new Option('Selecciona una especialidad', ''));
    for (const specialty of adminSpecialties) {
      select.add(new Option(specialty.nombreEspecialidad, specialty.idEspecialidad));
    }
    select.disabled = adminSpecialties.length === 0;
  }
  memberSelect.disabled = activeMembers.length === 0;
  attendanceMemberSelect.disabled = activeMembers.length === 0;
  assignmentMemberSelect.disabled = activeMembers.length === 0;
  assignmentScheduleSelect.disabled = availableSchedules.length === 0;
  document.getElementById('admin-create-assignment').disabled =
    activeMembers.length === 0 || availableSchedules.length === 0;
  document.getElementById('admin-certification-form').querySelector('button[type="submit"]').disabled =
    activeTrainers.length === 0 || adminSpecialties.length === 0;
  document.getElementById('admin-save-schedule').disabled =
    activeTrainers.length === 0 || adminSpecialties.length === 0;
  planSelect.disabled = activePlans.length === 0;
  document.getElementById('admin-create-subscription').disabled =
    activeMembers.length === 0 || activePlans.length === 0;
  updateAdminSubscriptionChangePreview();
}

function getSubscriptionChangeEstimate() {
  const memberCedula = subscriptionMemberSelect.value;
  const today = new Date().toISOString().slice(0, 10);
  const dateOrdinal = (date) => {
    const match = String(date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86400000 : null;
  };
  const todayOrdinal = dateOrdinal(today);
  const activeSubscriptions = adminSubscriptions.filter((item) =>
    String(item.cedulaSocio) === memberCedula
    && item.estadoSuscripcion === 'ACTIVA'
    && dateOrdinal(item.fechaFin) >= todayOrdinal
  );
  const creditoDisponible = Number(activeSubscriptions.reduce((total, item) => {
    const inicio = dateOrdinal(item.fechaInicio);
    const fin = dateOrdinal(item.fechaFin);
    if (inicio === null || fin === null || fin <= inicio) return total;
    const diasPeriodo = fin - inicio;
    const diasRestantes = Math.max(0, fin - Math.max(inicio, todayOrdinal));
    const montoPagado = Number(item.montoPagadoCompletado ?? item.montoTotal) || 0;
    return total + Math.round((montoPagado * diasRestantes / diasPeriodo + Number.EPSILON) * 100) / 100;
  }, 0).toFixed(2));
  const selectedPlan = adminPlans.find((item) => String(item.idPlan) === subscriptionPlanSelect.value);
  const descuento = Number(document.getElementById('subscription-discount').value) || 0;
  const impuesto = Number(document.getElementById('subscription-tax').value) || 0;
  const creditoMaximo = selectedPlan
    ? Math.max(0, Number((Number(selectedPlan.precio) + impuesto - descuento - 0.01).toFixed(2)))
    : creditoDisponible;
  const creditoAplicado = Number(Math.min(creditoDisponible, creditoMaximo).toFixed(2));

  return { activeSubscriptions, creditoDisponible, creditoAplicado };
}

function updateAdminSubscriptionChangePreview() {
  const { activeSubscriptions, creditoDisponible, creditoAplicado } = getSubscriptionChangeEstimate();
  const hasMember = Boolean(subscriptionMemberSelect.value);
  subscriptionChangePanel.classList.toggle('hidden', !hasMember || activeSubscriptions.length === 0);
  if (!hasMember || activeSubscriptions.length === 0) {
    subscriptionChangePreview.textContent = '';
    subscriptionChangeMode.value = 'RENOVAR';
    return;
  }

  const vencimientos = activeSubscriptions
    .map((item) => formatDisplayDate(item.fechaFin))
    .join(', ');
  const sobrante = creditoDisponible - creditoAplicado;
  subscriptionChangePreview.textContent =
    `Vigencia(s) actual(es) o programada(s) hasta: ${vencimientos}. `
    + `Crédito estimado por días no usados: ${creditoDisponible.toFixed(2)}. `
    + (subscriptionPlanSelect.value
      ? `Se aplicarán ${creditoAplicado.toFixed(2)} a esta factura.`
      : 'Selecciona el nuevo plan para calcular cuánto crédito se aplicará.')
    + (sobrante > 0 ? ` El excedente de ${sobrante.toFixed(2)} no genera saldo ni devolución.` : '');
}

function createAttendanceDateTime(value) {
  const date = new Date(value.includes('T') ? value : value.replace(' ', 'T'));
  const timeElement = document.createElement('time');
  timeElement.dateTime = value.includes('T') ? value : value.replace(' ', 'T');

  if (Number.isNaN(date.getTime())) {
    timeElement.textContent = value;
    return timeElement;
  }

  const dateElement = document.createElement('span');
  dateElement.className = 'attendance-date';
  dateElement.textContent = new Intl.DateTimeFormat('es-VE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(date);

  const clockElement = document.createElement('span');
  clockElement.className = 'attendance-time';
  clockElement.textContent = new Intl.DateTimeFormat('es-VE', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(date);

  timeElement.className = 'attendance-datetime';
  timeElement.append(dateElement, clockElement);
  return timeElement;
}

function renderAdminAttendance() {
  adminAttendanceList.replaceChildren(...adminAttendance.map((attendance) => {
    const row = document.createElement('tr');
    const cells = [
      `${attendance.nombreSocio} · ${attendance.cedulaSocio}`,
      attendance.fechaHoraEntrada,
      attendance.fechaHoraSalida || 'En curso',
      attendance.metodoAcceso
    ];
    for (const [index, value] of cells.entries()) {
      const cell = document.createElement('td');
      if ((index === 1 || index === 2) && value !== 'En curso') {
        cell.append(createAttendanceDateTime(value));
      } else {
        cell.textContent = value;
      }
      if (index === 2 && !attendance.fechaHoraSalida) {
        const status = document.createElement('span');
        status.className = 'status-pill OPEN';
        status.textContent = 'En curso';
        cell.replaceChildren(status);
      }
      row.append(cell);
    }

    const statusCell = document.createElement('td');
    const status = document.createElement('span');
    status.className = `status-pill ${attendance.abierta ? 'OPEN' : 'CLOSED'}`;
    status.textContent = attendance.abierta ? 'Abierta' : 'Cerrada';
    statusCell.append(status);

    const actionCell = document.createElement('td');
    if (attendance.abierta) {
      const exitButton = document.createElement('button');
      exitButton.type = 'button';
      exitButton.className = 'btn secondary admin-register-exit';
      exitButton.dataset.cedula = attendance.cedulaSocio;
      exitButton.textContent = 'Registrar salida';
      actionCell.append(exitButton);
    } else {
      actionCell.textContent = '—';
    }
    row.append(statusCell, actionCell);
    return row;
  }));
  adminEmptyAttendance.classList.toggle('hidden', adminAttendance.length > 0);
}

function renderAdminPeakHours() {
  const dayNames = {
    sunday: 'Domingo',
    monday: 'Lunes',
    tuesday: 'Martes',
    wednesday: 'Miércoles',
    thursday: 'Jueves',
    friday: 'Viernes',
    saturday: 'Sábado'
  };
  adminPeakHoursList.replaceChildren(...adminPeakHours.map((peak) => {
    const row = document.createElement('tr');
    const rawDay = String(peak.diaSemana);
    const day = dayNames[rawDay.toLowerCase()] || rawDay;
    const hour = Number(peak.horaDelDia);
    const values = [
      day,
      `${String(hour).padStart(2, '0')}:00–${String(hour).padStart(2, '0')}:59`,
      peak.totalEntradas,
      peak.promedioMinutosEstancia === null || peak.promedioMinutosEstancia === undefined
        ? 'Sin visitas cerradas'
        : `${Number(peak.promedioMinutosEstancia).toFixed(1)} min`
    ];
    for (const value of values) {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    }
    return row;
  }));
  adminEmptyPeakHours.classList.toggle('hidden', adminPeakHours.length > 0);
}

function formatDisplayDate(value) {
  if (!value) return '—';
  const dateOnly = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnly) return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1]}`;
  const parsed = new Date(String(value).includes('T') ? value : String(value).replace(' ', 'T'));
  if (Number.isNaN(parsed.getTime())) return String(value);
  return new Intl.DateTimeFormat('es-VE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(parsed);
}

function appendTableCells(row, values) {
  for (const value of values) {
    const cell = document.createElement('td');
    cell.textContent = value === null || value === undefined || value === '' ? '—' : String(value);
    row.append(cell);
  }
}

function renderAdminCatalogPlans() {
  const tbody = document.getElementById('admin-catalog-plans-list');
  tbody.replaceChildren(...adminPlans.map((plan) => {
    const row = document.createElement('tr');
    appendTableCells(row, [
      plan.nombrePlan,
      plan.tipoPlan,
      `${plan.duracionDias} días`,
      Number(plan.precio).toFixed(2),
      plan.incluyeEntrenador ? 'Sí' : 'No',
      plan.maxVisitasDiarias,
      plan.estadoPlan
    ]);
    const actions = document.createElement('td');
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'btn secondary admin-edit-plan';
    edit.dataset.id = plan.idPlan;
    edit.textContent = 'Editar';
    actions.append(edit);
    row.append(actions);
    return row;
  }));
}

function renderAdminSpecialties() {
  const tbody = document.getElementById('admin-specialties-list');
  tbody.replaceChildren(...adminSpecialties.map((specialty) => {
    const row = document.createElement('tr');
    appendTableCells(row, [specialty.nombreEspecialidad, specialty.descripcion]);
    const actions = document.createElement('td');
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'btn secondary admin-edit-specialty';
    edit.dataset.id = specialty.idEspecialidad;
    edit.textContent = 'Editar';
    actions.append(edit);
    row.append(actions);
    return row;
  }));
  renderAdminPlanSelections();
}

function renderAdminCertifications() {
  const tbody = document.getElementById('admin-certifications-list');
  tbody.replaceChildren(...adminCertifications.map((certification) => {
    const row = document.createElement('tr');
    appendTableCells(row, [
      `${certification.entrenador} · ${certification.cedulaEntrenador}`,
      certification.nombreEspecialidad,
      certification.nivelCertificacion,
      formatDisplayDate(certification.fechaCertificacion)
    ]);
    return row;
  }));
}

function renderAdminSchedules() {
  const tbody = document.getElementById('admin-schedules-list');
  tbody.replaceChildren(...adminSchedules.map((schedule) => {
    const row = document.createElement('tr');
    appendTableCells(row, [
      `${schedule.entrenador} · ${schedule.cedulaEntrenador}`,
      schedule.nombreEspecialidad,
      schedule.diaSemana,
      `${schedule.horaInicio}–${schedule.horaFin}`,
      schedule.zonaGimnasio,
      `${schedule.cuposOcupados}/${schedule.cupoMaximo}`,
      schedule.estadoHorario
    ]);
    const actions = document.createElement('td');
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'btn secondary admin-edit-schedule';
    edit.dataset.id = schedule.idHorario;
    edit.textContent = 'Editar';
    actions.append(edit);
    row.append(actions);
    return row;
  }));
  renderAdminPlanSelections();
}

function renderAdminAssignments() {
  const tbody = document.getElementById('admin-assignments-list');
  tbody.replaceChildren(...adminAssignments.map((assignment) => {
    const row = document.createElement('tr');
    appendTableCells(row, [
      `${assignment.socio} · ${assignment.cedulaSocio}`,
      assignment.entrenador,
      assignment.nombreEspecialidad,
      `${assignment.diaSemana} ${assignment.horaInicio}–${assignment.horaFin}`,
      formatDisplayDate(assignment.fechaAsignacion),
      assignment.estadoAsignacion,
      assignment.observaciones
    ]);
    const actions = document.createElement('td');
    if (assignment.estadoAsignacion === 'ACTIVA') {
      for (const [status, label] of [['COMPLETADA', 'Completar'], ['CANCELADA', 'Cancelar']]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn secondary admin-update-assignment';
        button.dataset.id = assignment.idAsignacion;
        button.dataset.status = status;
        button.textContent = label;
        actions.append(button);
      }
    } else {
      actions.textContent = '—';
    }
    row.append(actions);
    return row;
  }));
  document.getElementById('admin-empty-assignments').classList.toggle('hidden', adminAssignments.length > 0);
}

function renderAdminAnalytics() {
  const plans = adminAnalytics.planes || [];
  document.getElementById('admin-report-plans').replaceChildren(...plans.map((plan) => {
    const row = document.createElement('tr');
    appendTableCells(row, [
      plan.nombrePlan,
      plan.totalSuscripciones,
      plan.suscripcionesActivas,
      plan.suscripcionesVencidas,
      Number(plan.ingresosTotales).toFixed(2)
    ]);
    return row;
  }));

  const revenues = adminAnalytics.ingresosMensuales || [];
  document.getElementById('admin-report-revenue').replaceChildren(...revenues.map((revenue) => {
    const row = document.createElement('tr');
    appendTableCells(row, [
      revenue.periodo,
      revenue.tipoPago,
      revenue.metodoPago,
      revenue.cantidadPagos,
      Number(revenue.totalRecaudado).toFixed(2)
    ]);
    return row;
  }));

  const subscriptions = adminAnalytics.estadosSuscripcion || [];
  document.getElementById('admin-report-subscriptions').replaceChildren(...subscriptions.map((subscription) => {
    const row = document.createElement('tr');
    appendTableCells(row, [
      `${subscription.nombreCompleto} · ${subscription.cedulaSocio}`,
      subscription.nombrePlan,
      formatDisplayDate(subscription.fechaFin),
      subscription.diasRestantes,
      subscription.estadoOperativo
    ]);
    return row;
  }));

  const members = adminAnalytics.sociosActivos || [];
  document.getElementById('admin-report-members').replaceChildren(...members.map((member) => {
    const row = document.createElement('tr');
    appendTableCells(row, [
      `${member.nombreCompleto} · ${member.cedulaSocio}`,
      member.nombrePlan,
      `${formatDisplayDate(member.fechaInicio)}–${formatDisplayDate(member.fechaFin)}`,
      member.visitasMesActual
    ]);
    return row;
  }));
}

function renderAdminAlerts() {
  const tbody = document.getElementById('admin-alerts-list');
  tbody.replaceChildren(...adminAlerts.map((alert) => {
    const row = document.createElement('tr');
    appendTableCells(row, [
      alert.prioridad,
      alert.tipoAlerta,
      formatDisplayDate(alert.fechaAlerta),
      alert.mensaje,
      alert.estadoAlerta
    ]);
    const actions = document.createElement('td');
    if (alert.estadoAlerta !== 'RESUELTA') {
      const nextState = alert.estadoAlerta === 'PENDIENTE' ? 'REVISADA' : 'RESUELTA';
      const update = document.createElement('button');
      update.type = 'button';
      update.className = 'btn secondary admin-update-alert';
      update.dataset.id = alert.idAlerta;
      update.dataset.status = nextState;
      update.textContent = nextState === 'REVISADA' ? 'Marcar revisada' : 'Resolver';
      actions.append(update);
    } else {
      actions.textContent = '—';
    }
    row.append(actions);
    return row;
  }));
  document.getElementById('admin-empty-alerts').classList.toggle('hidden', adminAlerts.length > 0);
}

function renderAdminAudit() {
  const tbody = document.getElementById('admin-audit-list');
  tbody.replaceChildren(...adminAudit.map((entry) => {
    const row = document.createElement('tr');
    const details = entry.datosNuevos === null || entry.datosNuevos === undefined
      ? '—'
      : JSON.stringify(entry.datosNuevos);
    appendTableCells(row, [
      formatDisplayDate(entry.fechaEvento),
      entry.tablaAfectada,
      entry.operacion,
      entry.idRegistro,
      entry.usuarioDB,
      details.length > 180 ? `${details.slice(0, 177)}...` : details
    ]);
    return row;
  }));
  document.getElementById('admin-empty-audit').classList.toggle('hidden', adminAudit.length > 0);
}

function renderAdminSubscriptions() {
  adminSubscriptionsList.replaceChildren(...adminSubscriptions.map((subscription) => {
    const row = document.createElement('tr');
    const cells = [
      `${subscription.nombreSocio} · ${subscription.cedulaSocio}`,
      subscription.nombrePlan,
      `${subscription.fechaInicio} — ${subscription.fechaFin}`,
      subscription.estadoSuscripcion,
      subscription.numeroFactura || '—',
      subscription.metodoPago || '—',
      subscription.montoTotal === null || subscription.montoTotal === undefined
        ? '—'
        : Number(subscription.montoTotal).toFixed(2)
    ];

    for (const [index, value] of cells.entries()) {
      const cell = document.createElement('td');
      if (index === 3) {
        const status = document.createElement('span');
        status.className = `status-pill ${subscription.estadoSuscripcion}`;
        status.textContent = value;
        cell.append(status);
      } else {
        cell.textContent = value;
      }
      row.append(cell);
    }
    const actions = document.createElement('td');
    if (subscription.estadoSuscripcion === 'ACTIVA') {
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'btn secondary admin-cancel-subscription';
      cancel.textContent = 'Cancelar suscripción';
      cancel.dataset.id = subscription.idSuscripcion;
      cancel.dataset.plan = subscription.nombrePlan;
      cancel.dataset.member = subscription.nombreSocio;
      actions.append(cancel);
    } else {
      actions.textContent = '—';
    }
    row.append(actions);
    return row;
  }));
  adminEmptySubscriptions.classList.toggle('hidden', adminSubscriptions.length > 0);
}

async function loadAdminSubscriptionData() {
  const [plans, subscriptions] = await Promise.all([
    adminRequest('/api/admin/planes'),
    adminRequest('/api/admin/suscripciones')
  ]);
  adminPlans = plans;
  adminSubscriptions = subscriptions;
  renderAdminCatalogPlans();
  renderAdminPlanSelections();
  renderAdminSubscriptions();
}

subscriptionMemberSelect.addEventListener('change', () => {
  subscriptionChangeMode.value = 'RENOVAR';
  updateAdminSubscriptionChangePreview();
});
subscriptionPlanSelect.addEventListener('change', updateAdminSubscriptionChangePreview);
subscriptionChangeMode.addEventListener('change', updateAdminSubscriptionChangePreview);
document.getElementById('subscription-discount').addEventListener('input', updateAdminSubscriptionChangePreview);
document.getElementById('subscription-tax').addEventListener('input', updateAdminSubscriptionChangePreview);

async function loadAdminAttendanceData() {
  const [attendance, peakHours] = await Promise.all([
    adminRequest('/api/admin/asistencias'),
    adminRequest('/api/admin/horas-pico')
  ]);
  adminAttendance = attendance;
  adminPeakHours = peakHours;
  renderAdminAttendance();
  renderAdminPeakHours();
}

async function loadAdminStaffData() {
  const [specialties, certifications] = await Promise.all([
    adminRequest('/api/admin/especialidades'),
    adminRequest('/api/admin/certificaciones')
  ]);
  adminSpecialties = specialties;
  adminCertifications = certifications;
  renderAdminSpecialties();
  renderAdminCertifications();
  renderAdminPlanSelections();
}

async function loadAdminSchedules() {
  adminSchedules = await adminRequest('/api/admin/horarios');
  renderAdminSchedules();
}

async function loadAdminAssignments() {
  adminAssignments = await adminRequest('/api/admin/asignaciones');
  renderAdminAssignments();
}

async function loadAdminReports() {
  const [analytics, audit, alerts] = await Promise.all([
    adminRequest('/api/admin/analitica'),
    adminRequest('/api/admin/auditoria'),
    adminRequest('/api/admin/alertas')
  ]);
  adminAnalytics = analytics;
  adminAudit = audit;
  adminAlerts = alerts;
  renderAdminAnalytics();
  renderAdminAudit();
  renderAdminAlerts();
}

function renderPortalProfile(containerId, profile, fields) {
  const container = document.getElementById(containerId);
  if (!profile) {
    container.textContent = 'No se encontró el perfil asociado a esta cuenta.';
    return;
  }
  const list = document.createElement('dl');
  list.className = 'portal-profile';
  for (const [label, value] of fields) {
    const item = document.createElement('div');
    const term = document.createElement('dt');
    term.textContent = label;
    const description = document.createElement('dd');
    description.textContent = value === null || value === undefined || value === '' ? '—' : String(value);
    item.append(term, description);
    list.append(item);
  }
  container.replaceChildren(list);
}

async function loadMemberPortal() {
  const data = await adminRequest('/api/portal/socio');
  renderPortalProfile('member-profile', data.perfil, [
    ['Nombre', `${data.perfil?.nombre || ''} ${data.perfil?.apellido || ''}`.trim()],
    ['Cédula', data.perfil?.cedula],
    ['Teléfono', data.perfil?.telefono],
    ['Correo', data.perfil?.correo],
    ['Estado', data.perfil?.estado]
  ]);

  const subscriptions = data.suscripciones || [];
  document.getElementById('member-subscriptions').replaceChildren(...subscriptions.map((subscription) => {
    const remaining = subscription.diasRestantes ?? Math.floor(
      (Date.parse(`${subscription.fechaFin}T00:00:00Z`)
        - Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`))
      / 86400000
    );
    const row = document.createElement('tr');
    appendTableCells(row, [
      subscription.nombrePlan,
      `${formatDisplayDate(subscription.fechaInicio)}–${formatDisplayDate(subscription.fechaFin)}`,
      subscription.estadoSuscripcion,
      remaining
    ]);
    const actions = document.createElement('td');
    if (subscription.estadoSuscripcion === 'ACTIVA') {
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'btn secondary member-cancel-subscription';
      cancel.textContent = 'Cancelar suscripción';
      cancel.dataset.id = subscription.idSuscripcion;
      cancel.dataset.plan = subscription.nombrePlan;
      actions.append(cancel);
    } else {
      actions.textContent = '—';
    }
    row.append(actions);
    return row;
  }));
  document.getElementById('member-empty-subscriptions').classList.toggle('hidden', subscriptions.length > 0);

  const trainers = data.entrenadores || [];
  document.getElementById('member-trainers').replaceChildren(...trainers.map((trainer) => {
    const row = document.createElement('tr');
    appendTableCells(row, [
      trainer.nombreEntrenador,
      trainer.nombreEspecialidad,
      `${trainer.diaSemana} ${trainer.horaInicio}–${trainer.horaFin}`,
      trainer.estadoAsignacion
    ]);
    return row;
  }));
  document.getElementById('member-empty-trainers').classList.toggle('hidden', trainers.length > 0);

  const payments = data.pagos || [];
  document.getElementById('member-payments').replaceChildren(...payments.map((payment) => {
    const row = document.createElement('tr');
    appendTableCells(row, [
      payment.numeroFactura,
      payment.nombrePlan,
      formatDisplayDate(payment.fechaPago),
      Number(payment.montoTotal).toFixed(2),
      payment.estadoPago
    ]);
    return row;
  }));
  document.getElementById('member-empty-payments').classList.toggle('hidden', payments.length > 0);

  const attendance = data.asistencias || [];
  document.getElementById('member-attendance').replaceChildren(...attendance.map((visit) => {
    const row = document.createElement('tr');
    appendTableCells(row, [
      formatDisplayDate(visit.fechaHoraEntrada),
      visit.fechaHoraSalida ? formatDisplayDate(visit.fechaHoraSalida) : 'En curso',
      visit.minutosEstancia === null || visit.minutosEstancia === undefined ? '—' : `${visit.minutosEstancia} min`,
      visit.metodoAcceso
    ]);
    return row;
  }));
  document.getElementById('member-empty-attendance').classList.toggle('hidden', attendance.length > 0);
  document.getElementById('member-feedback').className = 'feedback hidden';
  document.getElementById('member-feedback').textContent = '';
}

async function loadTrainerPortal() {
  const data = await adminRequest('/api/portal/entrenador');
  renderPortalProfile('trainer-profile', data.perfil, [
    ['Nombre', `${data.perfil?.nombre || ''} ${data.perfil?.apellido || ''}`.trim()],
    ['Cédula', data.perfil?.cedula],
    ['Estado', data.perfil?.estado]
  ]);

  const specialties = data.especialidades || [];
  document.getElementById('trainer-specialties').replaceChildren(...specialties.map((specialty) => {
    const item = document.createElement('div');
    item.className = 'portal-list-item';
    item.textContent = `${specialty.nombreEspecialidad} · ${specialty.nivelCertificacion} · ${formatDisplayDate(specialty.fechaCertificacion)}`;
    return item;
  }));
  document.getElementById('trainer-empty-specialties').classList.toggle('hidden', specialties.length > 0);

  const schedules = data.horarios || [];
  document.getElementById('trainer-schedules').replaceChildren(...schedules.map((schedule) => {
    const row = document.createElement('tr');
    appendTableCells(row, [
      schedule.nombreEspecialidad,
      schedule.diaSemana,
      `${schedule.horaInicio}–${schedule.horaFin}`,
      schedule.zonaGimnasio,
      `${schedule.cuposOcupados}/${schedule.cupoMaximo} (${schedule.cuposDisponibles} disponibles)`,
      schedule.estadoHorario
    ]);
    return row;
  }));
  document.getElementById('trainer-empty-schedules').classList.toggle('hidden', schedules.length > 0);

  const sessions = data.sesiones || [];
  document.getElementById('trainer-sessions').replaceChildren(...sessions.map((session) => {
    const row = document.createElement('tr');
    appendTableCells(row, [
      `${session.nombreSocio} · ${session.cedulaEnmascarada}`,
      session.nombreEspecialidad,
      `${session.diaSemana} ${session.horaInicio}–${session.horaFin}`,
      session.estadoAsignacion,
      session.observaciones
    ]);
    const actions = document.createElement('td');
    const editor = document.createElement('div');
    editor.className = 'portal-session-edit';
    const state = document.createElement('select');
    state.className = 'trainer-session-state';
    for (const [value, label] of [['ACTIVA', 'Activa'], ['COMPLETADA', 'Completada'], ['CANCELADA', 'Cancelada']]) {
      state.add(new Option(label, value));
    }
    state.value = session.estadoAsignacion;
    state.disabled = session.estadoAsignacion !== 'ACTIVA';
    const notes = document.createElement('textarea');
    notes.className = 'trainer-session-notes';
    notes.maxLength = 200;
    notes.rows = 2;
    notes.value = session.observaciones || '';
    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'btn secondary trainer-save-session';
    save.dataset.id = session.idAsignacion;
    save.textContent = 'Guardar';
    save.disabled = session.estadoAsignacion !== 'ACTIVA';
    save.classList.add('hidden');
    state.dataset.savedValue = session.estadoAsignacion;
    notes.dataset.savedValue = session.observaciones || '';
    const updateSaveVisibility = () => {
      const hasChanges = state.value !== state.dataset.savedValue
        || notes.value !== notes.dataset.savedValue;
      save.classList.toggle('hidden', !hasChanges || state.disabled);
    };
    state.addEventListener('change', updateSaveVisibility);
    notes.addEventListener('input', updateSaveVisibility);
    editor.append(state, notes, save);
    actions.append(editor);
    row.append(actions);
    return row;
  }));
  document.getElementById('trainer-empty-sessions').classList.toggle('hidden', sessions.length > 0);
  document.getElementById('trainer-feedback').className = 'feedback hidden';
  document.getElementById('trainer-feedback').textContent = '';
}

document.getElementById('admin-add-member').addEventListener('click', () => {
  clearAdminFeedback();
  setAdminForm(null, 'SOCIO');
});

document.getElementById('admin-add-trainer').addEventListener('click', () => {
  clearAdminFeedback();
  setAdminForm(null, 'ENTRENADOR');
});

document.getElementById('admin-refresh').addEventListener('click', () => {
  clearAdminFeedback();
  Promise.all([
    loadAdminPeople(),
    loadAdminSubscriptionData(),
    loadAdminAttendanceData(),
    loadAdminStaffData(),
    loadAdminSchedules(),
    loadAdminAssignments(),
    loadAdminReports()
  ])
    .catch((err) => showAdminFeedback(err.message, true));
});

document.getElementById('admin-cancel-form').addEventListener('click', () => {
  adminPersonForm.reset();
  adminPersonForm.classList.add('hidden');
  adminFormRole = 'SOCIO';
  updateAdminFormFields();
  document.getElementById('admin-cedula').readOnly = false;
  editingCedula = null;
});

document.getElementById('admin-role-filter').addEventListener('change', renderAdminPeople);
document.getElementById('admin-search').addEventListener('input', renderAdminPeople);

adminPeopleList.addEventListener('click', (event) => {
  const button = event.target.closest('.admin-edit-person');
  if (!button) return;
  const person = adminPeople.find((item) => String(item.cedula) === button.dataset.cedula);
  if (person) setAdminForm(person);
});

adminPersonForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearAdminFeedback();
  const saveButton = document.getElementById('admin-save-person');
  saveButton.disabled = true;

  const person = {
    rol: adminFormRole,
    cedula: document.getElementById('admin-cedula').value,
    nombre: document.getElementById('admin-nombre').value,
    apellido: document.getElementById('admin-apellido').value,
    telefono: document.getElementById('admin-telefono').value,
    correo: document.getElementById('admin-correo').value,
    fechaNacimiento: document.getElementById('admin-fecha-nacimiento').value,
    genero: document.getElementById('admin-genero').value,
    direccion: document.getElementById('admin-direccion').value,
    fechaContratacion: document.getElementById('admin-fecha-contratacion').value,
    estado: adminStateSelect.value,
    contacto: {
      nombre: document.getElementById('admin-contacto-nombre').value,
      apellido: document.getElementById('admin-contacto-apellido').value,
      telefono: document.getElementById('admin-contacto-telefono').value,
      parentesco: document.getElementById('admin-contacto-parentesco').value
    }
  };

  try {
    const url = editingCedula
      ? `/api/admin/personas/${editingCedula}`
      : '/api/admin/personas';
    const result = await adminRequest(url, {
      method: editingCedula ? 'PUT' : 'POST',
      body: JSON.stringify(person)
    });
    adminPersonForm.reset();
    adminPersonForm.classList.add('hidden');
    adminFormRole = 'SOCIO';
    updateAdminFormFields();
    document.getElementById('admin-cedula').readOnly = false;
    editingCedula = null;
    await loadAdminPeople();
    showAdminFeedback(result.mensaje);
  } catch (err) {
    showAdminFeedback(err.message, true);
  } finally {
    saveButton.disabled = false;
  }
});

const adminPlanForm = document.getElementById('admin-plan-form');
adminPlanForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearAdminFeedback();
  const id = document.getElementById('admin-plan-id').value;
  const button = document.getElementById('admin-save-plan');
  button.disabled = true;
  const plan = {
    nombrePlan: document.getElementById('admin-plan-name').value,
    tipoPlan: document.getElementById('admin-plan-type').value,
    duracionDias: Number(document.getElementById('admin-plan-days').value),
    precio: Number(document.getElementById('admin-plan-price').value),
    maxVisitasDiarias: Number(document.getElementById('admin-plan-visits').value),
    estadoPlan: document.getElementById('admin-plan-status').value,
    incluyeEntrenador: document.getElementById('admin-plan-trainer').checked,
    descripcion: document.getElementById('admin-plan-description').value
  };
  try {
    const result = await adminRequest(id ? `/api/admin/planes/${id}` : '/api/admin/planes', {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(plan)
    });
    adminPlanForm.reset();
    document.getElementById('admin-plan-id').value = '';
    document.getElementById('admin-save-plan').textContent = 'Guardar plan';
    document.getElementById('admin-cancel-plan').classList.add('hidden');
    await Promise.all([loadAdminSubscriptionData(), loadAdminReports()]);
    showAdminFeedback(result.mensaje);
  } catch (err) {
    showAdminFeedback(err.message, true);
  } finally {
    button.disabled = false;
  }
});

document.getElementById('admin-catalog-plans-list').addEventListener('click', (event) => {
  const button = event.target.closest('.admin-edit-plan');
  if (!button) return;
  const plan = adminPlans.find((item) => String(item.idPlan) === button.dataset.id);
  if (!plan) return;
  document.getElementById('admin-plan-id').value = plan.idPlan;
  document.getElementById('admin-plan-name').value = plan.nombrePlan;
  document.getElementById('admin-plan-type').value = plan.tipoPlan;
  document.getElementById('admin-plan-days').value = plan.duracionDias;
  document.getElementById('admin-plan-price').value = plan.precio;
  document.getElementById('admin-plan-visits').value = plan.maxVisitasDiarias;
  document.getElementById('admin-plan-status').value = plan.estadoPlan;
  document.getElementById('admin-plan-trainer').checked = Boolean(plan.incluyeEntrenador);
  document.getElementById('admin-plan-description').value = plan.descripcion;
  document.getElementById('admin-save-plan').textContent = 'Guardar cambios';
  document.getElementById('admin-cancel-plan').classList.remove('hidden');
  document.getElementById('admin-plan-name').focus();
});

document.getElementById('admin-cancel-plan').addEventListener('click', () => {
  adminPlanForm.reset();
  document.getElementById('admin-plan-id').value = '';
  document.getElementById('admin-save-plan').textContent = 'Guardar plan';
  document.getElementById('admin-cancel-plan').classList.add('hidden');
});

const adminSpecialtyForm = document.getElementById('admin-specialty-form');
adminSpecialtyForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearAdminFeedback();
  const id = document.getElementById('admin-specialty-id').value;
  const button = document.getElementById('admin-save-specialty');
  button.disabled = true;
  try {
    const result = await adminRequest(
      id ? `/api/admin/especialidades/${id}` : '/api/admin/especialidades',
      {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify({
          nombreEspecialidad: document.getElementById('admin-specialty-name').value,
          descripcion: document.getElementById('admin-specialty-description').value
        })
      }
    );
    adminSpecialtyForm.reset();
    document.getElementById('admin-specialty-id').value = '';
    document.getElementById('admin-save-specialty').textContent = 'Guardar especialidad';
    document.getElementById('admin-cancel-specialty').classList.add('hidden');
    await Promise.all([loadAdminStaffData(), loadAdminSchedules(), loadAdminReports()]);
    showAdminFeedback(result.mensaje);
  } catch (err) {
    showAdminFeedback(err.message, true);
  } finally {
    button.disabled = false;
  }
});

document.getElementById('admin-specialties-list').addEventListener('click', (event) => {
  const button = event.target.closest('.admin-edit-specialty');
  if (!button) return;
  const specialty = adminSpecialties.find((item) => String(item.idEspecialidad) === button.dataset.id);
  if (!specialty) return;
  document.getElementById('admin-specialty-id').value = specialty.idEspecialidad;
  document.getElementById('admin-specialty-name').value = specialty.nombreEspecialidad;
  document.getElementById('admin-specialty-description').value = specialty.descripcion;
  document.getElementById('admin-save-specialty').textContent = 'Guardar cambios';
  document.getElementById('admin-cancel-specialty').classList.remove('hidden');
  document.getElementById('admin-specialty-name').focus();
});

document.getElementById('admin-cancel-specialty').addEventListener('click', () => {
  adminSpecialtyForm.reset();
  document.getElementById('admin-specialty-id').value = '';
  document.getElementById('admin-save-specialty').textContent = 'Guardar especialidad';
  document.getElementById('admin-cancel-specialty').classList.add('hidden');
});

document.getElementById('admin-certification-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  clearAdminFeedback();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  const fechaCertificacion = document.getElementById('admin-cert-date').value;
  try {
    const result = await adminRequest('/api/admin/certificaciones', {
      method: 'POST',
      body: JSON.stringify({
        cedulaEntrenador: document.getElementById('admin-cert-trainer').value,
        idEspecialidad: document.getElementById('admin-cert-specialty').value,
        nivelCertificacion: document.getElementById('admin-cert-level').value,
        ...(fechaCertificacion ? { fechaCertificacion } : {})
      })
    });
    form.reset();
    await Promise.all([loadAdminStaffData(), loadAdminReports()]);
    showAdminFeedback(result.mensaje);
  } catch (err) {
    showAdminFeedback(err.message, true);
  } finally {
    button.disabled = false;
  }
});

const adminScheduleForm = document.getElementById('admin-schedule-form');
adminScheduleForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearAdminFeedback();
  const id = document.getElementById('admin-schedule-id').value;
  const button = document.getElementById('admin-save-schedule');
  button.disabled = true;
  const schedule = {
    cedulaEntrenador: document.getElementById('admin-schedule-trainer').value,
    idEspecialidad: document.getElementById('admin-schedule-specialty').value,
    diaSemana: document.getElementById('admin-schedule-day').value,
    horaInicio: document.getElementById('admin-schedule-start').value,
    horaFin: document.getElementById('admin-schedule-end').value,
    zonaGimnasio: document.getElementById('admin-schedule-zone').value,
    cupoMaximo: Number(document.getElementById('admin-schedule-capacity').value),
    estadoHorario: document.getElementById('admin-schedule-status').value
  };
  try {
    const result = await adminRequest(id ? `/api/admin/horarios/${id}` : '/api/admin/horarios', {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(schedule)
    });
    adminScheduleForm.reset();
    document.getElementById('admin-schedule-id').value = '';
    document.getElementById('admin-save-schedule').textContent = 'Guardar horario';
    document.getElementById('admin-cancel-schedule').classList.add('hidden');
    await Promise.all([loadAdminSchedules(), loadAdminReports()]);
    showAdminFeedback(result.mensaje);
  } catch (err) {
    showAdminFeedback(err.message, true);
  } finally {
    button.disabled = false;
  }
});

document.getElementById('admin-schedules-list').addEventListener('click', (event) => {
  const button = event.target.closest('.admin-edit-schedule');
  if (!button) return;
  const schedule = adminSchedules.find((item) => String(item.idHorario) === button.dataset.id);
  if (!schedule) return;
  document.getElementById('admin-schedule-id').value = schedule.idHorario;
  document.getElementById('admin-schedule-trainer').value = schedule.cedulaEntrenador;
  document.getElementById('admin-schedule-specialty').value = schedule.idEspecialidad;
  document.getElementById('admin-schedule-day').value = schedule.diaSemana;
  document.getElementById('admin-schedule-start').value = schedule.horaInicio;
  document.getElementById('admin-schedule-end').value = schedule.horaFin;
  document.getElementById('admin-schedule-zone').value = schedule.zonaGimnasio;
  document.getElementById('admin-schedule-capacity').value = schedule.cupoMaximo;
  document.getElementById('admin-schedule-status').value =
    schedule.estadoHorario === 'INACTIVO' ? 'INACTIVO' : 'DISPONIBLE';
  document.getElementById('admin-save-schedule').textContent = 'Guardar cambios';
  document.getElementById('admin-cancel-schedule').classList.remove('hidden');
  document.getElementById('admin-schedule-trainer').focus();
});

document.getElementById('admin-cancel-schedule').addEventListener('click', () => {
  adminScheduleForm.reset();
  document.getElementById('admin-schedule-id').value = '';
  document.getElementById('admin-save-schedule').textContent = 'Guardar horario';
  document.getElementById('admin-cancel-schedule').classList.add('hidden');
});

document.getElementById('admin-assignment-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  clearAdminFeedback();
  const form = event.currentTarget;
  const button = document.getElementById('admin-create-assignment');
  button.disabled = true;
  try {
    const result = await adminRequest('/api/admin/asignaciones', {
      method: 'POST',
      body: JSON.stringify({
        cedulaSocio: document.getElementById('admin-assignment-member').value,
        idHorario: document.getElementById('admin-assignment-schedule').value,
        observaciones: document.getElementById('admin-assignment-notes').value
      })
    });
    form.reset();
    await Promise.all([loadAdminAssignments(), loadAdminSchedules(), loadAdminReports()]);
    showAdminFeedback(result.mensaje);
  } catch (err) {
    showAdminFeedback(err.message, true);
  } finally {
    button.disabled = document.getElementById('admin-assignment-member').disabled
      || document.getElementById('admin-assignment-schedule').disabled;
  }
});

document.getElementById('admin-assignments-list').addEventListener('click', async (event) => {
  const button = event.target.closest('.admin-update-assignment');
  if (!button) return;
  button.disabled = true;
  clearAdminFeedback();
  const assignment = adminAssignments.find((item) => String(item.idAsignacion) === button.dataset.id);
  if (!assignment) return;
  try {
    const result = await adminRequest(`/api/admin/asignaciones/${button.dataset.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        estadoAsignacion: button.dataset.status,
        observaciones: assignment.observaciones || ''
      })
    });
    await Promise.all([loadAdminAssignments(), loadAdminSchedules(), loadAdminReports()]);
    showAdminFeedback(result.mensaje);
  } catch (err) {
    showAdminFeedback(err.message, true);
    button.disabled = false;
  }
});

document.getElementById('admin-alerts-list').addEventListener('click', async (event) => {
  const button = event.target.closest('.admin-update-alert');
  if (!button) return;
  button.disabled = true;
  clearAdminFeedback();
  try {
    const result = await adminRequest(`/api/admin/alertas/${button.dataset.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ estadoAlerta: button.dataset.status })
    });
    await loadAdminReports();
    showAdminFeedback(result.mensaje);
  } catch (err) {
    showAdminFeedback(err.message, true);
    button.disabled = false;
  }
});

document.getElementById('member-subscriptions').addEventListener('click', (event) => {
  const button = event.target.closest('.member-cancel-subscription');
  if (!button) return;
  selectedCancellationSubscription = {
    id: button.dataset.id,
    plan: button.dataset.plan,
    source: 'member'
  };
  showCancellationFeedback();
  document.getElementById('member-cancellation-plan').textContent =
    `Plan: ${selectedCancellationSubscription.plan}`;
  document.getElementById('member-cancellation-refund').value = 'NONE';
  document.getElementById('member-cancellation-dialog').showModal();
});

adminSubscriptionsList.addEventListener('click', (event) => {
  const button = event.target.closest('.admin-cancel-subscription');
  if (!button) return;
  selectedCancellationSubscription = {
    id: button.dataset.id,
    plan: button.dataset.plan,
    member: button.dataset.member,
    source: 'admin'
  };
  showCancellationFeedback();
  document.getElementById('member-cancellation-plan').textContent =
    `Socio: ${selectedCancellationSubscription.member} · Plan: ${selectedCancellationSubscription.plan}`;
  document.getElementById('member-cancellation-refund').value = 'NONE';
  document.getElementById('member-cancellation-dialog').showModal();
});

document.getElementById('member-cancellation-close').addEventListener('click', () => {
  showCancellationFeedback();
  document.getElementById('member-cancellation-dialog').close();
});

document.getElementById('member-cancellation-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!selectedCancellationSubscription) {
    showCancellationFeedback('Selecciona una suscripción para cancelar.');
    return;
  }
  const requestedRefund = document.getElementById('member-cancellation-refund').value === 'REFUND';
  const submitButton = event.currentTarget.querySelector('[type="submit"]');
  submitButton.disabled = true;
  const selectedSubscription = selectedCancellationSubscription;
  const cancellationPath = selectedSubscription.source === 'admin'
    ? `/api/admin/suscripciones/${selectedSubscription.id}`
    : `/api/portal/socio/suscripciones/${selectedSubscription.id}`;
  let result;
  try {
    result = await adminRequest(cancellationPath, { method: 'DELETE' });
  } catch (err) {
    showCancellationFeedback(err.message);
    submitButton.disabled = false;
    return;
  }

  const plan = selectedSubscription.plan;
  selectedCancellationSubscription = null;
  document.getElementById('member-cancellation-dialog').close();
  try {
    if (selectedSubscription.source === 'admin') {
      await Promise.all([loadAdminSubscriptionData(), loadAdminReports()]);
      showAdminFeedback(
        `${result.mensaje} ${requestedRefund
          ? 'La opción de devolución es solo visual; no se procesó ningún pago.'
          : 'No se solicitó devolución.'}`
      );
    } else {
      await loadMemberPortal();
      showRoleFeedback(
        'member-feedback',
        `${result.mensaje} ${requestedRefund
          ? 'La opción de devolución es solo visual; no se procesó ningún pago.'
          : 'No se solicitó devolución.'}`,
        false
      );
    }
  } catch (err) {
    const message = `La suscripción ${plan} se canceló, pero no se pudo actualizar la lista: ${err.message}`;
    if (selectedSubscription.source === 'admin') {
      showAdminFeedback(message, true);
    } else {
      showRoleFeedback('member-feedback', message);
    }
  } finally {
    submitButton.disabled = false;
  }
});

document.getElementById('trainer-sessions').addEventListener('click', async (event) => {
  const button = event.target.closest('.trainer-save-session');
  if (!button) return;
  button.disabled = true;
  const row = button.closest('tr');
  const state = row.querySelector('.trainer-session-state');
  const notes = row.querySelector('.trainer-session-notes');
  let result;
  try {
    result = await adminRequest(`/api/portal/entrenador/sesiones/${button.dataset.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        estadoAsignacion: state.value,
        observaciones: notes.value
      })
    });
  } catch (err) {
    showRoleFeedback('trainer-feedback', err.message);
    button.disabled = false;
    return;
  }

  row.cells[3].textContent = state.value;
  state.dataset.savedValue = state.value;
  notes.value = notes.value.trim();
  notes.dataset.savedValue = notes.value;
  row.cells[4].textContent = notes.value || '—';
  button.classList.add('hidden');
  button.disabled = false;
  state.disabled = state.value !== 'ACTIVA';
  notes.disabled = state.disabled;
  try {
    await loadTrainerPortal();
    showRoleFeedback('trainer-feedback', result.mensaje, false);
  } catch (err) {
    showRoleFeedback(
      'trainer-feedback',
      `${result.mensaje} No se pudo actualizar el panel: ${err.message}`
    );
  }
});

document.querySelectorAll('.admin-tab').forEach((button) => {
  button.addEventListener('click', () => {
    const selectedModule = button.dataset.adminModule;
    document.querySelectorAll('.admin-tab').forEach((tab) => {
      const isActive = tab === button;
      tab.classList.toggle('active', isActive);
      tab.setAttribute('aria-pressed', String(isActive));
    });
    const modules = {
      personas: 'admin-people-module',
      planes: 'admin-plans-module',
      equipo: 'admin-staff-module',
      horarios: 'admin-schedule-module',
      asignaciones: 'admin-assignment-module',
      asistencia: 'admin-attendance-module',
      reportes: 'admin-reports-module'
    };
    for (const [key, id] of Object.entries(modules)) {
      document.getElementById(id).classList.toggle('hidden', selectedModule !== key);
    }
    clearAdminFeedback();
    if (selectedModule === 'asignaciones') {
      loadAdminAssignments().catch((err) => showAdminFeedback(err.message, true));
    }
  });
});

adminSubscriptionForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearAdminFeedback();
  const cambioInmediato = subscriptionChangeMode.value === 'CAMBIAR_INMEDIATO';
  const estimate = getSubscriptionChangeEstimate();
  if (
    cambioInmediato
    && !window.confirm(
      `Se cancelarán las suscripciones activas o programadas y el nuevo plan comenzará hoy. `
      + `Crédito aplicado estimado: ${estimate.creditoAplicado.toFixed(2)}. `
      + 'El excedente no genera saldo ni devolución. ¿Deseas continuar?'
    )
  ) {
    return;
  }
  const saveButton = document.getElementById('admin-create-subscription');
  saveButton.disabled = true;

  const subscription = {
    cedulaSocio: document.getElementById('subscription-member').value,
    idPlan: document.getElementById('subscription-plan').value,
    metodoPago: document.getElementById('subscription-payment-method').value,
    referenciaPago: document.getElementById('subscription-reference').value,
    descuento: Number(document.getElementById('subscription-discount').value),
    impuesto: Number(document.getElementById('subscription-tax').value),
    renovacionAutomatica: document.getElementById('subscription-auto-renew').checked,
    cambioInmediato
  };

  try {
    const result = await adminRequest('/api/admin/suscripciones', {
      method: 'POST',
      body: JSON.stringify(subscription)
    });
    adminSubscriptionForm.reset();
    await loadAdminSubscriptionData();
    showAdminFeedback(result.mensaje);
  } catch (err) {
    showAdminFeedback(err.message, true);
  } finally {
    saveButton.disabled = false;
    renderAdminPlanSelections();
  }
});

adminAttendanceForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearAdminFeedback();
  const saveButton = document.getElementById('admin-register-entry');
  saveButton.disabled = true;
  try {
    const result = await adminRequest('/api/admin/asistencias/entrada', {
      method: 'POST',
      body: JSON.stringify({
        cedulaSocio: document.getElementById('attendance-member').value,
        metodoAcceso: document.getElementById('attendance-method').value
      })
    });
    showAdminFeedback(result.mensaje, !result.permitido);
    if (result.permitido) {
      await loadAdminAttendanceData();
    }
  } catch (err) {
    showAdminFeedback(err.message, true);
  } finally {
    saveButton.disabled = document.getElementById('attendance-member').disabled;
  }
});

adminAttendanceList.addEventListener('click', async (event) => {
  const button = event.target.closest('.admin-register-exit');
  if (!button) return;
  button.disabled = true;
  clearAdminFeedback();
  try {
    const result = await adminRequest('/api/admin/asistencias/salida', {
      method: 'POST',
      body: JSON.stringify({ cedulaSocio: button.dataset.cedula })
    });
    showAdminFeedback(result.mensaje, !result.registrada);
    if (result.registrada) await loadAdminAttendanceData();
  } catch (err) {
    showAdminFeedback(err.message, true);
    button.disabled = false;
  }
});

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearFeedback();

  try {
    const data = await apiPost('/api/auth/login', {
      identificador: document.getElementById('login-id').value,
      password: document.getElementById('login-pass').value
    });
    localStorage.setItem('gym_session_token', data.token);
    sessionToken = data.token;
    loginForm.reset();
    renderSession(data);
  } catch (err) {
    showFeedback(err.message, true);
  }
});

document.getElementById('btn-logout').addEventListener('click', () => {
  localStorage.removeItem('gym_session_token');
  sessionToken = null;
  sessionCard.classList.add('hidden');
  document.body.classList.remove('session-active');
  authCard.classList.remove('hidden');
  adminPanel.classList.add('hidden');
  adminPersonForm.classList.add('hidden');
  adminAttendanceForm.reset();
  clearFeedback();
  clearAdminFeedback();
});

async function restoreSession() {
  const token = localStorage.getItem('gym_session_token');
  if (!token) return;
  sessionToken = token;
  try {
    const res = await fetch('/api/auth/sesion', {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) {
      localStorage.removeItem('gym_session_token');
      sessionToken = null;
      return;
    }
    const data = await res.json();
    renderSession(data);
  } catch {
    localStorage.removeItem('gym_session_token');
    sessionToken = null;
  }
}

updateAdminFormFields();
restoreSession();
