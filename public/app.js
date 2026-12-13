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
const adminPersonForm = document.getElementById('admin-person-form');
const adminSubscriptionForm = document.getElementById('admin-subscription-form');
const adminStateSelect = document.getElementById('admin-estado');

const regCedulaInput = document.getElementById('reg-cedula');
const btnVerifyCedula = document.getElementById('btn-verify-cedula');
const cedulaResult = document.getElementById('cedula-result');
const credentialsFieldset = document.getElementById('credentials-fieldset');
const regEmailInput = document.getElementById('reg-email');

let verifiedCedula = null;
let sessionToken = null;
let adminPeople = [];
let adminPlans = [];
let adminSubscriptions = [];
let editingCedula = null;
let adminFormRole = 'SOCIO';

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
  const isAdministrator = usuario.rol === 'ADMINISTRADOR';
  adminPanel.classList.toggle('hidden', !isAdministrator);
  if (isAdministrator) {
    clearAdminFeedback();
    Promise.all([loadAdminPeople(), loadAdminSubscriptionData()])
      .catch((err) => showAdminFeedback(err.message, true));
  } else {
    adminPersonForm.classList.add('hidden');
  }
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
  const planSelect = document.getElementById('subscription-plan');
  const activeMembers = adminPeople.filter((person) => person.rol === 'SOCIO' && person.estado === 'ACTIVO');
  const activePlans = adminPlans.filter((plan) => plan.estadoPlan === 'ACTIVO');

  memberSelect.replaceChildren(new Option('Selecciona un socio', ''));
  for (const member of activeMembers) {
    memberSelect.add(new Option(`${member.nombre} ${member.apellido} — ${member.cedula}`, member.cedula));
  }
  planSelect.replaceChildren(new Option('Selecciona un plan', ''));
  for (const plan of activePlans) {
    const coachNote = plan.incluyeEntrenador ? ' · incluye entrenador' : '';
    planSelect.add(new Option(
      `${plan.nombrePlan} · ${plan.duracionDias} días · ${Number(plan.precio).toFixed(2)}${coachNote}`,
      plan.idPlan
    ));
  }
  memberSelect.disabled = activeMembers.length === 0;
  planSelect.disabled = activePlans.length === 0;
  document.getElementById('admin-create-subscription').disabled =
    activeMembers.length === 0 || activePlans.length === 0;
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
  renderAdminPlanSelections();
  renderAdminSubscriptions();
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
  loadAdminPeople().catch((err) => showAdminFeedback(err.message, true));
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

document.querySelectorAll('.admin-tab').forEach((button) => {
  button.addEventListener('click', () => {
    const selectedModule = button.dataset.adminModule;
    document.querySelectorAll('.admin-tab').forEach((tab) => {
      const isActive = tab === button;
      tab.classList.toggle('active', isActive);
      tab.setAttribute('aria-pressed', String(isActive));
    });
    document.getElementById('admin-people-module').classList.toggle('hidden', selectedModule !== 'personas');
    document.getElementById('admin-plans-module').classList.toggle('hidden', selectedModule !== 'planes');
    clearAdminFeedback();
  });
});

adminSubscriptionForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearAdminFeedback();
  const saveButton = document.getElementById('admin-create-subscription');
  saveButton.disabled = true;

  const subscription = {
    cedulaSocio: document.getElementById('subscription-member').value,
    idPlan: document.getElementById('subscription-plan').value,
    metodoPago: document.getElementById('subscription-payment-method').value,
    referenciaPago: document.getElementById('subscription-reference').value,
    descuento: Number(document.getElementById('subscription-discount').value),
    impuesto: Number(document.getElementById('subscription-tax').value),
    renovacionAutomatica: document.getElementById('subscription-auto-renew').checked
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
  authCard.classList.remove('hidden');
  adminPanel.classList.add('hidden');
  adminPersonForm.classList.add('hidden');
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
