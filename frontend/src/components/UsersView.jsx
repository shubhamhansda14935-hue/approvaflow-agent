import { useState } from 'react';
import { Shield, Users as UsersIcon, RefreshCw, AlertCircle } from 'lucide-react';
import { formatDate, getRoleMeta } from '../utils/invoiceHelpers';

export default function UsersView({
  currentUser,
  users,
  loading,
  error,
  onRefresh,
  onUpdateRole,
}) {
  const [updatingId, setUpdatingId] = useState(null);
  const [feedback, setFeedback] = useState('');

  if (currentUser?.role !== 'admin') {
    const roleMeta = getRoleMeta(currentUser?.role);
    return (
      <div className="panel-card empty-panel">
        <Shield size={40} className="empty-icon-purple" />
        <h3>Admin Role Required</h3>
        <p>
          You are signed in as <strong>{roleMeta.label}</strong>. The{' '}
          <code>/users</code> directory and role governance controls are restricted to{' '}
          <strong>Admin</strong> accounts by the FastAPI backend.
        </p>
      </div>
    );
  }

  async function handleRoleChange(userId, newRole) {
    setUpdatingId(userId);
    setFeedback('');
    try {
      await onUpdateRole(userId, newRole);
      setFeedback('User role updated successfully.');
    } catch (err) {
      setFeedback(err.message || 'Failed to update role.');
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="view-stack">
      <div className="view-banner">
        <div>
          <h2>User &amp; Role Management</h2>
          <p>Manage Employee, Manager, and Admin permissions across ApprovaFlow AI.</p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={onRefresh} disabled={loading}>
          <RefreshCw size={15} className={loading ? 'spin' : ''} />
          <span>Refresh Directory</span>
        </button>
      </div>

      {error && (
        <div className="alert alert-error">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {feedback && <div className="alert alert-info">{feedback}</div>}

      <section className="panel-card">
        <div className="panel-header">
          <div className="section-title-icon">
            <UsersIcon size={18} />
            <h3 className="panel-title">Registered Accounts ({users.length})</h3>
          </div>
        </div>

        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>User</th>
                <th>Email</th>
                <th>Status</th>
                <th>Created</th>
                <th>Role Assignment</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="table-empty-cell">
                    Loading user directory...
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const roleMeta = getRoleMeta(u.role);
                  return (
                    <tr key={u.id}>
                      <td className="mono-text">#{u.id}</td>
                      <td>
                        <div className="cell-primary">{u.full_name}</div>
                        <div className="cell-secondary">@{u.username}</div>
                      </td>
                      <td>{u.email}</td>
                      <td>
                        <span className={`badge ${u.is_active ? 'badge-success' : 'badge-muted'}`}>
                          {u.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td>{formatDate(u.created_at)}</td>
                      <td>
                        <div className="role-select-cell">
                          <span className={`badge badge-${roleMeta.tone}`}>
                            {roleMeta.label}
                          </span>
                          <select
                            aria-label={`Change role for ${u.username}`}
                            value={u.role}
                            disabled={updatingId === u.id}
                            onChange={(e) => handleRoleChange(u.id, e.target.value)}
                          >
                            <option value="employee">Employee</option>
                            <option value="manager">Manager</option>
                            <option value="admin">Admin</option>
                          </select>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

