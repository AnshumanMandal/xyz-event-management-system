const SESSION_KEY = 'xyz_session';

export const EVENT_STATUSES = ['Draft', 'Published', 'Cancelled', 'Completed'];
export const BOOKING_STATUSES = ['Confirmed', 'Waitlisted', 'Cancelled'];
export const NOTIFICATION_TYPES = ['Booking Confirmation', 'Waitlist Promotion', 'Cancellation Alert', 'Event Reminder'];
export const ROLES = ['Participant', 'EventOrganiser', 'SuperAdmin'];

export const ROLE_LABELS = {
  SuperAdmin: 'Super admin',
  EventOrganiser: 'Event organiser',
  Participant: 'Participant'
};

export const WORKSPACES = {
  Participant: {
    views: ['events', 'bookings', 'notifications', 'profile'],
    subtitle: 'Browse events and manage your bookings'
  },
  EventOrganiser: {
    views: ['manage', 'reports', 'notifications', 'profile'],
    subtitle: 'Run events and track attendance'
  },
  SuperAdmin: {
    views: ['reports', 'manage', 'users', 'notifications', 'profile'],
    subtitle: 'Oversee events, reports, and user access'
  }
};

export const VIEW_LABELS = {
  events: 'Browse Events',
  bookings: 'My Bookings',
  manage: 'Manage Events',
  reports: 'Reports',
  users: 'Users (Admin)',
  notifications: 'Notifications',
  profile: 'My Profile'
};

export const DEMO_ACCOUNTS = {
  SuperAdmin: ['admin@xyzevents.com', 'Admin@12345'],
  EventOrganiser: ['organiser@xyzevents.com', 'Organiser@12345'],
  Participant: ['participant@xyzevents.com', 'Participant@12345']
};

export function readSession() {
  try {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY));
    const parts = session?.token?.split('.');
    if (!parts || parts.length !== 3 || parts.some(p => !/^[\w-]+$/.test(p))) return null;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    return Number.isFinite(payload.exp) && payload.exp * 1000 > Date.now() ? session : null;
  } catch {
    return null;
  }
}

export function saveSession(session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

function errorMessage(data, response) {
  if (data?.errors && typeof data.errors === 'object') {
    const messages = Object.values(data.errors).flat().filter(v => typeof v === 'string');
    if (messages.length) return messages.join('\n');
  }
  if (data?.message) return data.message;
  if (response.status === 401) return 'Please sign in again.';
  if (response.status === 403) return 'You don’t have permission for this action.';
  if (response.status === 404) return 'The requested item was not found.';
  return data?.detail || data?.title || `The request failed (${response.status}).`;
}

export async function api(path, { method = 'GET', body, authenticated = true, raw = false, signal } = {}) {
  const headers = {};
  const session = authenticated ? readSession() : null;
  if (authenticated && !session) {
    clearSession();
    throw new Error('Please sign in again.');
  }
  if (session) headers.Authorization = `Bearer ${session.token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch('/api' + path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Couldn’t contact the server. Check your connection and try again.');
  }

  if (!response.ok) {
    if (authenticated && response.status === 401) clearSession();
    const data = await response.json().catch(() => null);
    throw new Error(errorMessage(data, response));
  }
  if (raw) return response;
  return response.status === 204 ? null : response.json();
}

export function fromUtc(value) {
  return new Date(/(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : value + 'Z');
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
export const dateLabel = value => dateFormat.format(fromUtc(value));

export function localDateValue(date) {
  const pad = v => String(v).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export const PASSWORD_RULES = [
  [v => v.length >= 8, '8 or more characters'],
  [v => /[A-Z]/.test(v), 'an uppercase letter'],
  [v => /[a-z]/.test(v), 'a lowercase letter'],
  [v => /\d/.test(v), 'a digit']
];

export function missingPasswordRules(value) {
  return PASSWORD_RULES.filter(([test]) => !test(value)).map(([, label]) => label);
}
