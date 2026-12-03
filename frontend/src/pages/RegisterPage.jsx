import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, missingPasswordRules, saveSession } from '../api';
import PasswordField from '../components/PasswordField';

export default function RegisterPage() {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('Participant');
  const [feedbackState, setFeedbackState] = useState({ message: '', isError: true });
  const [busy, setBusy] = useState(false);

  const missing = missingPasswordRules(password);
  const passwordHint = password.length === 0
    ? 'Use 8 or more characters, an uppercase letter, a lowercase letter, and a digit.'
    : missing.length > 0
      ? `Still needed: ${missing.join(', ')}.`
      : 'Meets the password requirements.';

  async function handleSubmit(event) {
    event.preventDefault();
    setFeedbackState({ message: '', isError: true });

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    if (trimmedName.length < 2) {
      setFeedbackState({ message: 'Full name must be at least 2 characters.', isError: true });
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setFeedbackState({ message: 'Enter a valid email address.', isError: true });
      return;
    }
    if (missing.length > 0) {
      setFeedbackState({ message: `Your password needs ${missing.join(', ')}.`, isError: true });
      return;
    }

    setBusy(true);
    try {
      const session = await api('/auth/register', {
        method: 'POST',
        body: { fullName: trimmedName, email: trimmedEmail, password, role },
        authenticated: false
      });

      if (!session.isApproved || !session.token) {
        setFullName('');
        setEmail('');
        setPassword('');
        setRole('Participant');
        setFeedbackState({
          message: session.message || 'Your Event Organiser account has been created and is pending SuperAdmin approval.',
          isError: false
        });
        return;
      }

      saveSession(session);
      navigate('/', { replace: true });
    } catch (err) {
      setFeedbackState({ message: err.message, isError: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <main className="auth-shell">
        <aside className="ticket">
          <p className="brand">
            <span className="brand-mark" aria-hidden="true">X</span> XYZ Events
          </p>
          <div>
            <h1>
              Make room
              <br />
              for what’s next.
            </h1>
            <p>Join as a participant to book events or as an organiser to run them.</p>
          </div>
          <p className="ticket-footer">XYZ Events Pvt Ltd</p>
        </aside>

        <section className="auth-content" aria-labelledby="auth-heading">
          <h2 id="auth-heading">Create an account</h2>
          <p className="muted">
            Already registered? <Link to="/login">Sign in</Link>
          </p>

          <form className="form-stack" onSubmit={handleSubmit} noValidate>
            <label>
              Full name
              <input
                value={fullName}
                onChange={e => setFullName(e.target.value)}
                autoComplete="name"
                required
                minLength={2}
                maxLength={100}
              />
            </label>

            <label>
              Email address
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                autoComplete="username"
                required
              />
            </label>

            <PasswordField
              id="reg-password"
              label="Password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete="new-password"
              required
              minLength={8}
              describedBy="password-hint"
            />

            <p id="password-hint" className="muted small" aria-live="polite">
              {passwordHint}
            </p>

            <label>
              Role
              <select value={role} onChange={e => setRole(e.target.value)}>
                <option value="Participant">Participant</option>
                <option value="EventOrganiser">Event organiser</option>
              </select>
            </label>
            <p className="muted small">
              Event organiser accounts require SuperAdmin approval before signing in.
            </p>

            {feedbackState.message && (
              <p className={`feedback${feedbackState.isError ? '' : ' success'}`} role="alert">
                {feedbackState.message}
              </p>
            )}

            <button type="submit" disabled={busy}>
              {busy ? 'Creating account…' : 'Create account'}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
