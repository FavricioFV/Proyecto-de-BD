const tabs = document.querySelectorAll('.tab');
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const feedback = document.getElementById('feedback');
const authCard = document.getElementById('auth-card');
const sessionCard = document.getElementById('session-card');

const regCedulaInput = document.getElementById('reg-cedula');
const btnVerifyCedula = document.getElementById('btn-verify-cedula');
const cedulaResult = document.getElementById('cedula-result');
const credentialsFieldset = document.getElementById('credentials-fieldset');
const regEmailInput = document.getElementById('reg-email');

let verifiedCedula = null;

function showFeedback(message, isError = false) {
  feedback.textContent = message;
  feedback.className = `feedback ${isError ? 'err' : 'ok'}`;
}

function clearFeedback() {
  feedback.className = 'feedback hidden';
  feedback.textContent = '';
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
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearFeedback();

  try {
    const data = await apiPost('/api/auth/login', {
      identificador: document.getElementById('login-id').value,
      password: document.getElementById('login-pass').value
    });
    localStorage.setItem('gym_session_token', data.token);
    loginForm.reset();
    renderSession(data);
  } catch (err) {
    showFeedback(err.message, true);
  }
});

document.getElementById('btn-logout').addEventListener('click', () => {
  localStorage.removeItem('gym_session_token');
  sessionCard.classList.add('hidden');
  authCard.classList.remove('hidden');
  clearFeedback();
});

async function restoreSession() {
  const token = localStorage.getItem('gym_session_token');
  if (!token) return;
  try {
    const res = await fetch('/api/auth/sesion', {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) {
      localStorage.removeItem('gym_session_token');
      return;
    }
    const data = await res.json();
    renderSession(data);
  } catch {
    localStorage.removeItem('gym_session_token');
  }
}

restoreSession();
