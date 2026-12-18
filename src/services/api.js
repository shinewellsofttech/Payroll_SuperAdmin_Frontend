/**
 * Super Admin API Client Service
 * Interacts with SuperAdmin API backend (routes: /api/v1/superadmin/...)
 */

const getApiBase = () => {
  // If explicitly configured via Vite env, use it
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL.trim().replace(/\/+$/, '');
  }

  // If a custom remote URL is stored in localStorage, use it
  const custom = localStorage.getItem('PAYROLL_SUPER_ADMIN_API_URL');
  if (custom && custom.trim() && !custom.includes('localhost:5062') && !custom.includes('127.0.0.1:5062')) {
    return custom.trim().replace(/\/+$/, '');
  }

  // When running locally on Vite dev server (localhost / 127.0.0.1), use relative path ('')
  // Vite proxy in vite.config.js automatically routes all '/api' calls to http://localhost:5062
  // This completely eliminates CORS issues, preflight OPTIONS failures, and cross-port browser blocking.
  if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    return '';
  }

  return 'https://apipayrolladmin.shinewellsofttech.co.in';
};

export const setApiBase = (url) => {
  if (url && url.trim() && !url.includes('localhost:5062') && !url.includes('localhost:3001')) {
    localStorage.setItem('PAYROLL_SUPER_ADMIN_API_URL', url.trim().replace(/\/+$/, ''));
  } else {
    localStorage.removeItem('PAYROLL_SUPER_ADMIN_API_URL');
  }
};

export const getStoredApiBase = () => {
  return localStorage.getItem('PAYROLL_SUPER_ADMIN_API_URL') || '';
};

async function request(endpoint, options = {}) {
  const base = getApiBase();
  const url = `${base}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  // Only include Content-Type if request has a body (POST/PUT/PATCH).
  // Including Content-Type on GET requests triggers unnecessary CORS preflight in browsers.
  const headers = {
    Accept: 'application/json',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const contentType = response.headers.get('content-type') || '';
  let data;
  if (contentType.includes('application/json')) {
    data = await response.json();
  } else {
    const text = await response.text();
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    const errorMsg =
      (data && data.message) ||
      (typeof data === 'string' && data) ||
      `Request failed with status ${response.status}`;
    const err = new Error(errorMsg);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const superAdminApi = {
  // 1. Super Admin Login
  login: async (username, password) => {
    return await request('/api/v1/superadmin/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  },

  // 2. Fetch Clients & Stats
  getClients: async (search = '', clientType = '') => {
    const params = new URLSearchParams();
    if (search && search.trim()) params.append('search', search.trim());
    if (clientType && clientType !== 'ALL') params.append('clientType', clientType);

    const qs = params.toString();
    const endpoint = `/api/v1/superadmin/clients${qs ? `?${qs}` : ''}`;
    const raw = await request(endpoint, { method: 'GET' });

    // Stored procedure returns { stats, clients } where stats may be a json string
    let stats = raw.stats;
    if (typeof stats === 'string') {
      try {
        stats = JSON.parse(stats);
      } catch {
        stats = {};
      }
    }

    return {
      stats: stats || {},
      clients: Array.isArray(raw.clients) ? raw.clients : (raw.data?.clients || []),
    };
  },

  // 3. Create Client
  createClient: async (formData) => {
    const clean = (formData.name || 'client').toLowerCase().replace(/[^a-z0-9]/g, '');
    const payload = {
      name: formData.name || '',
      clientType: formData.clientType || 'SingleFirm',
      contactPerson: formData.contactPerson || '',
      phone: formData.phone || '',
      email: formData.email || '',
      pan: formData.pan || '',
      city: formData.city || '',
      domain: formData.domain?.trim() || `${clean || 'client'}.payrollcloud.in`,
      dbName: formData.dbName || '',
      adminUserName: formData.adminUserName || '',
      adminPassword: formData.adminPassword || '',
      startDate: formData.startDate || new Date().toISOString().split('T')[0],
      expiryDate: formData.expiryDate || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      allowedFirms: Number(formData.allowedFirms || (formData.clientType === 'Consultant' ? 10 : 1)),
      amcAmount: Number(formData.amcAmount || 0),
      amcCycle: formData.amcCycle || 'Annual',
      allowEmployeeLogin: Boolean(formData.allowEmployeeLogin),
      allowCustomerLogin: formData.clientType === 'Consultant' ? Boolean(formData.allowCustomerLogin) : false,
      modules: {
        attendance: Boolean(formData.modules?.attendance),
        payroll: Boolean(formData.modules?.payroll),
        reports: Boolean(formData.modules?.reports),
        labourCodes: Boolean(formData.modules?.labourCodes),
        accounting: Boolean(formData.modules?.accounting),
      },
    };

    return await request('/api/v1/superadmin/clients', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // 4. Update Client
  updateClient: async (id, formData) => {
    const clean = (formData.name || 'client').toLowerCase().replace(/[^a-z0-9]/g, '');
    const payload = {
      name: formData.name || '',
      clientType: formData.clientType || 'SingleFirm',
      contactPerson: formData.contactPerson || '',
      phone: formData.phone || '',
      email: formData.email || '',
      pan: formData.pan || '',
      city: formData.city || '',
      domain: formData.domain?.trim() || `${clean || 'client'}.payrollcloud.in`,
      dbName: formData.dbName || '',
      adminUserName: formData.adminUserName || '',
      adminPassword: formData.adminPassword || '',
      startDate: formData.startDate || new Date().toISOString().split('T')[0],
      expiryDate: formData.expiryDate || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      allowedFirms: Number(formData.allowedFirms || (formData.clientType === 'Consultant' ? 10 : 1)),
      amcAmount: Number(formData.amcAmount || 0),
      amcCycle: formData.amcCycle || 'Annual',
      allowEmployeeLogin: Boolean(formData.allowEmployeeLogin),
      allowCustomerLogin: formData.clientType === 'Consultant' ? Boolean(formData.allowCustomerLogin) : false,
      modules: {
        attendance: Boolean(formData.modules?.attendance),
        payroll: Boolean(formData.modules?.payroll),
        reports: Boolean(formData.modules?.reports),
        labourCodes: Boolean(formData.modules?.labourCodes),
        accounting: Boolean(formData.modules?.accounting),
      },
    };

    return await request(`/api/v1/superadmin/clients/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  // 5. Deactivate Client (Calls GetList_Master with ListFor=DeactivateClient)
  deactivateClient: async (id) => {
    return await request(`/api/V1/Masters/1/token/DeactivateClient/Id/${id}`, {
      method: 'GET',
    });
  },

  // 5b. Delete Client (Calls GetList_Master with ListFor=DeleteClient)
  deleteClient: async (id) => {
    return await request(`/api/V1/Masters/1/token/DeleteClient/Id/${id}`, {
      method: 'GET',
    });
  },

  // 6. Toggle Module
  toggleModule: async (clientId, moduleKey, isEnabled) => {
    return await request(`/api/v1/superadmin/clients/${clientId}/module-toggle`, {
      method: 'PATCH',
      body: JSON.stringify({
        moduleKey,
        isEnabled: Boolean(isEnabled),
      }),
    });
  },

  // 7. Toggle Login Permission
  toggleLoginPermission: async (clientId, permissionKey, isEnabled) => {
    return await request(`/api/v1/superadmin/clients/${clientId}/login-permission-toggle`, {
      method: 'PATCH',
      body: JSON.stringify({
        permissionKey,
        isEnabled: Boolean(isEnabled),
      }),
    });
  },

  // 8. Renew Client Subscription
  renewClient: async (clientId, months = 12) => {
    return await request(`/api/v1/superadmin/clients/${clientId}/renew`, {
      method: 'POST',
      body: JSON.stringify({
        months: Number(months),
      }),
    });
  },

  // 9. Create Client Database (Calls existing GetList_Master endpoint with ListFor=CreateClientDatabase)
  createClientDatabase: async (clientId) => {
    return await request(`/api/V1/Masters/1/token/CreateClientDatabase/Id/${clientId}`, {
      method: 'GET',
    });
  },

  // 10. Delete Client Database (Calls GetList_Master endpoint with ListFor=DeleteClientDatabase)
  deleteClientDatabase: async (clientId) => {
    return await request(`/api/V1/Masters/1/token/DeleteClientDatabase/Id/${clientId}`, {
      method: 'GET',
    });
  },
};
