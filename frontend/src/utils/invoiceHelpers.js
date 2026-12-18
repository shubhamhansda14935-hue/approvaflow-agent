export function formatCurrency(amount, currency = 'USD') {
  const numeric = Number(amount || 0);
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
      maximumFractionDigits: 2,
    }).format(numeric);
  } catch {
    return `${currency || 'USD'} ${numeric.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
}

export function formatDate(value) {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateTime(value) {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getAiAnalysisMeta(invoice) {
  if (!invoice) {
    return {
      confidence: null,
      routingTarget: null,
      provider: null,
    };
  }

  const aiActivity = Array.isArray(invoice.activities)
    ? invoice.activities.find((act) => act.action === 'ai_risk_analyzed')
    : null;

  const meta = aiActivity?.metadata_json || {};
  const confidence =
    typeof meta.confidence === 'number' ? meta.confidence : null;
  const routingTarget =
    typeof meta.routing_target === 'string' ? meta.routing_target : null;
  const provider =
    typeof meta.analysis_provider === 'string' ? meta.analysis_provider : null;

  return { confidence, routingTarget, provider };
}

export function getStatusMeta(status) {
  switch (status) {
    case 'approved':
      return { label: 'Approved', tone: 'success' };
    case 'pending_manager':
      return { label: 'Pending Manager', tone: 'warning' };
    case 'escalated_admin':
      return { label: 'Escalated Admin', tone: 'danger' };
    case 'rejected':
      return { label: 'Rejected', tone: 'muted' };
    default:
      return { label: status || 'Unknown', tone: 'muted' };
  }
}

export function getRiskMeta(riskLevel) {
  switch (riskLevel) {
    case 'low':
      return { label: 'Low Risk', short: 'Low', tone: 'success' };
    case 'medium':
      return { label: 'Medium Risk', short: 'Medium', tone: 'warning' };
    case 'high':
      return { label: 'High Risk', short: 'High', tone: 'danger' };
    default:
      return { label: riskLevel || 'Unknown', short: 'Unknown', tone: 'muted' };
  }
}

export function getRoleMeta(role) {
  switch (role) {
    case 'admin':
      return {
        label: 'Admin',
        description: 'Full visibility, escalation overrides & user governance',
        tone: 'purple',
      };
    case 'manager':
      return {
        label: 'Manager',
        description: 'Department invoice review & pending approval queue',
        tone: 'blue',
      };
    case 'employee':
    default:
      return {
        label: 'Employee',
        description: 'Submit invoices & track AI risk routing status',
        tone: 'slate',
      };
  }
}

export function canUserDecideInvoice(user, invoice) {
  if (!user || !invoice) return { allowed: false, reason: 'No active selection.' };

  if (invoice.status === 'approved' || invoice.status === 'rejected') {
    return {
      allowed: false,
      reason: `Already finalized (${getStatusMeta(invoice.status).label}).`,
    };
  }

  if (user.role === 'employee') {
    return {
      allowed: false,
      reason: 'Employees cannot approve or reject invoices.',
    };
  }

  if (invoice.status === 'escalated_admin' && user.role !== 'admin') {
    return {
      allowed: false,
      reason: 'High-risk escalated invoices require Admin review.',
    };
  }

  if (
    user.role === 'manager' &&
    invoice.submitted_by_id === user.id
  ) {
    return {
      allowed: false,
      reason: 'Managers cannot approve or reject their own submitted invoices.',
    };
  }

  return { allowed: true, reason: '' };
}

