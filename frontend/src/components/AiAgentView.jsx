import { useMemo } from 'react';
import {
  Bot,
  Gauge,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  CheckCircle2,
  Clock3,
  AlertTriangle,
  Plus,
} from 'lucide-react';
import {
  formatCurrency,
  formatDateTime,
  getAiAnalysisMeta,
  getRiskMeta,
  getStatusMeta,
} from '../utils/invoiceHelpers';

function DecisionRoutingIcon({ riskLevel }) {
  if (!riskLevel) return <Bot size={16} />;
  if (riskLevel === 'low') return <CheckCircle2 size={16} />;
  if (riskLevel === 'medium') return <Clock3 size={16} />;
  return <AlertTriangle size={16} />;
}

export default function AiAgentView({
  invoices,
  selectedInvoice,
  onSelectInvoice,
  onOpenSubmitModal,
}) {
  const activeInvoice = useMemo(() => {
    if (selectedInvoice) {
      const fresh = invoices.find((inv) => inv.id === selectedInvoice.id);
      if (fresh) return fresh;
    }
    return invoices[0] || null;
  }, [invoices, selectedInvoice]);

  const { confidence, routingTarget, provider } = getAiAnalysisMeta(activeInvoice);
  const riskMeta = getRiskMeta(activeInvoice?.risk_level);
  const statusMeta = getStatusMeta(activeInvoice?.status);
  const score = Number(activeInvoice?.risk_score || 0);
  const confidencePct = confidence !== null ? Math.round(confidence * 100) : null;

  return (
    <div className="view-stack">
      <div className="view-banner">
        <div>
          <h2>ApprovaFlow AI Risk &amp; Decision Engine</h2>
          <p>
            Inspect how the AI agent evaluates financial exposure, vendor baselines,
            duplicate anomalies, and policy guardrails for every invoice.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onOpenSubmitModal}>
          <Plus size={16} />
          <span>Run AI on New Invoice</span>
        </button>
      </div>

      {!activeInvoice ? (
        <div className="panel-card empty-panel">
          <Bot size={40} className="empty-icon-purple" />
          <h3>No invoices analyzed yet</h3>
          <p>
            Submit an invoice to watch the ApprovaFlow AI agent compute a live risk
            score, confidence metric, routing decision, and policy explanation.
          </p>
          <button type="button" className="btn btn-primary" onClick={onOpenSubmitModal}>
            <Sparkles size={16} />
            <span>Submit First Invoice</span>
          </button>
        </div>
      ) : (
        <div className="ai-agent-layout">
          <aside className="panel-card ai-selector-panel">
            <div className="ai-selector-head">
              <h3>Analyzed Invoices</h3>
              <span>{invoices.length} total</span>
            </div>
            <div className="ai-invoice-list">
              {invoices.map((inv) => {
                const invRisk = getRiskMeta(inv.risk_level);
                const isSelected = activeInvoice.id === inv.id;
                return (
                  <button
                    key={inv.id}
                    type="button"
                    className={`ai-invoice-item ${isSelected ? 'ai-invoice-item-active' : ''}`}
                    onClick={() => onSelectInvoice(inv)}
                  >
                    <div className="ai-item-top">
                      <span className="mono-text">{inv.invoice_number}</span>
                      <span className={`badge badge-${invRisk.tone}`}>
                        {invRisk.short}
                      </span>
                    </div>
                    <div className="ai-item-vendor">{inv.vendor_name}</div>
                    <div className="ai-item-bottom">
                      <span>{formatCurrency(inv.amount, inv.currency)}</span>
                      <span>Score: {Number(inv.risk_score).toFixed(1)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          <div className="ai-inspector-stack">
            <div className="ai-metrics-row">
              <div className="panel-card ai-metric-card">
                <div className="ai-metric-label">
                  <DecisionRoutingIcon riskLevel={activeInvoice.risk_level} />
                  <span>AI Decision</span>
                </div>
                <div className="ai-metric-main">
                  {activeInvoice.recommended_action}
                </div>
                <div className="ai-metric-sub">
                  <span className={`badge badge-${statusMeta.tone}`}>
                    {statusMeta.label}
                  </span>
                  {routingTarget && (
                    <span className="mono-sub">Target: {routingTarget}</span>
                  )}
                </div>
              </div>

              <div className="panel-card ai-metric-card">
                <div className="ai-metric-label">
                  <ShieldAlert size={16} />
                  <span>Risk Level &amp; Score</span>
                </div>
                <div className="ai-score-row">
                  <span className="ai-score-num">{score.toFixed(1)}</span>
                  <span className="ai-score-denom">/ 100</span>
                  <span className={`badge badge-${riskMeta.tone}`}>
                    {riskMeta.label}
                  </span>
                </div>
                <div className="progress-track">
                  <div
                    className={`progress-fill progress-${riskMeta.tone}`}
                    style={{ width: `${Math.min(100, Math.max(0, score))}%` }}
                  />
                </div>
              </div>

              <div className="panel-card ai-metric-card">
                <div className="ai-metric-label">
                  <Gauge size={16} />
                  <span>Confidence Score</span>
                </div>
                <div className="ai-score-row">
                  <span className="ai-score-num">
                    {confidencePct !== null ? `${confidencePct}%` : 'N/A'}
                  </span>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill progress-purple"
                    style={{ width: `${confidencePct ?? 0}%` }}
                  />
                </div>
                <div className="ai-metric-sub">
                  <span>{provider || 'approvaflow_rule_agent'}</span>
                </div>
              </div>
            </div>

            <div className="panel-card ai-explanation-card">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Decision Explanation</h3>
                  <p className="panel-subtitle">
                    {activeInvoice.invoice_number} • {activeInvoice.vendor_name} •{' '}
                    {formatCurrency(activeInvoice.amount, activeInvoice.currency)}
                  </p>
                </div>
                <span className="timestamp-chip">
                  Analyzed {formatDateTime(activeInvoice.created_at)}
                </span>
              </div>

              <div className="ai-summary-banner">
                <Bot size={20} />
                <p>{activeInvoice.ai_summary}</p>
              </div>

              <div className="risk-signals-grid">
                {(activeInvoice.risk_reasons || []).map((reason, idx) => (
                  <div key={idx} className="risk-signal-card">
                    <ShieldCheck size={16} />
                    <span>{reason}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
