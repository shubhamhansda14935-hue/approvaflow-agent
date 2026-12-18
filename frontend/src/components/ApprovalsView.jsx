import { useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Clock3,
  AlertTriangle,
  ShieldAlert,
  Eye,
} from 'lucide-react';
import {
  canUserDecideInvoice,
  formatCurrency,
  formatDate,
  getRiskMeta,
  getStatusMeta,
} from '../utils/invoiceHelpers';

export default function ApprovalsView({
  invoices,
  user,
  onDecision,
  onInspectInvoice,
  actionLoadingId,
}) {
  const [comments, setComments] = useState({});
  const [errors, setErrors] = useState({});

  const pendingQueue = invoices.filter(
    (inv) => inv.status === 'pending_manager' || inv.status === 'escalated_admin'
  );
  const finalizedInvoices = invoices.filter(
    (inv) => inv.status === 'approved' || inv.status === 'rejected'
  );

  async function submitDecision(invoiceId, decision) {
    setErrors((prev) => ({ ...prev, [invoiceId]: '' }));
    try {
      await onDecision(invoiceId, decision, comments[invoiceId] || '');
      setComments((prev) => ({ ...prev, [invoiceId]: '' }));
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        [invoiceId]: err.message || 'Action failed.',
      }));
    }
  }

  return (
    <div className="view-stack">
      <div className="view-banner">
        <div>
          <h2>Approval Management Queue</h2>
          <p>
            {user?.role === 'admin'
              ? 'Review Manager-routed invoices and High-Risk Admin Escalations.'
              : user?.role === 'manager'
              ? 'Approve or reject Medium-Risk invoices routed to Managers.'
              : 'Read-only status view of your invoices currently awaiting review.'}
          </p>
        </div>
        <div className="queue-summary-pills">
          <span className="badge badge-warning">
            <Clock3 size={13} /> {pendingQueue.filter((i) => i.status === 'pending_manager').length} Manager Pending
          </span>
          <span className="badge badge-danger">
            <AlertTriangle size={13} /> {pendingQueue.filter((i) => i.status === 'escalated_admin').length} Admin Escalated
          </span>
        </div>
      </div>

      {pendingQueue.length === 0 ? (
        <div className="panel-card empty-panel">
          <CheckCircle2 size={38} className="empty-icon-green" />
          <h3>Approval queue is clear</h3>
          <p>There are no pending or escalated invoices requiring review right now.</p>
        </div>
      ) : (
        <div className="approval-cards-grid">
          {pendingQueue.map((invoice) => {
            const riskMeta = getRiskMeta(invoice.risk_level);
            const statusMeta = getStatusMeta(invoice.status);
            const permission = canUserDecideInvoice(user, invoice);
            const isBusy = actionLoadingId === invoice.id;

            return (
              <article key={invoice.id} className="panel-card approval-card">
                <div className="approval-card-top">
                  <div>
                    <span className="mono-text">{invoice.invoice_number}</span>
                    <h3>{invoice.vendor_name}</h3>
                    <p className="approval-sub">
                      {invoice.category}
                      {invoice.department ? ` • ${invoice.department}` : ''} •{' '}
                      {formatDate(invoice.invoice_date)}
                    </p>
                  </div>
                  <div className="approval-amount-col">
                    <span className="approval-amount">
                      {formatCurrency(invoice.amount, invoice.currency)}
                    </span>
                    <div className="approval-badges">
                      <span className={`badge badge-${riskMeta.tone}`}>
                        {riskMeta.short} ({Number(invoice.risk_score).toFixed(1)})
                      </span>
                      <span className={`badge badge-${statusMeta.tone}`}>
                        {statusMeta.label}
                      </span>
                    </div>
                  </div>
                </div>

                <p className="approval-ai-summary">{invoice.ai_summary}</p>

                <div className="approval-meta-row">
                  <span>
                    Submitted by:{' '}
                    <strong>{invoice.submitted_by?.full_name || invoice.submitted_by?.username}</strong>
                  </span>
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => onInspectInvoice(invoice)}
                  >
                    <Eye size={14} /> Inspect full history
                  </button>
                </div>

                {permission.allowed ? (
                  <div className="approval-controls">
                    <input
                      type="text"
                      placeholder="Add approval or rejection comment (optional)..."
                      value={comments[invoice.id] || ''}
                      onChange={(e) =>
                        setComments((prev) => ({
                          ...prev,
                          [invoice.id]: e.target.value,
                        }))
                      }
                    />
                    {errors[invoice.id] && (
                      <div className="inline-error">{errors[invoice.id]}</div>
                    )}
                    <div className="approval-btn-row">
                      <button
                        type="button"
                        className="btn btn-success"
                        disabled={isBusy}
                        onClick={() => submitDecision(invoice.id, 'approve')}
                      >
                        <CheckCircle2 size={15} />
                        <span>{isBusy ? 'Processing...' : 'Approve'}</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger"
                        disabled={isBusy}
                        onClick={() => submitDecision(invoice.id, 'reject')}
                      >
                        <XCircle size={15} />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="approval-locked-banner">
                    <ShieldAlert size={15} />
                    <span>{permission.reason}</span>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {finalizedInvoices.length > 0 && (
        <section className="panel-card">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Recent Finalized Decisions</h3>
              <p className="panel-subtitle">
                Approved and rejected invoices including AI auto-approvals
              </p>
            </div>
          </div>
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Invoice ID</th>
                  <th>Vendor</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Reviewer</th>
                  <th>Comment</th>
                </tr>
              </thead>
              <tbody>
                {finalizedInvoices.slice(0, 8).map((inv) => {
                  const statusMeta = getStatusMeta(inv.status);
                  return (
                    <tr
                      key={inv.id}
                      className="table-row-clickable"
                      onClick={() => onInspectInvoice(inv)}
                    >
                      <td className="mono-text">{inv.invoice_number}</td>
                      <td>{inv.vendor_name}</td>
                      <td className="amount-text">
                        {formatCurrency(inv.amount, inv.currency)}
                      </td>
                      <td>
                        <span className={`badge badge-${statusMeta.tone}`}>
                          {statusMeta.label}
                        </span>
                      </td>
                      <td>
                        {inv.is_auto_approved
                          ? 'AI Auto-Approve'
                          : inv.reviewed_by?.full_name || inv.reviewed_by?.username || '—'}
                      </td>
                      <td className="cell-secondary">{inv.review_comment || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

