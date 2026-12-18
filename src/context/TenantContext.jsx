import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { superAdminApi, getStoredApiBase, setApiBase } from '../services/api';

const STORAGE_KEY_CLIENTS = 'PAYROLL_SUPER_ADMIN_CLIENTS_LIVE_V1';
const STORAGE_KEY_AUTH = 'PAYROLL_SUPER_ADMIN_AUTH';

const TenantContext = createContext(null);

export const TenantProvider = ({ children }) => {
  // Authentication State
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_AUTH) || sessionStorage.getItem(STORAGE_KEY_AUTH);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error("Auth read error", e);
    }
    return null;
  });

  const [authError, setAuthError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [apiOnline, setApiOnline] = useState(false);
  const [apiError, setApiError] = useState('');
  const [serverStats, setServerStats] = useState({});
  const [activeTab, setActiveTab] = useState('clients'); // 'clients' | 'modules'

  // Client Data State - initialized from live cache or empty
  const [clients, setClients] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CLIENTS);
      if (saved) {
        const parsed = JSON.parse(saved);
        // Ensure no leftover mock IDs (c-1, c-2, etc.)
        if (Array.isArray(parsed)) {
          return parsed.filter(c => c && !String(c.id).startsWith('c-'));
        }
      }
    } catch (e) {
      console.error("Error reading localStorage", e);
    }
    return [];
  });

  // Save live clients to localStorage cache
  useEffect(() => {
    try {
      if (clients && clients.length > 0) {
        localStorage.setItem(STORAGE_KEY_CLIENTS, JSON.stringify(clients));
      }
    } catch (e) {
      console.error("Error writing localStorage", e);
    }
  }, [clients]);

  // Fetch clients from backend API
  const fetchClients = useCallback(async (search = '', clientType = '') => {
    setIsLoading(true);
    setApiError('');
    try {
      const res = await superAdminApi.getClients(search, clientType);
      if (res && Array.isArray(res.clients)) {
        setClients(res.clients);
        if (res.stats && Object.keys(res.stats).length > 0) {
          setServerStats(res.stats);
        }
        setApiOnline(true);
        setApiError('');
        return res.clients;
      }
    } catch (err) {
      console.warn("Live API connection status:", err.message);
      setApiOnline(false);
      setApiError(err.message || 'Failed to connect to SuperAdmin API');
    } finally {
      setIsLoading(false);
    }
    return null;
  }, []);

  // Fetch clients on auth
  useEffect(() => {
    if (currentUser) {
      fetchClients();
    }
  }, [currentUser, fetchClients]);

  // Login handler - calls live backend API
  const login = async (username, password, remember = true) => {
    setAuthError('');
    setIsLoading(true);

    const u = username.trim();
    const p = password.trim();

    try {
      const res = await superAdminApi.login(u, p);
      if (res && res.success) {
        const user = {
          name: res.data?.name || 'Super Administrator',
          email: res.data?.username || u,
          role: 'Master Admin',
          loginTime: new Date().toLocaleTimeString(),
        };
        setCurrentUser(user);

        if (remember) {
          localStorage.setItem(STORAGE_KEY_AUTH, JSON.stringify(user));
        } else {
          sessionStorage.setItem(STORAGE_KEY_AUTH, JSON.stringify(user));
        }

        setApiOnline(true);
        setIsLoading(false);
        await fetchClients();
        return true;
      } else {
        setAuthError(res?.message || 'Invalid username or password');
        setIsLoading(false);
        return false;
      }
    } catch (err) {
      console.warn("Backend login failed:", err.message);
      setAuthError(err.message || 'Unable to connect to authentication server');
      setIsLoading(false);
      return false;
    }
  };

  // Logout handler
  const logout = () => {
    setCurrentUser(null);
    localStorage.removeItem(STORAGE_KEY_AUTH);
    sessionStorage.removeItem(STORAGE_KEY_AUTH);
  };

  // Helper for days remaining
  const getDaysLeft = (expiryDateStr) => {
    if (!expiryDateStr) return 0;
    const exp = new Date(expiryDateStr);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    exp.setHours(0, 0, 0, 0);
    return Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  };

  // Add Client
  const addClient = async (formData) => {
    setIsLoading(true);
    try {
      const res = await superAdminApi.createClient(formData);
      const list = await fetchClients();

      // After client save, call CreateClientDatabase with client id
      const targetId = res?.clientId || (list && list[0]?.id);
      if (targetId) {
        try {
          await superAdminApi.createClientDatabase(targetId);
        } catch (dbErr) {
          console.warn("Database auto-creation note:", dbErr.message);
        }
      }

      await fetchClients();
      return { success: true, clientId: targetId };
    } catch (err) {
      console.error("Create client API error:", err);
      alert("API Error: " + err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  // Create Client Database explicitly using existing GetList_Master logic
  const createClientDatabase = async (clientId) => {
    setIsLoading(true);
    try {
      const res = await superAdminApi.createClientDatabase(clientId);
      const row = res?.data?.dataList?.[0] || res?.dataList?.[0] || {};
      const msg = row.Message || 'Database creation processed.';
      await fetchClients();
      return { success: row.Result === 1 || row.Result === -1, result: row.Result, message: msg };
    } catch (err) {
      console.error("Create client database error:", err);
      alert("Failed to create client database: " + (err.message || err));
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  // Delete Client Database using GetList_Master (DeleteClientDatabase)
  const deleteClientDatabase = async (clientId) => {
    setIsLoading(true);
    try {
      const res = await superAdminApi.deleteClientDatabase(clientId);
      const row = res?.data?.dataList?.[0] || res?.dataList?.[0] || {};
      const msg = row.Msg || row.Message || 'Client database deleted successfully.';
      await fetchClients();
      return { success: true, message: msg };
    } catch (err) {
      console.error("Delete client database error:", err);
      alert("Failed to delete client database: " + (err.message || err));
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  // Update Client
  const updateClient = async (id, formData) => {
    setIsLoading(true);
    try {
      await superAdminApi.updateClient(id, formData);
      await fetchClients();
      return { success: true };
    } catch (err) {
      console.error("Update client API error:", err);
      alert("API Error: " + err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  // Deactivate Client using GetList_Master (DeactivateClient)
  const deactivateClient = async (id) => {
    setIsLoading(true);
    try {
      const res = await superAdminApi.deactivateClient(id);
      const row = res?.data?.dataList?.[0] || res?.dataList?.[0] || {};
      const msg = row.Msg || row.Message || 'Client deactivated successfully.';
      await fetchClients();
      return { success: true, message: msg };
    } catch (err) {
      console.error("Deactivate client error:", err);
      alert("Deactivate error: " + err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  // Permanently Delete Client using GetList_Master (DeleteClient)
  const deleteClient = async (id) => {
    setIsLoading(true);
    try {
      const res = await superAdminApi.deleteClient(id);
      const row = res?.data?.dataList?.[0] || res?.dataList?.[0] || {};
      const msg = row.Msg || row.Message || 'Client deleted successfully.';
      await fetchClients();
      return { success: true, message: msg };
    } catch (err) {
      console.error("Delete client error:", err);
      alert("Delete error: " + err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  // Toggle Module
  const toggleModule = async (clientId, moduleKey) => {
    const client = clients.find(c => c.id === clientId);
    const nextVal = !client?.modules?.[moduleKey];

    // Optimistic UI update
    setClients(prev => prev.map(c => {
      if (c.id === clientId) {
        return {
          ...c,
          modules: {
            ...c.modules,
            [moduleKey]: nextVal
          }
        };
      }
      return c;
    }));

    try {
      await superAdminApi.toggleModule(clientId, moduleKey, nextVal);
    } catch (err) {
      console.error("Toggle module error:", err);
      // Revert on failure
      setClients(prev => prev.map(c => {
        if (c.id === clientId) {
          return {
            ...c,
            modules: {
              ...c.modules,
              [moduleKey]: !nextVal
            }
          };
        }
        return c;
      }));
      alert("Failed to toggle module on server: " + err.message);
    }
  };

  // Toggle Login Permission
  const toggleLoginPermission = async (clientId, permKey) => {
    const client = clients.find(c => c.id === clientId);
    const nextVal = !client?.[permKey];

    // Optimistic UI update
    setClients(prev => prev.map(c => {
      if (c.id === clientId) {
        return {
          ...c,
          [permKey]: nextVal
        };
      }
      return c;
    }));

    try {
      await superAdminApi.toggleLoginPermission(clientId, permKey, nextVal);
    } catch (err) {
      console.error("Toggle permission error:", err);
      // Revert on failure
      setClients(prev => prev.map(c => {
        if (c.id === clientId) {
          return {
            ...c,
            [permKey]: !nextVal
          };
        }
        return c;
      }));
      alert("Failed to toggle permission on server: " + err.message);
    }
  };

  // Renew Subscription
  const renewClient = async (clientId, months = 12) => {
    setIsLoading(true);
    try {
      const res = await superAdminApi.renewClient(clientId, months);
      if (res && res.newExpiryDate) {
        setClients(prev => prev.map(c => (c.id === clientId ? { ...c, expiryDate: res.newExpiryDate } : c)));
      }
      await fetchClients();
    } catch (err) {
      console.error("Renew client error:", err);
      alert("Failed to renew on server: " + err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  // Calculate total AMC (annualized)
  const calculateTotalAmc = () => {
    return clients.reduce((acc, c) => {
      const amt = Number(c.amcAmount || 0);
      const cycle = (c.amcCycle || 'annual').toLowerCase();
      if (cycle === 'monthly') return acc + (amt * 12);
      if (cycle === 'quarterly') return acc + (amt * 4);
      if (cycle === 'half-yearly') return acc + (amt * 2);
      return acc + amt; // Annual
    }, 0);
  };

  // Stats - combine server stats with reactive calculation
  const stats = {
    total: serverStats.totalClients ?? clients.length,
    active: serverStats.activeSubscriptions ?? clients.filter(c => getDaysLeft(c.expiryDate) >= 0).length,
    expired: clients.filter(c => getDaysLeft(c.expiryDate) < 0).length,
    consultants: serverStats.consultants ?? clients.filter(c => c.clientType === 'Consultant').length,
    singleFirms: serverStats.singleFirms ?? clients.filter(c => c.clientType === 'SingleFirm').length,
    totalAmc: serverStats.totalAnnualAmc ?? calculateTotalAmc(),
  };

  return (
    <TenantContext.Provider value={{
      currentUser,
      isAuthenticated: Boolean(currentUser),
      authError,
      isLoading,
      apiOnline,
      apiError,
      login,
      logout,
      clients,
      activeTab,
      setActiveTab,
      getDaysLeft,
      fetchClients,
      addClient,
      updateClient,
      deactivateClient,
      deleteClient,
      toggleModule,
      toggleLoginPermission,
      renewClient,
      createClientDatabase,
      deleteClientDatabase,
      stats,
      getStoredApiBase,
      setApiBase
    }}>
      {children}
    </TenantContext.Provider>
  );
};

export const useTenants = () => useContext(TenantContext);
