const DEFAULT_API_BASE =
  (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
const TOKEN_STORAGE_KEY = 'approvaflow_access_token';
const API_BASE_STORAGE_KEY = 'approvaflow_api_base';

export function getApiBaseUrl() {
  const stored = localStorage.getItem(API_BASE_STORAGE_KEY);
  return (stored || DEFAULT_API_BASE).replace(/\/+$/, '');
}

export function setApiBaseUrl(url) {
  const cleaned = (url || DEFAULT_API_BASE).trim().replace(/\/+$/, '');
  localStorage.setItem(API_BASE_STORAGE_KEY, cleaned || DEFAULT_API_BASE);
  return getApiBaseUrl();
}

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

async function request(path, options = {}) {
  const { method = 'GET', body, auth = true, query } = options;
  const baseUrl = getApiBaseUrl();
  const url = new URL(`${baseUrl}${path}`);

  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    });
  }

  const headers = {
    Accept: 'application/json',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (auth) {
    const token = getStoredToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let response;
  try {
    response = await fetch(url.toString(), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      `Unable to reach ApprovaFlow API at ${baseUrl}. Ensure the FastAPI server is running.`,
      0
    );
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json().catch(() => null)
    : await response.text().catch(() => null);

  if (!response.ok) {
    let detail = `Request failed with status ${response.status}`;
    if (data && typeof data === 'object') {
      if (typeof data.detail === 'string') {
        detail = data.detail;
      } else if (Array.isArray(data.detail)) {
        detail = data.detail
          .map((item) => {
            const loc = Array.isArray(item.loc) ? item.loc.slice(1).join('.') : '';
            return loc ? `${loc}: ${item.msg}` : item.msg;
          })
          .join(' • ');
      }
    }
    throw new ApiError(detail, response.status, data);
  }

  return data;
}

export const api = {
  checkHealth() {
    return request('/health', { auth: false });
  },

  registerUser(payload) {
    return request('/auth/register', {
      method: 'POST',
      body: payload,
      auth: false,
    });
  },

  loginUser(payload) {
    return request('/auth/login', {
      method: 'POST',
      body: payload,
      auth: false,
    });
  },

  getCurrentUser() {
    return request('/auth/me');
  },

  listUsers() {
    return request('/users');
  },

  updateUserRole(userId, role) {
    return request(`/users/${userId}/role`, {
      method: 'PATCH',
      body: { role },
    });
  },

  submitInvoice(payload) {
    return request('/invoices', {
      method: 'POST',
      body: payload,
    });
  },

  listInvoices(params = {}) {
    return request('/invoices', {
      query: {
        status: params.status,
        risk_level: params.risk_level,
        vendor_name: params.vendor_name,
        skip: params.skip ?? 0,
        limit: params.limit ?? 100,
      },
    });
  },

  getInvoiceStats() {
    return request('/invoices/stats/summary');
  },

  getInvoice(invoiceId) {
    return request(`/invoices/${invoiceId}`);
  },

  getInvoiceHistory(invoiceId) {
    return request(`/invoices/${invoiceId}/history`);
  },

  decideInvoice(invoiceId, decision, comment) {
    return request(`/invoices/${invoiceId}/decision`, {
      method: 'POST',
      body: {
        decision,
        comment: comment?.trim() ? comment.trim() : null,
      },
    });
  },
};

