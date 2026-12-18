import { Search, Filter, Eye, ArrowUpRight, FileText } from 'lucide-react';
import {
  formatCurrency,
  formatDate,
  getRiskMeta,
  getStatusMeta,
} from '../utils/invoiceHelpers';

export default function InvoiceTable({
  invoices,
  loading,
  filters,
  onFilterChange,
  onSelectInvoice,
  selectedInvoiceId,
  compact = false,
  title = 'Invoices',
  subtitle,
}) {
  return (
    <section className="panel-card">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">{title}</h2>
          {subtitle && <p className="panel-subtitle">{subtitle}</p>}
        </div>

        {!compact && onFilterChange && (
          <div className="table-controls">
            <div className="search-input-wrap">
              <Search size={15} />
              <input
                type="text"
                placeholder="Search vendor..."
                value={filters?.vendor_name || ''}
                onChange={(e) =>
                  onFilterChange({ ...filters, vendor_name: e.target.value })
                }
              />
            </div>

            <div className="select-wrap">
              <Filter size={14} />
              <select
                aria-label="Filter by status"
                value={filters?.status || ''}
                onChange={(e) =>
                  onFilterChange({ ...filters, status: e.target.value })
                }
              >
                <option value="">All Statuses</option>
                <option value="approved">Approved</option>
                <option value="pending_manager">Pending Manager</option>
                <option value="escalated_admin">Escalated Admin</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>

            <div className="select-wrap">
              <select
                aria-label="Filter by risk level"
                value={filters?.risk_level || ''}
                onChange={(e) =>
                  onFilterChange({ ...filters, risk_level: e.target.value })
                }
              >
                <option value="">All Risk Levels</option>
                <option value="low">Low Risk</option>
                <option value="medium">Medium Risk</option>
                <option value="high">High Risk</option>
              </select>
            </div>
          </div>
        )}
      </div>

      <div className="table-responsive">
        <table className="data-table">
          <thead>
            <tr>
              <th>Invoice ID</th>
              <th>Vendor</th>
              <th>Amount</th>
              <th>Risk Level</th>
              <th>Status</th>
              <th>Date</th>
              <th className="th-actions">Inspect</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="table-empty-cell">
                  <div className="loading-inline">
                    <span className="spinner" />
                    <span>Loading invoices from ApprovaFlow API...</span>
                  </div>
                </td>
              </tr>
            ) : invoices.length === 0 ? (
              <tr>
                <td colSpan={7} className="table-empty-cell">
                  <div className="empty-state-inline">
                    <FileText size={28} />
                    <div>
                      <strong>No invoices found</strong>
                      <p>Submit a new invoice or adjust your filters to view workflow items.</p>
                    </div>
                  </div>
                </td>
              </tr>
            ) : (
              invoices.map((invoice) => {
                const riskMeta = getRiskMeta(invoice.risk_level);
                const statusMeta = getStatusMeta(invoice.status);
                const isSelected = selectedInvoiceId === invoice.id;

                return (
                  <tr
                    key={invoice.id}
                    className={`table-row-clickable ${isSelected ? 'row-selected' : ''}`}
                    onClick={() => onSelectInvoice?.(invoice)}
                  >
                    <td>
                      <div className="cell-primary mono-text">
                        {invoice.invoice_number}
                      </div>
                      <div className="cell-secondary">#{invoice.id}</div>
                    </td>
                    <td>
                      <div className="cell-primary">{invoice.vendor_name}</div>
                      <div className="cell-secondary">
                        {invoice.category}
                        {invoice.department ? ` • ${invoice.department}` : ''}
                      </div>
                    </td>
                    <td>
                      <div className="cell-primary amount-text">
                        {formatCurrency(invoice.amount, invoice.currency)}
                      </div>
                      <div className="cell-secondary">{invoice.payment_method}</div>
                    </td>
                    <td>
                      <div className="risk-cell">
                        <span className={`badge badge-${riskMeta.tone}`}>
                          {riskMeta.short}
                        </span>
                        <span className="risk-score-chip">
                          {Number(invoice.risk_score).toFixed(1)}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className={`badge badge-${statusMeta.tone}`}>
                        {statusMeta.label}
                      </span>
                    </td>
                    <td>
                      <div className="cell-primary">
                        {formatDate(invoice.invoice_date)}
                      </div>
                      {invoice.is_auto_approved && (
                        <div className="cell-secondary text-purple">Auto-approved</div>
                      )}
                    </td>
                    <td className="td-actions">
                      <button
                        type="button"
                        className="icon-action-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectInvoice?.(invoice);
                        }}
                        title="Inspect AI analysis & history"
                      >
                        <Eye size={15} />
                        <ArrowUpRight size={13} />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

