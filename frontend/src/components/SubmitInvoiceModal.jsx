import { useState } from 'react';
import { X, Sparkles, AlertCircle, Send } from 'lucide-react';
import { api } from '../api/client';

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export default function SubmitInvoiceModal({ isOpen, onClose, onCreated }) {
  const [form, setForm] = useState({
    invoice_number: '',
    vendor_name: '',
    vendor_tax_id: '',
    category: 'software',
    description: '',
    amount: '',
    currency: 'USD',
    invoice_date: todayIso(),
    due_date: '',
    department: 'Engineering',
    payment_method: 'bank_transfer',
    is_urgent: false,
    attachment_url: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  function applyPreset(preset) {
    const today = todayIso();
    if (preset === 'low') {
      setForm({
        invoice_number: '',
        vendor_name: 'Notion Labs',
        vendor_tax_id: 'US-84-2104882',
        category: 'software',
        description: 'Monthly workspace team subscription renewal for product engineering.',
        amount: '420',
        currency: 'USD',
        invoice_date: today,
        due_date: '',
        department: 'Engineering',
        payment_method: 'bank_transfer',
        is_urgent: false,
        attachment_url: '',
      });
    } else if (preset === 'medium') {
      setForm({
        invoice_number: '',
        vendor_name: 'Apex Advisory Group',
        vendor_tax_id: '',
        category: 'consulting',
        description: 'Quarterly operations audit and compliance readiness consulting.',
        amount: '8500',
        currency: 'USD',
        invoice_date: today,
        due_date: '',
        department: 'Operations',
        payment_method: 'wire_transfer',
        is_urgent: false,
        attachment_url: '',
      });
    } else if (preset === 'high') {
      setForm({
        invoice_number: '',
        vendor_name: 'Offshore Rapid Holdings',
        vendor_tax_id: '',
        category: 'miscellaneous',
        description: 'Urgent wire override required for confidential executive retainer.',
        amount: '48000',
        currency: 'USD',
        invoice_date: today,
        due_date: '',
        department: 'Executive',
        payment_method: 'wire',
        is_urgent: true,
        attachment_url: '',
      });
    }
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const payload = {
        invoice_number: form.invoice_number.trim() || null,
        vendor_name: form.vendor_name.trim(),
        vendor_tax_id: form.vendor_tax_id.trim() || null,
        category: form.category.trim(),
        description: form.description.trim(),
        amount: Number(form.amount),
        currency: form.currency.trim().toUpperCase() || 'USD',
        invoice_date: form.invoice_date,
        due_date: form.due_date || null,
        department: form.department.trim() || null,
        payment_method: form.payment_method,
        is_urgent: Boolean(form.is_urgent),
        attachment_url: form.attachment_url.trim() || null,
      };

      const created = await api.submitInvoice(payload);
      onCreated?.(created);
      onClose();
      setForm({
        invoice_number: '',
        vendor_name: '',
        vendor_tax_id: '',
        category: 'software',
        description: '',
        amount: '',
        currency: 'USD',
        invoice_date: todayIso(),
        due_date: '',
        department: 'Engineering',
        payment_method: 'bank_transfer',
        is_urgent: false,
        attachment_url: '',
      });
    } catch (err) {
      setError(err.message || 'Failed to submit invoice.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="submit-invoice-title">
      <div className="modal-card modal-lg">
        <div className="modal-header">
          <div>
            <h2 id="submit-invoice-title">Submit Invoice for AI Analysis</h2>
            <p>The ApprovaFlow AI agent will score risk and route approval automatically.</p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="preset-bar">
          <span className="preset-label">
            <Sparkles size={14} /> Quick fill scenario:
          </span>
          <button type="button" className="btn-chip" onClick={() => applyPreset('low')}>
            Low Risk (Auto-Approve)
          </button>
          <button type="button" className="btn-chip" onClick={() => applyPreset('medium')}>
            Medium Risk (Manager)
          </button>
          <button type="button" className="btn-chip" onClick={() => applyPreset('high')}>
            High Risk (Admin Escalation)
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <div className="form-grid-2">
            <div className="form-group">
              <label htmlFor="inv-vendor">Vendor Name *</label>
              <input
                id="inv-vendor"
                type="text"
                required
                minLength={2}
                placeholder="Acme Cloud Services"
                value={form.vendor_name}
                onChange={(e) => setForm({ ...form, vendor_name: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label htmlFor="inv-number">Invoice Number (optional)</label>
              <input
                id="inv-number"
                type="text"
                placeholder="Auto-generated if blank"
                value={form.invoice_number}
                onChange={(e) => setForm({ ...form, invoice_number: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label htmlFor="inv-amount">Amount *</label>
              <input
                id="inv-amount"
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="450.00"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label htmlFor="inv-currency">Currency *</label>
              <input
                id="inv-currency"
                type="text"
                maxLength={3}
                minLength={3}
                required
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })}
              />
            </div>

            <div className="form-group">
              <label htmlFor="inv-category">Category *</label>
              <select
                id="inv-category"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                <option value="software">Software / SaaS</option>
                <option value="infrastructure">Cloud Infrastructure</option>
                <option value="marketing">Marketing</option>
                <option value="travel">Travel &amp; Lodging</option>
                <option value="consulting">Consulting (High Scrutiny)</option>
                <option value="legal">Legal (High Scrutiny)</option>
                <option value="executive">Executive (High Scrutiny)</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="inv-payment">Payment Method *</label>
              <select
                id="inv-payment"
                value={form.payment_method}
                onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
              >
                <option value="bank_transfer">Bank Transfer (ACH)</option>
                <option value="corporate_card">Corporate Card</option>
                <option value="wire_transfer">Wire Transfer</option>
                <option value="check">Check</option>
                <option value="crypto">Cryptocurrency</option>
                <option value="gift_card">Gift Card</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="inv-date">Invoice Date *</label>
              <input
                id="inv-date"
                type="date"
                required
                value={form.invoice_date}
                onChange={(e) => setForm({ ...form, invoice_date: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label htmlFor="inv-due">Due Date (optional)</label>
              <input
                id="inv-due"
                type="date"
                value={form.due_date}
                onChange={(e) => setForm({ ...form, due_date: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label htmlFor="inv-tax">Vendor Tax ID (optional)</label>
              <input
                id="inv-tax"
                type="text"
                placeholder="US-94-3829104"
                value={form.vendor_tax_id}
                onChange={(e) => setForm({ ...form, vendor_tax_id: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label htmlFor="inv-dept">Department (optional)</label>
              <input
                id="inv-dept"
                type="text"
                placeholder="Engineering"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="inv-desc">Description *</label>
            <textarea
              id="inv-desc"
              rows={3}
              required
              minLength={5}
              placeholder="Annual SaaS subscription renewal for engineering analytics..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={form.is_urgent}
              onChange={(e) => setForm({ ...form, is_urgent: e.target.checked })}
            />
            <span>Flag as urgent / rush payment</span>
          </label>

          {error && (
            <div className="alert alert-error">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              <Send size={15} />
              <span>{loading ? 'Analyzing & Submitting...' : 'Submit Invoice'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

