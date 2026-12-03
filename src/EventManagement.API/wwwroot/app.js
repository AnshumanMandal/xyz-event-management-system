const sessionKey = 'xyz_session';

export const byId = id => document.getElementById(id);
export const roleLabel = role => ({
  SuperAdmin: 'Super admin',
  EventOrganiser: 'Event organiser',
  Participant: 'Participant'
})[role] ?? role;

export const workspaces = {
  Participant: {
    views: ['events', 'bookings', 'profile'],
    subtitle: 'Browse events and manage your bookings'
  },
  EventOrganiser: {
    views: ['manage', 'reports', 'profile'],
    subtitle: 'Run events and track attendance'
  },
  SuperAdmin: {
    views: ['reports', 'manage', 'users', 'profile'],
    subtitle: 'Oversee events, reports, and user access'
  }
};

export function readSession() {
  try {
    const session = JSON.parse(localStorage.getItem(sessionKey));
    const parts = session.token.split('.');
    if (parts.length !== 3 || parts.some(part => !/^[\w-]+$/.test(part))) return null;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    return Number.isFinite(payload.exp) && payload.exp * 1000 > Date.now() ? session : null;
  } catch {
    return null;
  }
}

export function signOut() {
  localStorage.removeItem(sessionKey);
  location.replace('/login.html');
}

function errorMessage(data, response) {
  if (data?.errors && typeof data.errors === 'object') {
    const messages = Object.values(data.errors).flat().filter(value => typeof value === 'string');
    if (messages.length) return messages.join('\n');
  }

  if (data?.message) return data.message;
  if (response.status === 401) return 'Please sign in again.';
  if (response.status === 403) return 'You don’t have permission for this action.';
  if (response.status === 404) return 'The requested item was not found.';
  return data?.detail || data?.title || 'The request failed (' + response.status + ').';
}

export async function api(path, { method = 'GET', body, authenticated = true, raw = false, signal } = {}) {
  const headers = {};
  const session = authenticated ? readSession() : null;
  if (authenticated && !session) {
    signOut();
    throw new Error('Please sign in again.');
  }
  if (session) headers.Authorization = 'Bearer ' + session.token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch('/api' + path, { method, headers, body: JSON.stringify(body), signal });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Couldn’t contact the server. Check your connection and try again.');
  }

  if (!response.ok) {
    if (authenticated && response.status === 401) signOut();
    const data = await response.json().catch(() => null);
    throw new Error(errorMessage(data, response));
  }
  if (raw) return response;
  return response.status === 204 ? null : response.json();
}

export function feedback(element, message = '', isError = true) {
  element.textContent = message;
  element.hidden = !message;
  element.classList.toggle('success', !isError);
}

export async function withButton(button, action) {
  button.disabled = true;
  try {
    return await action();
  } finally {
    button.disabled = false;
  }
}

export function bindForm(form, action) {
  const message = form.querySelector('[data-feedback]');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    feedback(message);
    try {
      await withButton(event.submitter || form.querySelector('[type="submit"]'), () => action(form, message));
    } catch (error) {
      feedback(message, error.message);
    }
  });
}

export function fieldError(field, message) {
  field.focus();
  throw new Error(message);
}

export function textValue(field, label, min = 1) {
  const value = field.value.trim();
  if (value.length < min) {
    fieldError(field, min === 1 ? 'Enter ' + label + '.' : label + ' must be at least ' + min + ' characters.');
  }
  if (field.maxLength >= 0 && value.length > field.maxLength) {
    fieldError(field, label + ' must be ' + field.maxLength + ' characters or fewer.');
  }
  return value;
}

const passwordRequirements = [
  [value => value.length >= 8, '8 or more characters'],
  [value => /[A-Z]/.test(value), 'an uppercase letter'],
  [value => /[a-z]/.test(value), 'a lowercase letter'],
  [value => /\d/.test(value), 'a digit']
];

function missingPasswordRequirements(value) {
  return passwordRequirements.filter(([test]) => !test(value)).map(([, label]) => label);
}

export function validatePassword(field) {
  const missing = missingPasswordRequirements(field.value);
  if (missing.length) fieldError(field, 'Your password needs ' + missing.join(', ') + '.');
}

const demoAccounts = {
  SuperAdmin: ['admin@xyzevents.com', 'Admin@12345'],
  EventOrganiser: ['organiser@xyzevents.com', 'Organiser@12345'],
  Participant: ['participant@xyzevents.com', 'Participant@12345']
};

function initialiseAuth(page) {
  const form = byId('auth-form');
  const { email, password, fullName, role } = form.elements;

  if (page === 'login') {
    document.querySelectorAll('[data-demo]').forEach(button => button.addEventListener('click', () => {
      [email.value, password.value] = demoAccounts[button.dataset.demo];
      feedback(form.querySelector('[data-feedback]'));
      form.querySelector('[type="submit"]').focus();
    }));
  } else {
    password.addEventListener('input', () => {
      const missing = missingPasswordRequirements(password.value);
      byId('password-hint').textContent = missing.length
        ? 'Still needed: ' + missing.join(', ') + '.'
        : 'Meets the password requirements.';
    });
  }

  bindForm(form, async (_, message) => {
    const body = { email: email.value.trim(), password: password.value };
    if (page === 'register') body.fullName = textValue(fullName, 'Full name', 2);
    if (!body.email || !email.validity.valid) fieldError(email, 'Enter a valid email address.');
    if (!body.password) fieldError(password, 'Enter your password.');
    if (page === 'register') {
      validatePassword(password);
      if (!['Participant', 'EventOrganiser'].includes(role.value)) fieldError(role, 'Select a role.');
      body.role = role.value;
    }

    const session = await api('/auth/' + page, { method: 'POST', body, authenticated: false });
    if (!session.isApproved || !session.token) {
      form.reset();
      const hint = byId('password-hint');
      if (hint) hint.textContent = 'Use 8 or more characters, an uppercase letter, a lowercase letter, and a digit.';
      feedback(message, session.message || 'Your Event Organiser account has been created and is pending SuperAdmin approval.', false);
      return;
    }

    localStorage.setItem(sessionKey, JSON.stringify(session));
    location.replace('/index.html');
  });
}

const eyeIcons = {
  show: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>',
  hide: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3.5 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/></svg>'
};

function initPasswordToggles() {
  document.querySelectorAll('[data-password-toggle]').forEach(toggle => {
    const input = byId(toggle.getAttribute('aria-controls'));
    if (!input) return;

    const sync = () => {
      const hidden = input.type === 'password';
      toggle.innerHTML = hidden ? eyeIcons.show : eyeIcons.hide;
      toggle.setAttribute('aria-label', hidden ? 'Show password' : 'Hide password');
      toggle.setAttribute('aria-pressed', String(!hidden));
      toggle.title = hidden ? 'Show password' : 'Hide password';
    };

    sync();
    toggle.addEventListener('click', () => {
      input.type = input.type === 'password' ? 'text' : 'password';
      sync();
    });
    input.form?.addEventListener('reset', () => {
      input.type = 'password';
      sync();
    });
  });
}

initPasswordToggles();
if (document.body.dataset.auth) initialiseAuth(document.body.dataset.auth);
