import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BOOKING_STATUSES,
  EVENT_STATUSES,
  NOTIFICATION_TYPES,
  ROLES,
  ROLE_LABELS,
  VIEW_LABELS,
  WORKSPACES,
  api,
  clearSession,
  dateLabel,
  fromUtc,
  localDateValue,
  missingPasswordRules,
  readSession
} from '../api';
import PasswordField from '../components/PasswordField';

function defaultEventDates() {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setSeconds(0, 0);
  return {
    start: localDateValue(new Date(tomorrow.getTime() + 60 * 60 * 1000)),
    end: localDateValue(new Date(tomorrow.getTime() + 3 * 60 * 60 * 1000))
  };
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const [account, setAccount] = useState(null);
  const [sessionError, setSessionError] = useState('');
  const [activeView, setActiveView] = useState('');
  const [notice, setNotice] = useState({ message: '', isError: true });

  // Browse Events
  const [events, setEvents] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');

  // Bookings / Manage / Reports / Users / Notifications
  const [bookings, setBookings] = useState([]);
  const [manageEvents, setManageEvents] = useState([]);
  const [report, setReport] = useState(null);
  const [users, setUsers] = useState([]);
  const [notifications, setNotifications] = useState([]);

  // Profile
  const [profileName, setProfileName] = useState('');
  const [profileFeedback, setProfileFeedback] = useState({ message: '', isError: true });
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordFeedback, setPasswordFeedback] = useState({ message: '', isError: true });

  // Modals
  const [eventModal, setEventModal] = useState(null);
  const [eventForm, setEventForm] = useState({
    title: '', description: '', category: '', location: '', start: '', end: '', capacity: 50
  });
  const [eventModalError, setEventModalError] = useState('');
  const [participantsModal, setParticipantsModal] = useState(null);
  const [reminderModal, setReminderModal] = useState(null);
  const [reminderMessage, setReminderMessage] = useState('');
  const [busyKey, setBusyKey] = useState('');

  const handleSignOut = useCallback(() => {
    clearSession();
    navigate('/login', { replace: true });
  }, [navigate]);

  const loadNotifications = useCallback(async () => {
    const list = await api('/notifications/my');
    setNotifications(list);
  }, []);

  const loadCategories = useCallback(async () => {
    const list = await api('/events');
    const unique = [...new Set(list.map(e => e.category))].sort((a, b) => a.localeCompare(b));
    setCategories(unique);
  }, []);

  const loadEvents = useCallback(async (searchTerm = search, selectedCat = category) => {
    const query = new URLSearchParams({ search: searchTerm.trim(), category: selectedCat });
    const list = await api('/events?' + query);
    setEvents(list);
  }, [search, category]);

  const loadBookings = useCallback(async () => {
    setBookings(await api('/bookings/my'));
  }, []);

  const loadManageEvents = useCallback(async () => {
    setManageEvents(await api('/events?includeAll=true'));
  }, []);

  const loadReports = useCallback(async () => {
    setReport(await api('/reports/dashboard'));
  }, []);

  const loadUsers = useCallback(async () => {
    setUsers(await api('/auth/users'));
  }, []);

  const loadViewData = useCallback(async (view) => {
    setNotice({ message: '', isError: true });
    try {
      if (view === 'events') {
        await loadCategories();
        await loadEvents();
      } else if (view === 'bookings') {
        await loadBookings();
      } else if (view === 'manage') {
        await loadManageEvents();
      } else if (view === 'reports') {
        await loadReports();
      } else if (view === 'users') {
        await loadUsers();
      } else if (view === 'notifications') {
        await loadNotifications();
      }
    } catch (err) {
      setNotice({ message: err.message, isError: true });
    }
  }, [loadCategories, loadEvents, loadBookings, loadManageEvents, loadReports, loadUsers, loadNotifications]);

  const bootstrap = useCallback(async () => {
    setSessionError('');
    const session = readSession();
    if (!session) {
      handleSignOut();
      return;
    }

    try {
      const me = await api('/auth/me');
      if (me.role !== session.role || !Object.hasOwn(WORKSPACES, me.role)) {
        handleSignOut();
        return;
      }
      setAccount(me);
      setProfileName(me.fullName);
      const defaultView = WORKSPACES[me.role].views[0];
      setActiveView(defaultView);
      await loadNotifications();
      await loadViewData(defaultView);
    } catch (err) {
      if (!readSession()) {
        handleSignOut();
        return;
      }
      setSessionError(err.message);
    }
  }, [handleSignOut, loadNotifications, loadViewData]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  async function selectView(view) {
    setActiveView(view);
    await loadViewData(view);
  }

  async function runAction(key, action) {
    setNotice({ message: '', isError: true });
    setBusyKey(key);
    try {
      await action();
    } catch (err) {
      setNotice({ message: err.message, isError: true });
    } finally {
      setBusyKey('');
    }
  }

  function openEventDialog(ev = null) {
    setEventModalError('');
    if (ev) {
      setEventForm({
        title: ev.title,
        description: ev.description,
        category: ev.category,
        location: ev.location,
        start: localDateValue(fromUtc(ev.startDateUtc)),
        end: localDateValue(fromUtc(ev.endDateUtc)),
        capacity: ev.capacity
      });
      setEventModal({ mode: 'edit', event: ev });
    } else {
      const defaults = defaultEventDates();
      setEventForm({
        title: '',
        description: '',
        category: 'Workshop',
        location: '',
        start: defaults.start,
        end: defaults.end,
        capacity: 50
      });
      setEventModal({ mode: 'create', event: null });
    }
  }

  async function submitEventForm(e) {
    e.preventDefault();
    setEventModalError('');

    const title = eventForm.title.trim();
    const description = eventForm.description.trim();
    const cat = eventForm.category.trim();
    const location = eventForm.location.trim();
    const start = new Date(eventForm.start);
    const end = new Date(eventForm.end);
    const capacity = Number(eventForm.capacity);

    if (title.length < 3) return setEventModalError('Title must be at least 3 characters.');
    if (!description) return setEventModalError('Enter a description.');
    if (!cat) return setEventModalError('Enter a category.');
    if (!location) return setEventModalError('Enter a location.');
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return setEventModalError('Enter valid start and end dates.');
    }
    if (end <= start) return setEventModalError('End date and time must be after the start.');
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 100000) {
      return setEventModalError('Capacity must be a whole number from 1 to 100,000.');
    }

    setBusyKey('save-event');
    try {
      const editing = eventModal.event;
      await api(editing ? `/events/${editing.id}` : '/events', {
        method: editing ? 'PUT' : 'POST',
        body: {
          title,
          description,
          category: cat,
          location,
          capacity,
          startDateUtc: start.toISOString(),
          endDateUtc: end.toISOString()
        }
      });
      setEventModal(null);
      setNotice({ message: editing ? 'Event updated.' : 'Draft event created.', isError: false });
      await loadManageEvents();
    } catch (err) {
      setEventModalError(err.message);
    } finally {
      setBusyKey('');
    }
  }

  async function openParticipants(ev) {
    setParticipantsModal({ event: ev, loading: true, bookings: [], error: '' });
    try {
      const list = await api(`/bookings/event/${ev.id}`);
      setParticipantsModal({ event: ev, loading: false, bookings: list, error: '' });
    } catch (err) {
      setParticipantsModal({ event: ev, loading: false, bookings: [], error: err.message });
    }
  }

  async function submitReminder(e) {
    e.preventDefault();
    if (!reminderModal) return;
    setBusyKey('send-reminder');
    try {
      const res = await api(`/notifications/event/${reminderModal.id}/remind`, {
        method: 'POST',
        body: { customMessage: reminderMessage.trim() || null }
      });
      setReminderModal(null);
      setReminderMessage('');
      setNotice({
        message: `Sent reminder to ${res.sentCount} confirmed participant(s) for ${res.eventTitle}.`,
        isError: false
      });
    } catch (err) {
      setNotice({ message: err.message, isError: true });
      setReminderModal(null);
    } finally {
      setBusyKey('');
    }
  }

  async function downloadCsvReport() {
    await runAction('export-csv', async () => {
      const response = await api('/reports/export', { raw: true });
      const disposition = response.headers.get('Content-Disposition') || '';
      const filename = disposition.match(/filename="?([^";]+)/i)?.[1] || 'event-attendance-report.csv';
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice({ message: 'CSV report downloaded.', isError: false });
    });
  }

  async function submitProfileName(e) {
    e.preventDefault();
    setProfileFeedback({ message: '', isError: true });
    const trimmed = profileName.trim();
    if (trimmed.length < 2) {
      setProfileFeedback({ message: 'Full name must be at least 2 characters.', isError: true });
      return;
    }
    setBusyKey('profile-name');
    try {
      const updated = await api('/auth/profile', { method: 'PUT', body: { fullName: trimmed } });
      setAccount(updated);
      setProfileName(updated.fullName);
      setProfileFeedback({ message: 'Your name was updated.', isError: false });
    } catch (err) {
      setProfileFeedback({ message: err.message, isError: true });
    } finally {
      setBusyKey('');
    }
  }

  async function submitPasswordChange(e) {
    e.preventDefault();
    setPasswordFeedback({ message: '', isError: true });
    if (!currentPassword) {
      setPasswordFeedback({ message: 'Enter your current password.', isError: true });
      return;
    }
    const missing = missingPasswordRules(newPassword);
    if (missing.length > 0) {
      setPasswordFeedback({ message: `Your password needs ${missing.join(', ')}.`, isError: true });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({ message: 'The new passwords must match.', isError: true });
      return;
    }

    setBusyKey('change-password');
    try {
      await api('/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword }
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordFeedback({ message: 'Your password was changed.', isError: false });
    } catch (err) {
      setPasswordFeedback({ message: err.message, isError: true });
    } finally {
      setBusyKey('');
    }
  }

  if (!account) {
    return (
      <div className="session-status">
        {sessionError ? (
          <>
            <p>{sessionError}</p>
            <button type="button" className="secondary" onClick={bootstrap}>Retry</button>
          </>
        ) : (
          <p role="status">Checking your session…</p>
        )}
      </div>
    );
  }

  const workspace = WORKSPACES[account.role];
  const unreadCount = notifications.filter(n => !n.isRead).length;

  return (
    <div className="dashboard">
      <header className="topbar">
        <div className="wrap topbar-inner">
          <a className="brand" href="/">
            <span className="brand-mark" aria-hidden="true">X</span> XYZ Events
          </a>
          <div className="account">
            <div className="account-details">
              <div className="account-identity">
                <strong>{account.fullName}</strong>
                <span className="role-badge" data-role={account.role}>
                  {ROLE_LABELS[account.role] || account.role}
                </span>
              </div>
              <span className="small">{workspace.subtitle}</span>
            </div>
            <button type="button" className="secondary" onClick={handleSignOut}>
              Sign out
            </button>
          </div>
        </div>
      </header>

      <nav className="workspace-nav" aria-label="Dashboard">
        <div className="wrap nav-inner">
          {workspace.views.map(view => (
            <button
              key={view}
              type="button"
              aria-current={activeView === view ? 'page' : undefined}
              onClick={() => selectView(view)}
            >
              <span>{VIEW_LABELS[view]}</span>
              {view === 'notifications' && unreadCount > 0 && (
                <span className="nav-badge" aria-label={`${unreadCount} unread`}>
                  {unreadCount}
                </span>
              )}
            </button>
          ))}
        </div>
      </nav>

      <main className="wrap workspace">
        {notice.message && (
          <p className={`feedback notice${notice.isError ? '' : ' success'}`} role="status">
            {notice.message}
          </p>
        )}

        {activeView === 'events' && (
          <section aria-labelledby="events-heading">
            <header className="section-head events-head">
              <div>
                <h1 id="events-heading">Browse events</h1>
                <p>Find an event and reserve your seat.</p>
              </div>
            </header>

            <form
              className="filters"
              onSubmit={e => {
                e.preventDefault();
                runAction('filter-events', () => loadEvents(search, category));
              }}
            >
              <label>
                Search events
                <input
                  type="search"
                  placeholder="Event name or location"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
              </label>
              <label>
                Category
                <select
                  value={category}
                  onChange={e => {
                    const nextCat = e.target.value;
                    setCategory(nextCat);
                    runAction('filter-events', () => loadEvents(search, nextCat));
                  }}
                >
                  <option value="">All categories</option>
                  {categories.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </label>
              <button type="submit" disabled={busyKey === 'filter-events'}>Search</button>
            </form>

            <div className="event-grid" aria-live="polite">
              {events.length === 0 ? (
                <p className="empty">No events match your filters.</p>
              ) : (
                events.map(ev => {
                  const available = ev.availableSeats > 0;
                  return (
                    <article key={ev.id} className="event-card">
                      <div className="event-details">
                        <div className="event-tags">
                          <span className="badge">{ev.category}</span>
                          <span className={`badge ${available ? 'positive' : 'warning'}`}>
                            {available ? `${ev.availableSeats} seats left` : 'Waitlist open'}
                          </span>
                        </div>
                        <h2>{ev.title}</h2>
                        <p className="event-description">{ev.description}</p>
                      </div>
                      <div className="event-schedule">
                        <strong>{dateLabel(ev.startDateUtc)}</strong>
                        <span>{ev.location}</span>
                      </div>
                      <div className="event-footer">
                        <span className="small muted">
                          {ev.confirmedCount}/{ev.capacity} booked · {ev.waitlistedCount} waitlisted
                        </span>
                        <button
                          type="button"
                          disabled={busyKey === `book-${ev.id}`}
                          onClick={() => runAction(`book-${ev.id}`, async () => {
                            const booking = await api(`/bookings/${ev.id}`, { method: 'POST' });
                            setNotice({
                              message: `Booking ${BOOKING_STATUSES[booking.status].toLowerCase()} for ${booking.eventTitle}.`,
                              isError: false
                            });
                            await loadEvents();
                            await loadNotifications();
                          })}
                        >
                          {available ? 'Book a seat' : 'Join waitlist'}
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </section>
        )}

        {activeView === 'bookings' && (
          <section aria-labelledby="bookings-heading">
            <header className="section-head">
              <div>
                <h1 id="bookings-heading">My bookings</h1>
                <p>Check your seat and waitlist status.</p>
              </div>
            </header>
            {bookings.length === 0 ? (
              <p className="empty">You haven’t booked an event yet.</p>
            ) : (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Event</th>
                      <th scope="col">Starts</th>
                      <th scope="col">Booking status</th>
                      <th scope="col">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bookings.map(b => (
                      <tr key={b.id}>
                        <td>{b.eventTitle}</td>
                        <td>{dateLabel(b.eventStartDateUtc)}</td>
                        <td>
                          <span className={`badge ${['positive', 'warning', 'negative'][b.status]}`}>
                            {BOOKING_STATUSES[b.status]}
                          </span>
                        </td>
                        <td>
                          {b.status === 2 ? '—' : (
                            <button
                              type="button"
                              className="danger"
                              disabled={busyKey === `cancel-booking-${b.id}`}
                              onClick={() => runAction(`cancel-booking-${b.id}`, async () => {
                                if (!window.confirm(`Cancel your booking for ${b.eventTitle}?`)) return;
                                await api(`/bookings/${b.id}`, { method: 'DELETE' });
                                await loadBookings();
                                await loadNotifications();
                                setNotice({ message: 'Booking cancelled.', isError: false });
                              })}
                            >
                              Cancel booking
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {activeView === 'manage' && (
          <section aria-labelledby="manage-heading">
            <header className="section-head">
              <div>
                <h1 id="manage-heading">Manage events</h1>
                <p>Create drafts, publish events, view participants, and send reminders.</p>
              </div>
              <button type="button" onClick={() => openEventDialog(null)}>Create event</button>
            </header>

            {manageEvents.length === 0 ? (
              <p className="empty">No events yet. Create an event to get started.</p>
            ) : (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Event</th>
                      <th scope="col">Starts</th>
                      <th scope="col">Status</th>
                      <th scope="col">Booked</th>
                      <th scope="col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {manageEvents.map(ev => {
                      const canEdit = account.role === 'SuperAdmin' || ev.organiserId === account.id;
                      return (
                        <tr key={ev.id}>
                          <td>{ev.title}</td>
                          <td>{dateLabel(ev.startDateUtc)}</td>
                          <td>
                            <span className={`badge ${['', 'positive', 'negative', ''][ev.status]}`}>
                              {EVENT_STATUSES[ev.status]}
                            </span>
                          </td>
                          <td>{ev.confirmedCount}/{ev.capacity}</td>
                          <td>
                            <div className="actions">
                              {canEdit && (
                                <button type="button" className="secondary" onClick={() => openEventDialog(ev)}>
                                  Edit
                                </button>
                              )}
                              <button type="button" className="secondary" onClick={() => openParticipants(ev)}>
                                View participants
                              </button>
                              {canEdit && ev.status === 1 && (
                                <button
                                  type="button"
                                  className="secondary"
                                  onClick={() => {
                                    setReminderMessage('');
                                    setReminderModal(ev);
                                  }}
                                >
                                  Send reminder
                                </button>
                              )}
                              {canEdit && ev.status === 0 && (
                                <button
                                  type="button"
                                  disabled={busyKey === `pub-${ev.id}`}
                                  onClick={() => runAction(`pub-${ev.id}`, async () => {
                                    await api(`/events/${ev.id}/publish`, { method: 'POST' });
                                    setNotice({ message: 'Event published.', isError: false });
                                    await loadManageEvents();
                                  })}
                                >
                                  Publish
                                </button>
                              )}
                              {canEdit && (ev.status === 0 || ev.status === 1) && (
                                <button
                                  type="button"
                                  className="danger"
                                  disabled={busyKey === `can-${ev.id}`}
                                  onClick={() => runAction(`can-${ev.id}`, async () => {
                                    if (!window.confirm(`Cancel ${ev.title}?`)) return;
                                    await api(`/events/${ev.id}/cancel`, { method: 'POST' });
                                    setNotice({ message: 'Event cancelled.', isError: false });
                                    await loadManageEvents();
                                  })}
                                >
                                  Cancel event
                                </button>
                              )}
                              {canEdit && (
                                <button
                                  type="button"
                                  className="danger"
                                  disabled={busyKey === `del-${ev.id}`}
                                  onClick={() => runAction(`del-${ev.id}`, async () => {
                                    if (!window.confirm(`Delete ${ev.title} and its bookings permanently?`)) return;
                                    await api(`/events/${ev.id}`, { method: 'DELETE' });
                                    setNotice({ message: 'Event deleted.', isError: false });
                                    await loadManageEvents();
                                  })}
                                >
                                  Delete
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {activeView === 'reports' && (
          <section aria-labelledby="reports-heading">
            <header className="section-head">
              <div>
                <h1 id="reports-heading">Reports</h1>
                <p>Review bookings, attendance, and capacity.</p>
              </div>
              <button type="button" disabled={busyKey === 'export-csv'} onClick={downloadCsvReport}>
                {busyKey === 'export-csv' ? 'Downloading…' : 'Download CSV Report'}
              </button>
            </header>

            {report && (
              <>
                <div className="metrics">
                  <div className="metric"><span>Total events</span><strong>{report.totalEvents}</strong></div>
                  <div className="metric"><span>Published events</span><strong>{report.publishedEvents}</strong></div>
                  <div className="metric"><span>Confirmed bookings</span><strong>{report.totalConfirmedBookings}</strong></div>
                  <div className="metric"><span>Waitlisted bookings</span><strong>{report.totalWaitlistedBookings}</strong></div>
                  <div className="metric"><span>Cancelled bookings</span><strong>{report.totalCancelledBookings}</strong></div>
                </div>

                {report.eventBreakdown.length === 0 ? (
                  <p className="empty">Attendance data will appear when you create events.</p>
                ) : (
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th scope="col">Event</th>
                          <th scope="col">Category</th>
                          <th scope="col">Confirmed / capacity</th>
                          <th scope="col">Waitlist</th>
                          <th scope="col">Occupancy</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.eventBreakdown.map(item => (
                          <tr key={item.eventId}>
                            <td>{item.title}</td>
                            <td>{item.category}</td>
                            <td>{item.confirmed}/{item.capacity}</td>
                            <td>{item.waitlisted}</td>
                            <td>{item.occupancyPercent}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {activeView === 'users' && (
          <section aria-labelledby="users-heading">
            <header className="section-head">
              <div>
                <h1 id="users-heading">User management</h1>
                <p>Approve event organiser requests, review accounts, and update access roles.</p>
              </div>
            </header>

            {users.length === 0 ? (
              <p className="empty">No users found.</p>
            ) : (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Name</th>
                      <th scope="col">Email</th>
                      <th scope="col">Role</th>
                      <th scope="col">Status</th>
                      <th scope="col">Change role</th>
                      <th scope="col">Approval</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map(u => (
                      <tr key={u.id}>
                        <td>{u.fullName}</td>
                        <td>{u.email}</td>
                        <td>{ROLE_LABELS[u.role] || u.role}</td>
                        <td>
                          <span className={`badge ${u.isApproved ? 'positive' : 'warning'}`}>
                            {u.isApproved ? 'Approved' : 'Pending approval'}
                          </span>
                        </td>
                        <td>
                          <select
                            aria-label={`Role for ${u.fullName} (${u.email})`}
                            value={u.role}
                            disabled={busyKey === `role-${u.id}`}
                            onChange={e => {
                              const newRole = e.target.value;
                              runAction(`role-${u.id}`, async () => {
                                await api(`/auth/users/${encodeURIComponent(u.id)}/role`, {
                                  method: 'PUT',
                                  body: { role: newRole }
                                });
                                if (u.id === account.id && newRole !== account.role) {
                                  handleSignOut();
                                  return;
                                }
                                setNotice({ message: `Role updated for ${u.fullName}.`, isError: false });
                                await loadUsers();
                              });
                            }}
                          >
                            {ROLES.map(r => (
                              <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                            ))}
                          </select>
                        </td>
                        <td>
                          {u.isApproved ? '—' : (
                            <div className="actions">
                              <button
                                type="button"
                                disabled={busyKey === `approve-${u.id}`}
                                onClick={() => runAction(`approve-${u.id}`, async () => {
                                  await api(`/auth/users/${encodeURIComponent(u.id)}/approve`, { method: 'POST' });
                                  setNotice({ message: `Approved ${u.fullName}.`, isError: false });
                                  await loadUsers();
                                })}
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                className="danger"
                                disabled={busyKey === `reject-${u.id}`}
                                onClick={() => runAction(`reject-${u.id}`, async () => {
                                  if (!window.confirm(`Reject and remove pending account for ${u.fullName}?`)) return;
                                  await api(`/auth/users/${encodeURIComponent(u.id)}/reject`, { method: 'POST' });
                                  setNotice({ message: `Rejected pending request for ${u.fullName}.`, isError: false });
                                  await loadUsers();
                                })}
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {activeView === 'notifications' && (
          <section aria-labelledby="notifications-heading">
            <header className="section-head">
              <div>
                <h1 id="notifications-heading">Notifications</h1>
                <p>Booking confirmations, waitlist promotions, cancellations, and reminders.</p>
              </div>
            </header>

            {notifications.length === 0 ? (
              <p className="empty">No notifications yet.</p>
            ) : (
              <div className="notif-list">
                {notifications.map(n => (
                  <article key={n.id} className={`notif-card${n.isRead ? '' : ' unread'}`}>
                    <div className="notif-body">
                      <div className="notif-meta">
                        <span className={`badge ${n.isRead ? '' : 'positive'}`}>
                          {NOTIFICATION_TYPES[n.type] || 'Notification'}
                        </span>
                        <span className="small muted">{dateLabel(n.createdAtUtc)}</span>
                      </div>
                      <h3>{n.title}</h3>
                      <p className="muted">{n.message}</p>
                    </div>
                    {!n.isRead && (
                      <button
                        type="button"
                        className="secondary"
                        disabled={busyKey === `read-${n.id}`}
                        onClick={() => runAction(`read-${n.id}`, async () => {
                          await api(`/notifications/${n.id}/read`, { method: 'PUT' });
                          await loadNotifications();
                        })}
                      >
                        Mark as read
                      </button>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {activeView === 'profile' && (
          <section aria-labelledby="profile-heading">
            <header className="section-head">
              <div>
                <h1 id="profile-heading">My profile</h1>
                <p>Update your display name or change your password.</p>
              </div>
            </header>

            <div className="profile-grid">
              <section className="panel">
                <h2>Account details</h2>
                <form className="form-stack" onSubmit={submitProfileName} noValidate>
                  <label>
                    Full name
                    <input
                      value={profileName}
                      onChange={e => setProfileName(e.target.value)}
                      autoComplete="name"
                      required
                      minLength={2}
                      maxLength={100}
                    />
                  </label>
                  <label>
                    Email address
                    <input type="email" value={account.email} readOnly />
                  </label>
                  {profileFeedback.message && (
                    <p className={`feedback${profileFeedback.isError ? '' : ' success'}`} role="alert">
                      {profileFeedback.message}
                    </p>
                  )}
                  <button type="submit" disabled={busyKey === 'profile-name'}>Save name</button>
                </form>
              </section>

              <section className="panel">
                <h2>Change password</h2>
                <form className="form-stack" onSubmit={submitPasswordChange} noValidate>
                  <PasswordField
                    id="current-password"
                    label="Current password"
                    value={currentPassword}
                    onChange={e => setCurrentPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                  />
                  <PasswordField
                    id="new-password"
                    label="New password"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    describedBy="change-password-hint"
                  />
                  <p className="muted small" id="change-password-hint">
                    Use 8 or more characters, an uppercase letter, a lowercase letter, and a digit.
                  </p>
                  <PasswordField
                    id="confirm-password"
                    label="Confirm new password"
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                    required
                  />
                  {passwordFeedback.message && (
                    <p className={`feedback${passwordFeedback.isError ? '' : ' success'}`} role="alert">
                      {passwordFeedback.message}
                    </p>
                  )}
                  <button type="submit" disabled={busyKey === 'change-password'}>Change password</button>
                </form>
              </section>
            </div>
          </section>
        )}
      </main>

      {eventModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="event-dialog-heading">
          <div className="modal-card">
            <header className="dialog-head">
              <h2 id="event-dialog-heading">
                {eventModal.mode === 'edit' ? 'Edit event' : 'Create event'}
              </h2>
              <button type="button" className="secondary" onClick={() => setEventModal(null)}>
                Close
              </button>
            </header>
            <form className="form-stack" onSubmit={submitEventForm} noValidate>
              <label>
                Title
                <input
                  value={eventForm.title}
                  onChange={e => setEventForm(f => ({ ...f, title: e.target.value }))}
                  required
                  minLength={3}
                  maxLength={150}
                />
              </label>
              <label>
                Description
                <textarea
                  rows={3}
                  value={eventForm.description}
                  onChange={e => setEventForm(f => ({ ...f, description: e.target.value }))}
                  required
                  maxLength={2000}
                />
              </label>
              <div className="form-grid">
                <label>
                  Category
                  <input
                    value={eventForm.category}
                    onChange={e => setEventForm(f => ({ ...f, category: e.target.value }))}
                    placeholder="e.g. Workshop"
                    required
                    maxLength={80}
                  />
                </label>
                <label>
                  Location
                  <input
                    value={eventForm.location}
                    onChange={e => setEventForm(f => ({ ...f, location: e.target.value }))}
                    required
                    maxLength={200}
                  />
                </label>
                <label>
                  Start date and time
                  <input
                    type="datetime-local"
                    value={eventForm.start}
                    onChange={e => setEventForm(f => ({ ...f, start: e.target.value }))}
                    required
                  />
                </label>
                <label>
                  End date and time
                  <input
                    type="datetime-local"
                    value={eventForm.end}
                    onChange={e => setEventForm(f => ({ ...f, end: e.target.value }))}
                    required
                  />
                </label>
              </div>
              <p className="muted small">Times use your device’s time zone.</p>
              <label>
                Capacity
                <input
                  type="number"
                  min={1}
                  max={100000}
                  step={1}
                  value={eventForm.capacity}
                  onChange={e => setEventForm(f => ({ ...f, capacity: e.target.value }))}
                  required
                />
              </label>
              {eventModalError && <p className="feedback" role="alert">{eventModalError}</p>}
              <button type="submit" disabled={busyKey === 'save-event'}>
                {eventModal.mode === 'edit' ? 'Save changes' : 'Create draft'}
              </button>
            </form>
          </div>
        </div>
      )}

      {participantsModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="participants-heading">
          <div className="modal-card wide">
            <header className="dialog-head">
              <h2 id="participants-heading">Participants</h2>
              <button type="button" className="secondary" onClick={() => setParticipantsModal(null)}>
                Close
              </button>
            </header>
            <p className="muted" id="participants-event">{participantsModal.event.title}</p>
            {participantsModal.loading ? (
              <p className="muted">Loading participants…</p>
            ) : participantsModal.error ? (
              <p className="feedback" role="alert">{participantsModal.error}</p>
            ) : participantsModal.bookings.length === 0 ? (
              <p className="empty">No participants have booked this event yet.</p>
            ) : (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Name</th>
                      <th scope="col">Email</th>
                      <th scope="col">Booking status</th>
                      <th scope="col">Booked at</th>
                    </tr>
                  </thead>
                  <tbody>
                    {participantsModal.bookings.map(b => (
                      <tr key={b.id}>
                        <td>{b.participantName}</td>
                        <td>{b.participantEmail}</td>
                        <td>
                          <span className={`badge ${['positive', 'warning', 'negative'][b.status]}`}>
                            {BOOKING_STATUSES[b.status]}
                          </span>
                        </td>
                        <td>{dateLabel(b.bookedAtUtc)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {reminderModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="reminder-heading">
          <div className="modal-card">
            <header className="dialog-head">
              <h2 id="reminder-heading">Send event reminder</h2>
              <button type="button" className="secondary" onClick={() => setReminderModal(null)}>
                Close
              </button>
            </header>
            <p className="muted" style={{ marginBottom: '1rem' }}>
              Notify all confirmed participants for <strong>{reminderModal.title}</strong>.
            </p>
            <form className="form-stack" onSubmit={submitReminder}>
              <label>
                Custom message (optional)
                <textarea
                  rows={3}
                  placeholder="Leave blank to send the default event date & location reminder."
                  value={reminderMessage}
                  onChange={e => setReminderMessage(e.target.value)}
                  maxLength={500}
                />
              </label>
              <button type="submit" disabled={busyKey === 'send-reminder'}>
                {busyKey === 'send-reminder' ? 'Sending…' : 'Send reminder'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
