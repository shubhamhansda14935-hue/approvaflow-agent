import { useState } from 'react';
import { Server, ShieldCheck, Bot, CheckCircle2, AlertCircle } from 'lucide-react';
import { api, getApiBaseUrl, setApiBaseUrl } from '../api/client';
import { formatDateTime, getRoleMeta } from '../utils/invoiceHelpers';

export default function SettingsView({ user, onApiBaseUpdated }) {
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl());
  const [healthState, setHealthState] = useState(null);
  const [checking, setChecking] = useState(false);

  const roleMeta = getRoleMeta(user?.role);

  async function testConnection(e) {
    e.preventDefault();
    setChecking(true);
    setApiBaseUrl(apiUrl);
    try {
      const res = await api.checkHealth();
      setHealthState({
        ok: true,
        message: `Connected: ${res.service || 'ApprovaFlow AI'} (${res.status})`,
      });
      onApiBaseUpdated?.();
    } catch (err) {
      setHealthState({
        ok: false,
        message: err.message || 'Unable to connect to backend.',
      });
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="view-stack">
      <div className="settings-grid">
        <section className="panel-card">
          <div className="section-title-icon">
            <ShieldCheck size={18} />
            <h3 className="panel-title">Active Account &amp; Role Scope</h3>
          </div>

          <dl className="meta-dl settings-dl">
            <div>
              <dt>Full Name</dt>
              <dd>{user?.full_name}</dd>
            </div>
            <div>
              <dt>Username</dt>
              <dd className="mono-text">@{user?.username}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{user?.email}</dd>
            </div>
            <div>
              <dt>Current Role</dt>
              <dd>
                <span className={`badge badge-${roleMeta.tone}`}>{roleMeta.label}</span>
              </dd>
            </div>
            <div>
              <dt>Account Created</dt>
              <dd>{formatDateTime(user?.created_at)}</dd>
            </div>
          </dl>

          <p className="settings-note">{roleMeta.description}</p>
        </section>

        <section className="panel-card">
          <div className="section-title-icon">
            <Server size={18} />
            <h3 className="panel-title">FastAPI Backend Connection</h3>
          </div>
          <p className="panel-subtitle">
            Frontend connects directly to the ApprovaFlow FastAPI service.
          </p>

          <form onSubmit={testConnection} className="settings-form">
            <div className="form-group">
              <label htmlFor="api-base-url">Backend Base URL</label>
              <input
                id="api-base-url"
                type="url"
                required
                value={apiUrl}
                onChange={(e) => setApiUrl(e.target.value)}
              />
            </div>

            {healthState && (
              <div className={`alert ${healthState.ok ? 'alert-success' : 'alert-error'}`}>
                {healthState.ok ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                <span>{healthState.message}</span>
              </div>
            )}

            <button type="submit" className="btn btn-primary" disabled={checking}>
              {checking ? 'Testing /health...' : 'Save & Test Connection'}
            </button>
          </form>
        </section>
      </div>

      <section className="panel-card">
        <div className="section-title-icon">
          <Bot size={18} />
          <h3 className="panel-title">AI Risk Routing Policy Reference</h3>
        </div>
        <div className="policy-tiers-grid">
          <div className="policy-tier policy-tier-low">
            <strong>Low Risk (&lt; 35.0)</strong>
            <span>Auto-Approved immediately by AI agent without manual review.</span>
          </div>
          <div className="policy-tier policy-tier-medium">
            <strong>Medium Risk (35.0 – 69.9)</strong>
            <span>Routed to Manager approval queue (`pending_manager`).</span>
          </div>
          <div className="policy-tier policy-tier-high">
            <strong>High Risk (&ge; 70.0)</strong>
            <span>Escalated to Admin compliance queue (`escalated_admin`).</span>
          </div>
        </div>
      </section>
    </div>
  );
}

