import { useState } from 'react';
import {
  X,
  Bot,
  CheckCircle2,
  XCircle,
  ShieldAlert,
  Clock,
  Activity,
} from 'lucide-react';
import {
  canUserDecideInvoice,
  formatCurrency,
  formatDate,
  formatDateTime,
  getAiAnalysisMeta,
  getRiskMeta,
  getStatusMeta,
} from '../utils/invoiceHelpers';

export default function InvoiceDetailModal({
  invoice,
  user,
  onClose,
  onDecision,
  actionLoading,
}) {
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');

  if (!invoice) return null;

  const riskMeta = getRiskMeta(invoice.risk_level);
  const statusMeta = getStatusMeta(invoice.status);
  const { confidence, provider } = getAiAnalysisMeta(invoice);
  const permission = canUserDecideInvoice(user, invoice);

  async function handleAction(decision) {
    setError('');
    try {
      await onDecision(invoice.id, decision, comment);
      setComment('');
    } catch (err) {
      setError(err.message || 'Unable to submit decision.');
    }
  }

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="invoice-detail-title">
      <div className="modal-card modal-xl">
        <div className="modal-header">
          <div>
            <div className="detail-badges-row">
              <span className="mono-pill">{invoice.invoice_number}</span>
              <span className={`badge badge-${statusMeta.tone}`}>
                {statusMeta.label}
              </span>
              <span className={`badge badge-${riskMeta.tone}`}>
                {riskMeta.label} ({Number(invoice.risk_score).toFixed(1)}/100)
              </span>
            </div>
            <h2 id="invoice-detail-title">{invoice.vendor_name}</h2>
            <p>
              Submitted by{' '}
              <strong>{invoice.submitted_by?.full_name || invoice.submitted_by?.username}</strong>{' '}
              on {formatDateTime(invoice.created_at)}
            </p>
          </div>

          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="detail-body">
          <div className="detail-grid">
            <div className="detail-section">
              <h3>Invoice Metadata</h3>
              <dl className="meta-dl">
                <div>
                  <dt>Amount</dt>
                  <dd className="amount-text">
                    {formatCurrency(invoice.amount, invoice.currency)}
                  </dd>
                </div>
                <div>
                  <dt>Category</dt>
                  <dd>{invoice.category}</dd>
                </div>
                <div>
                  <dt>Department</dt>
                  <dd>{invoice.department || '—'}</dd>
                </div>
                <div>
                  <dt>Payment Method</dt>
                  <dd>{invoice.payment_method}</dd>
                </div>
                <div>
                  <dt>Invoice Date</dt>
                  <dd>{formatDate(invoice.invoice_date)}</dd>
                </div>
                <div>
                  <dt>Due Date</dt>
                  <dd>{formatDate(invoice.due_date)}</dd>
                </div>
                <div>
                  <dt>Vendor Tax ID</dt>
                  <dd>{invoice.vendor_tax_id || 'Not provided'}</dd>
                </div>
                <div>
                  <dt>Urgent Flag</dt>
                  <dd>{invoice.is_urgent ? 'Yes (Rush)' : 'Standard'}</dd>
                </div>
              </dl>

              <div className="description-box">
                <span className="box-label">Description</span>
                <p>{invoice.description}</p>
              </div>
            </div>

            <div className="detail-section ai-highlight-box">
              <div className="ai-box-header">
                <div className="ai-title-wrap">
                  <Bot size={18} />
                  <h3>AI Agent Evaluation</h3>
                </div>
                {confidence !== null && (
                  <span className="confidence-pill">
                    Confidence: {Math.round(confidence * 100)}%
                  </span>
                )}
              </div>

              <div className="ai-decision-line">
                <span>Recommended Action</span>
                <strong>{invoice.recommended_action}</strong>
              </div>

              <p className="ai-summary-copy">{invoice.ai_summary}</p>

              <div className="risk-factors-wrap">
                <span className="box-label">Risk Signals Detected</span>
                <ul className="risk-factors-list">
                  {(invoice.risk_reasons || []).map((reason, idx) => (
                    <li key={idx}>
                      <ShieldAlert size={14} />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {provider && (
                <div className="ai-provider-note">Engine: {provider}</div>
              )}
            </div>
          </div>

          <div className="detail-section">
            <div className="section-title-icon">
              <Activity size={16} />
              <h3>Audit &amp; Activity Trail</h3>
            </div>
            <div className="timeline-list">
              {(invoice.activities || []).map((act) => (
                <div key={act.id} className="timeline-item">
                  <div className="timeline-dot" />
                  <div className="timeline-content">
                    <div className="timeline-top">
                      <strong>{act.action.replace(/_/g, ' ')}</strong>
                      <span>
                        <Clock size={12} /> {formatDateTime(act.created_at)}
                      </span>
                    </div>
                    <p>{act.details}</p>
                    <small>
                      Actor: {act.actor_username || act.actor_role}
                      {act.new_status ? ` • Status → ${act.new_status}` : ''}
                    </small>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {(user?.role === 'manager' || user?.role === 'admin') && (
            <div className="decision-panel">
              <h3>Approval Decision</h3>
              {permission.allowed ? (
                <>
                  <textarea
                    rows={2}
                    placeholder="Optional review comment (stored in audit history)..."
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                  />
                  {error && <p className="inline-error">{error}</p>}
                  <div className="decision-buttons">
                    <button
                      type="button"
                      className="btn btn-success"
                      disabled={actionLoading}
                      onClick={() => handleAction('approve')}
                    >
                      <CheckCircle2 size={16} />
                      <span>Approve Invoice</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger"
                      disabled={actionLoading}
                      onClick={() => handleAction('reject')}
                    >
                      <XCircle size={16} />
                      <span>Reject Invoice</span>
                    </button>
                  </div>
                </>
              ) : (
                <p className="decision-locked-note">{permission.reason}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

