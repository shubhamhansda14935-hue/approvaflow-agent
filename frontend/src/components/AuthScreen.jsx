import { useEffect, useState } from 'react';
import {
  Sparkles,
  LogIn,
  UserPlus,
  ShieldCheck,
  Server,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { api, getApiBaseUrl } from '../api/client';

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('employee');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [health, setHealth] = useState({ status: 'checking', label: 'Checking API...' });

  useEffect(() => {
    let active = true;
    api
      .checkHealth()
      .then((res) => {
        if (!active) return;
        setHealth({
          status: 'online',
          label: `${res.service || 'ApprovaFlow AI'} Connected (${getApiBaseUrl()})`,
        });
      })
      .catch(() => {
        if (!active) return;
        setHealth({
          status: 'offline',
          label: `Backend unreachable at ${getApiBaseUrl()}`,
        });
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);

    try {
      if (mode === 'register') {
        await api.registerUser({
          username,
          email,
          full_name: fullName,
          password,
          role,
        });
        const tokenPayload = await api.loginUser({
          username,
          password,
        });
        onAuthenticated(tokenPayload);
      } else {
        const tokenPayload = await api.loginUser({
          username,
          password,
        });
        onAuthenticated(tokenPayload);
      }
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-hero">
        <div className="auth-brand">
          <div className="brand-mark brand-mark-lg">
            <Sparkles size={24} />
          </div>
          <div>
            <h1>ApprovaFlow AI</h1>
            <p>AI-Powered Workflow &amp; Business Automation</p>
          </div>
        </div>

        <div className="auth-hero-copy">
          <h2>Intelligent invoice triage, risk scoring, and role-based approvals.</h2>
          <p>
            Every invoice submitted is analyzed in real time by the ApprovaFlow AI
            agent, scored for financial &amp; policy risk, and automatically routed
            across Employee, Manager, and Admin workflows.
          </p>
        </div>

        <div className="auth-feature-list">
          <div className="auth-feature-item">
            <ShieldCheck size={18} />
            <div>
              <strong>Role-Based Governance</strong>
              <span>Employee submission, Manager approvals &amp; Admin escalation control</span>
            </div>
          </div>
          <div className="auth-feature-item">
            <Sparkles size={18} />
            <div>
              <strong>Transparent AI Explanations</strong>
              <span>Risk score, confidence metric &amp; itemized audit trail per invoice</span>
            </div>
          </div>
        </div>

        <div className={`api-status-pill api-status-${health.status}`}>
          <Server size={14} />
          <span>{health.label}</span>
        </div>
      </div>

      <div className="auth-card-wrap">
        <div className="auth-card">
          <div className="auth-tabs">
            <button
              type="button"
              className={`auth-tab ${mode === 'login' ? 'auth-tab-active' : ''}`}
              onClick={() => {
                setMode('login');
                setError('');
              }}
            >
              <LogIn size={15} />
              <span>Sign In</span>
            </button>
            <button
              type="button"
              className={`auth-tab ${mode === 'register' ? 'auth-tab-active' : ''}`}
              onClick={() => {
                setMode('register');
                setError('');
              }}
            >
              <UserPlus size={15} />
              <span>Create Account</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="auth-form">
            <div className="form-group">
              <label htmlFor="auth-username">
                {mode === 'login' ? 'Username or Email' : 'Username'}
              </label>
              <input
                id="auth-username"
                type="text"
                required
                minLength={3}
                placeholder={mode === 'login' ? 'jdoe or jdoe@company.com' : 'jdoe'}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>

            {mode === 'register' && (
              <>
                <div className="form-group">
                  <label htmlFor="auth-fullname">Full Name</label>
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    minLength={2}
                    placeholder="Jane Doe"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="auth-email">Work Email</label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    placeholder="jdoe@approvaflow.ai"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="auth-role">Workspace Role</label>
                  <select
                    id="auth-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                  >
                    <option value="employee">Employee (Submit &amp; Track)</option>
                    <option value="manager">Manager (Approve Pending Queue)</option>
                    <option value="admin">Admin (Escalations &amp; User Control)</option>
                  </select>
                </div>
              </>
            )}

            <div className="form-group">
              <label htmlFor="auth-password">Password</label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={mode === 'register' ? 6 : 1}
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {error && (
              <div className="alert alert-error">
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            {notice && (
              <div className="alert alert-success">
                <CheckCircle2 size={16} />
                <span>{notice}</span>
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={loading}
            >
              {loading
                ? 'Authenticating...'
                : mode === 'register'
                ? 'Create Account & Enter Dashboard'
                : 'Sign In to Dashboard'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

