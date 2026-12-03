import {
  api, bindForm, byId, feedback, fieldError, readSession, roleLabel, signOut,
  textValue, validatePassword, withButton, workspaces
} from './app.js';

const eventStatuses = ['Draft', 'Published', 'Cancelled', 'Completed'];
const bookingStatuses = ['Confirmed', 'Waitlisted', 'Cancelled'];
const roles = ['Participant', 'EventOrganiser', 'SuperAdmin'];
const notice = byId('notice');
const filters = byId('event-filters');
const eventDialog = byId('event-dialog');
const eventForm = byId('event-form');
const participantsDialog = byId('participants-dialog');
const profileForm = byId('profile-form');
let profile;
let editingEvent;
let browseRequest;
let participantsRequest;

function element(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function badge(label, style = '') {
  return element('span', label, 'badge ' + style);
}

function actionButton(label, action, style = 'secondary') {
  const button = element('button', label, style);
  button.type = 'button';
  button.addEventListener('click', () => runAction(button, action));
  return button;
}

async function runAction(button, action) {
  feedback(notice);
  try {
    await withButton(button, action);
  } catch (error) {
    feedback(notice, error.message);
  }
}

function renderTable(target, headers, rows, emptyMessage) {
  if (!rows.length) {
    target.replaceChildren(element('p', emptyMessage, 'empty'));
    return;
  }

  const table = element('table');
  const header = table.createTHead().insertRow();
  for (const title of headers) {
    const cell = element('th', title);
    cell.scope = 'col';
    header.append(cell);
  }

  const body = table.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    for (const value of values) row.insertCell().append(value);
  }

  const scroll = element('div', '', 'table-scroll');
  scroll.tabIndex = 0;
  scroll.setAttribute('role', 'region');
  scroll.setAttribute('aria-label', target.closest('section, dialog').querySelector('h1, h2').textContent);
  scroll.append(table);
  target.replaceChildren(scroll);
}

// SQLite can return UTC timestamps without a time-zone suffix.
function fromUtc(value) {
  return new Date(/(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : value + 'Z');
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const dateLabel = value => dateFormat.format(fromUtc(value));

function localDateValue(date) {
  const pad = value => String(value).padStart(2, '0');
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-')
    + 'T' + pad(date.getHours()) + ':' + pad(date.getMinutes());
}

function eventDate(field, label, original) {
  const date = new Date(field.value);
  if (!field.value || !field.validity.valid || Number.isNaN(date.getTime()) ||
      localDateValue(date) !== field.value) {
    fieldError(field, 'Enter a valid ' + label + ' date and time.');
  }
  return original && localDateValue(fromUtc(original)) === field.value ? fromUtc(original) : date;
}

function renderEventCard(event) {
  const card = element('article', '', 'event-card');
  const details = element('div', '', 'event-details');
  const tags = element('div', '', 'event-tags');
  const available = event.availableSeats > 0;
  tags.append(badge(event.category), badge(available ? event.availableSeats + ' seats left' : 'Waitlist open',
    available ? 'positive' : 'warning'));
  details.append(tags, element('h2', event.title), element('p', event.description, 'event-description'));
  const schedule = element('div', '', 'event-schedule');
  schedule.append(element('strong', dateLabel(event.startDateUtc)), element('span', event.location));
  const footer = element('div', '', 'event-footer');
  footer.append(element('span', event.confirmedCount + '/' + event.capacity + ' booked · ' + event.waitlistedCount + ' waitlisted', 'small muted'),
    actionButton(available ? 'Book a seat' : 'Join waitlist', async () => {
      const booking = await api('/bookings/' + event.id, { method: 'POST' });
      feedback(notice, 'Booking ' + bookingStatuses[booking.status].toLowerCase() + ' for ' + booking.eventTitle + '.', false);
      await loadEvents();
    }, 'primary'));
  card.append(details, schedule, footer);
  return card;
}

async function loadCategories() {
  const events = await api('/events');
  const field = filters.elements.category;
  const selected = field.value;
  const categories = [...new Set(events.map(event => event.category))].sort((a, b) => a.localeCompare(b));
  field.replaceChildren(new Option('All categories', ''), ...categories.map(category => new Option(category, category)));
  if (categories.includes(selected)) field.value = selected;
}

async function loadEvents() {
  browseRequest?.abort();
  const controller = new AbortController();
  browseRequest = controller;
  const target = byId('event-list');
  const { search, category } = filters.elements;
  const query = new URLSearchParams({ search: search.value.trim(), category: category.value });
  try {
    const events = await api('/events?' + query, { signal: controller.signal });
    if (controller.signal.aborted) return;
    target.replaceChildren(...(events.length
      ? events.map(renderEventCard)
      : [element('p', 'No events match your filters.', 'empty')]));
  } catch (error) {
    if (error.name !== 'AbortError') throw error;
  }
}

async function loadBookings() {
  const bookings = await api('/bookings/my');
  renderTable(byId('booking-list'), ['Event', 'Starts', 'Booking status', 'Action'],
    bookings.map(booking => [
      booking.eventTitle, dateLabel(booking.eventStartDateUtc),
      badge(bookingStatuses[booking.status], ['positive', 'warning', 'negative'][booking.status]),
      booking.status === 2 ? '—' : actionButton('Cancel booking', async () => {
        if (!confirm('Cancel your booking for ' + booking.eventTitle + '?')) return;
        await api('/bookings/' + booking.id, { method: 'DELETE' });
        await loadBookings();
        feedback(notice, 'Booking cancelled.', false);
      }, 'danger')
    ]), 'You haven’t booked an event yet.');
}

function openEventForm(event = null) {
  editingEvent = event;
  eventForm.reset();
  feedback(eventForm.querySelector('[data-feedback]'));
  byId('event-dialog-heading').textContent = event ? 'Edit event' : 'Create event';
  eventForm.querySelector('[type="submit"]').textContent = event ? 'Save changes' : 'Create draft';
  const fields = eventForm.elements;
  if (event) {
    for (const name of ['title', 'description', 'category', 'location', 'capacity']) {
      fields[name].value = event[name];
    }
    fields.start.value = localDateValue(fromUtc(event.startDateUtc));
    fields.end.value = localDateValue(fromUtc(event.endDateUtc));
  } else {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setSeconds(0, 0);
    fields.start.value = localDateValue(new Date(tomorrow.getTime() + 60 * 60 * 1000));
    fields.end.value = localDateValue(new Date(tomorrow.getTime() + 3 * 60 * 60 * 1000));
  }
  eventDialog.showModal();
}

bindForm(eventForm, async form => {
  const fields = form.elements;
  const event = editingEvent;
  const body = {
    title: textValue(fields.title, 'Title', 3),
    description: textValue(fields.description, 'a description'),
    category: textValue(fields.category, 'a category'),
    location: textValue(fields.location, 'a location')
  };
  const start = eventDate(fields.start, 'start', event?.startDateUtc);
  const end = eventDate(fields.end, 'end', event?.endDateUtc);
  if (end <= start) fieldError(fields.end, 'End date and time must be after the start.');
  const capacity = fields.capacity.valueAsNumber;
  if (!fields.capacity.validity.valid || !Number.isInteger(capacity)) {
    fieldError(fields.capacity, 'Capacity must be a whole number from 1 to 100,000.');
  }
  Object.assign(body, { capacity, startDateUtc: start.toISOString(), endDateUtc: end.toISOString() });
  const close = eventDialog.querySelector('[data-close]');
  close.disabled = true;
  try {
    await api(event ? '/events/' + event.id : '/events', { method: event ? 'PUT' : 'POST', body });
  } finally {
    close.disabled = false;
  }
  eventDialog.close();
  feedback(notice, event ? 'Event updated.' : 'Draft event created.', false);
  await refreshManage();
});

function eventAction(event, label, method, suffix, success, confirmation, style) {
  return actionButton(label, async () => {
    if (confirmation && !confirm(confirmation)) return;
    await api('/events/' + event.id + suffix, { method });
    feedback(notice, success, false);
    await loadManageEvents();
  }, style);
}

async function showParticipants(event) {
  const target = byId('participant-list');
  byId('participants-event').textContent = event.title;
  target.replaceChildren(element('p', 'Loading participants…', 'muted'));
  const controller = new AbortController();
  participantsRequest?.abort();
  participantsRequest = controller;
  participantsDialog.showModal();
  try {
    const bookings = await api('/bookings/event/' + event.id, { signal: controller.signal });
    if (controller.signal.aborted) return;
    renderTable(target, ['Name', 'Email', 'Booking status', 'Booked at'],
      bookings.map(booking => [booking.participantName, booking.participantEmail,
        badge(bookingStatuses[booking.status], ['positive', 'warning', 'negative'][booking.status]),
        dateLabel(booking.bookedAtUtc)]), 'No participants have booked this event yet.');
  } catch (error) {
    if (!controller.signal.aborted) {
      const message = element('p', error.message, 'feedback');
      message.setAttribute('role', 'alert');
      target.replaceChildren(message);
    }
  }
}

function manageActions(event) {
  const actions = element('div', '', 'actions');
  actions.append(actionButton('View participants', () => showParticipants(event)));
  if (profile.role !== 'SuperAdmin' && event.organiserId !== profile.id) return actions;
  actions.prepend(actionButton('Edit', () => openEventForm(event)));
  if (event.status === 0) {
    actions.append(eventAction(event, 'Publish', 'POST', '/publish', 'Event published.', null, 'primary'));
  }
  if (event.status === 0 || event.status === 1) {
    actions.append(eventAction(event, 'Cancel event', 'POST', '/cancel', 'Event cancelled.',
      'Cancel ' + event.title + '?', 'danger'));
  }
  actions.append(eventAction(event, 'Delete', 'DELETE', '', 'Event deleted.',
    'Delete ' + event.title + ' and its bookings permanently?', 'danger'));
  return actions;
}

async function loadManageEvents() {
  const events = await api('/events?includeAll=true');
  renderTable(byId('manage-list'), ['Event', 'Starts', 'Status', 'Booked', 'Actions'],
    events.map(event => [
      event.title, dateLabel(event.startDateUtc), badge(eventStatuses[event.status],
        ['', 'positive', 'negative', ''][event.status]),
      event.confirmedCount + '/' + event.capacity, manageActions(event)
    ]), 'No events yet. Create an event to get started.');
}

async function refreshManage() {
  try {
    await loadManageEvents();
  } catch (error) {
    feedback(notice, 'The event was saved, but the list could not refresh. ' + error.message);
  }
}

async function loadReports() {
  const report = await api('/reports/dashboard');
  const metrics = [
    ['Total events', report.totalEvents], ['Published events', report.publishedEvents],
    ['Confirmed bookings', report.totalConfirmedBookings], ['Waitlisted bookings', report.totalWaitlistedBookings],
    ['Cancelled bookings', report.totalCancelledBookings]
  ];
  byId('report-summary').replaceChildren(...metrics.map(([label, value]) => {
    const metric = element('div', '', 'metric');
    metric.append(element('span', label), element('strong', value));
    return metric;
  }));
  renderTable(byId('report-list'), ['Event', 'Category', 'Confirmed / capacity', 'Waitlist', 'Occupancy'],
    report.eventBreakdown.map(event => [
      event.title, event.category, event.confirmed + '/' + event.capacity,
      String(event.waitlisted), event.occupancyPercent + '%'
    ]), 'Attendance data will appear when you create events.');
}

byId('export-report').addEventListener('click', event => runAction(event.currentTarget, async () => {
  const response = await api('/reports/export', { raw: true });
  const disposition = response.headers.get('Content-Disposition') || '';
  const filename = disposition.match(/filename="?([^";]+)/i)?.[1] || 'event-attendance-report.csv';
  const url = URL.createObjectURL(await response.blob());
  const link = element('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  feedback(notice, 'CSV report downloaded.', false);
}));

function roleSelect(user) {
  const select = element('select');
  select.setAttribute('aria-label', 'Role for ' + user.fullName + ' (' + user.email + ')');
  select.append(...roles.map(role => new Option(roleLabel(role), role, false, role === user.role)));
  select.addEventListener('change', () => runAction(select, async () => {
    const role = select.value;
    try {
      await api('/auth/users/' + encodeURIComponent(user.id) + '/role', { method: 'PUT', body: { role } });
    } catch (error) {
      select.value = user.role;
      throw error;
    }
    if (user.id === profile.id && role !== profile.role) {
      signOut();
      return;
    }
    user.role = role;
    feedback(notice, 'Role updated for ' + user.fullName + '.', false);
    await loadUsers();
  }));
  return select;
}

function approvalActions(user) {
  const actions = element('div', '', 'actions');
  actions.append(
    actionButton('Approve', async () => {
      await api('/auth/users/' + encodeURIComponent(user.id) + '/approve', { method: 'POST' });
      feedback(notice, 'Approved ' + user.fullName + '.', false);
      await loadUsers();
    }, 'primary'),
    actionButton('Reject', async () => {
      if (!confirm('Reject and remove pending account for ' + user.fullName + '?')) return;
      await api('/auth/users/' + encodeURIComponent(user.id) + '/reject', { method: 'POST' });
      feedback(notice, 'Rejected pending request for ' + user.fullName + '.', false);
      await loadUsers();
    }, 'danger')
  );
  return actions;
}

async function loadUsers() {
  const users = await api('/auth/users');
  renderTable(byId('user-list'), ['Name', 'Email', 'Role', 'Status', 'Change role', 'Approval'],
    users.map(user => [
      user.fullName,
      user.email,
      roleLabel(user.role),
      badge(user.isApproved ? 'Approved' : 'Pending approval', user.isApproved ? 'positive' : 'warning'),
      roleSelect(user),
      user.isApproved ? '—' : approvalActions(user)
    ]), 'No users found.');
}

function renderProfile(account) {
  profile = account;
  byId('account-name').textContent = account.fullName;
  byId('account-role').textContent = roleLabel(account.role);
  byId('account-role').dataset.role = account.role;
  byId('account-subtitle').textContent = workspaces[account.role].subtitle;
  profileForm.elements.fullName.value = account.fullName;
  profileForm.elements.email.value = account.email;
}

bindForm(profileForm, async (form, message) => {
  const fullName = textValue(form.elements.fullName, 'Full name', 2);
  renderProfile(await api('/auth/profile', { method: 'PUT', body: { fullName } }));
  feedback(message, 'Your name was updated.', false);
});

bindForm(byId('password-form'), async (form, message) => {
  const { currentPassword, newPassword, confirmPassword } = form.elements;
  if (!currentPassword.value) fieldError(currentPassword, 'Enter your current password.');
  validatePassword(newPassword);
  if (newPassword.value !== confirmPassword.value) fieldError(confirmPassword, 'The new passwords must match.');
  await api('/auth/change-password', {
    method: 'POST', body: { currentPassword: currentPassword.value, newPassword: newPassword.value }
  });
  form.reset();
  feedback(message, 'Your password was changed.', false);
});

const viewLoaders = {
  events: async () => { await loadCategories(); await loadEvents(); },
  bookings: loadBookings,
  manage: loadManageEvents,
  reports: loadReports,
  users: loadUsers
};

async function showView(view) {
  if (!workspaces[profile?.role]?.views.includes(view)) return;
  feedback(notice);
  for (const panel of document.querySelectorAll('[data-panel]')) panel.hidden = panel.id !== view;
  for (const button of document.querySelectorAll('[data-view]')) {
    if (button.dataset.view === view) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  try {
    await viewLoaders[view]?.();
  } catch (error) {
    if (!byId(view).hidden) feedback(notice, error.message);
  }
}

document.querySelectorAll('[data-view]').forEach(button => {
  button.addEventListener('click', () => showView(button.dataset.view));
});
filters.addEventListener('submit', event => {
  event.preventDefault();
  runAction(filters.querySelector('[type="submit"]'), loadEvents);
});
filters.elements.category.addEventListener('change', event => runAction(event.currentTarget, loadEvents));
byId('create-event').addEventListener('click', () => openEventForm());
byId('sign-out').addEventListener('click', signOut);
document.querySelectorAll('[data-close]').forEach(button => {
  button.addEventListener('click', () => button.closest('dialog').close());
});
eventDialog.addEventListener('cancel', event => {
  if (eventDialog.querySelector('[data-close]').disabled) event.preventDefault();
});
participantsDialog.addEventListener('close', () => participantsRequest?.abort());

async function initialise() {
  const session = readSession();
  if (!session) {
    signOut();
    return;
  }

  try {
    const account = await api('/auth/me');
    if (account.role !== session.role || !Object.hasOwn(workspaces, account.role)) {
      signOut();
      return;
    }

    renderProfile(account);
    const nav = byId('workspace-nav');
    const { views } = workspaces[account.role];
    for (const view of views) {
      const button = nav.querySelector('[data-view="' + view + '"]');
      button.hidden = false;
      nav.append(button);
    }
    byId('session-status').hidden = true;
    byId('dashboard').hidden = false;
    await showView(views[0]);
  } catch (error) {
    const status = byId('session-status');
    status.replaceChildren(element('p', error.message), actionButton('Retry', initialise));
  }
}

initialise();
