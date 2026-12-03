import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DEMO_ACCOUNTS, api, saveSession } from '../api';
import PasswordField from '../components/PasswordField';

export default function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }

    setBusy(true);
    try {
      const session = await api('/auth/login', {
        method: 'POST',
        body: { email: trimmed, password },
        authenticated: false
      });
      saveSession(session);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function fillDemo(role) {
    const [demoEmail, demoPassword] = DEMO_ACCOUNTS[role];
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError('');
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
              Good events
              <br />
              bring us together.
            </h1>
            <p>Discover what’s on, reserve a seat, or run your next event.</p>
          </div>
          <p className="ticket-footer">XYZ Events Pvt Ltd</p>
        </aside>

        <section className="auth-content" aria-labelledby="auth-heading">
          <h2 id="auth-heading">Sign in</h2>
          <p className="muted">
            New to XYZ Events? <Link to="/register">Create an account</Link>
          </p>

          <form className="form-stack" onSubmit={handleSubmit} noValidate>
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
              id="login-password"
              label="Password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />

            {error && (
              <p className="feedback" role="alert">
                {error}
              </p>
            )}

            <button type="submit" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <div className="demo">
            <h3>Try a demo account</h3>
            <div className="actions">
              {Object.keys(DEMO_ACCOUNTS).map(role => (
                <button
                  key={role}
                  type="button"
                  className="secondary"
                  onClick={() => fillDemo(role)}
                >
                  {role}
                </button>
              ))}
            </div>
            <p className="muted small">Choose a role to fill in its credentials.</p>
          </div>
        </section>
      </main>
    </div>
  );
}
