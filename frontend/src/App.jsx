import { useCallback, useEffect, useState } from 'react';
import {
  Menu,
  Plus,
  RefreshCw,
  Bot,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';
import { api, getStoredToken, setStoredToken } from './api/client';
import {
  formatCurrency,
  getAiAnalysisMeta,
  getRiskMeta,
  getRoleMeta,
} from './utils/invoiceHelpers';
import AuthScreen from './components/AuthScreen';
import Sidebar from './components/Sidebar';
import StatsCards from './components/StatsCards';
import InvoiceTable from './components/InvoiceTable';
import SubmitInvoiceModal from './components/SubmitInvoiceModal';
import InvoiceDetailModal from './components/InvoiceDetailModal';
import AiAgentView from './components/AiAgentView';
import ApprovalsView from './components/ApprovalsView';
import AnalyticsView from './components/AnalyticsView';
import UsersView from './components/UsersView';
import SettingsView from './components/SettingsView';
import './App.css';

const TAB_TITLES = {
  overview: 'Executive Overview',
  invoices: 'Invoice Registry',
  'ai-agent': 'AI Risk & Decision Agent',
  approvals: 'Approval Management',
  analytics: 'Workflow Analytics',
  users: 'User Governance',
  settings: 'Workspace Settings',
};

export default function App() {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(() => Boolean(getStoredToken()));
  const [activeTab, setActiveTab] = useState('overview');
  const [mobileOpen, setMobileOpen] = useState(false);

  const [stats, setStats] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [users, setUsers] = useState([]);
  const [usersError, setUsersError] = useState('');

  const [filters, setFilters] = useState({
    status: '',
    risk_level: '',
    vendor_name: '',
  });

  const [loadingData, setLoadingData] = useState(false);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [dataError, setDataError] = useState('');

  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [detailInvoice, setDetailInvoice] = useState(null);
  const [aiSelectedInvoice, setAiSelectedInvoice] = useState(null);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [toast, setToast] = useState('');

  const loadDashboardData = useCallback(
    async (activeUser, activeFilters = filters) => {
      if (!activeUser) return;
      setLoadingData(true);
      setDataError('');

      try {
        const [statsRes, invoicesRes] = await Promise.all([
          api.getInvoiceStats(),
          api.listInvoices({
            status: activeFilters.status,
            risk_level: activeFilters.risk_level,
            vendor_name: activeFilters.vendor_name,
            limit: 100,
          }),
        ]);

        setStats(statsRes);
        const list = invoicesRes?.items || [];
        setInvoices(list);

        setDetailInvoice((prev) =>
          prev ? list.find((item) => item.id === prev.id) || prev : null
        );
        setAiSelectedInvoice((prev) =>
          prev ? list.find((item) => item.id === prev.id) || list[0] || null : list[0] || null
        );
      } catch (err) {
        if (err.status === 401) {
          setStoredToken(null);
          setUser(null);
        } else {
          setDataError(err.message || 'Unable to load dashboard data.');
        }
      } finally {
        setLoadingData(false);
      }
    },
    [filters]
  );

  const loadUsersDirectory = useCallback(async (activeUser) => {
    if (!activeUser || activeUser.role !== 'admin') {
      setUsers([]);
      return;
    }
    setLoadingUsers(true);
    setUsersError('');
    try {
      const list = await api.listUsers();
      setUsers(Array.isArray(list) ? list : []);
    } catch (err) {
      setUsersError(err.message || 'Unable to load users.');
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) return;

    let active = true;
    api
      .getCurrentUser()
      .then((me) => {
        if (active) setUser(me);
      })
      .catch(() => {
        if (active) {
          setStoredToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (active) setBooting(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadDashboardData(user, filters);
    });
    return () => {
      active = false;
    };
  }, [user, filters, loadDashboardData]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadUsersDirectory(user);
    });
    return () => {
      active = false;
    };
  }, [user, loadUsersDirectory]);

  function handleAuthenticated(tokenPayload) {
    setStoredToken(tokenPayload.access_token);
    setUser(tokenPayload.user);
    setActiveTab('overview');
  }

  function handleLogout() {
    setStoredToken(null);
    setUser(null);
    setStats(null);
    setInvoices([]);
    setUsers([]);
    setDetailInvoice(null);
    setAiSelectedInvoice(null);
  }

  async function handleInvoiceCreated(createdInvoice) {
    setToast(
      `Invoice ${createdInvoice.invoice_number} analyzed: ${createdInvoice.risk_level.toUpperCase()} risk (${Number(
        createdInvoice.risk_score
      ).toFixed(1)}/100) — ${createdInvoice.recommended_action}`
    );
    setAiSelectedInvoice(createdInvoice);
    await loadDashboardData(user, filters);
  }

  async function handleDecision(invoiceId, decision, comment) {
    setActionLoadingId(invoiceId);
    try {
      const updated = await api.decideInvoice(invoiceId, decision, comment);
      setToast(
        `Invoice ${updated.invoice_number} ${
          decision === 'approve' ? 'approved' : 'rejected'
        }.`
      );
      setDetailInvoice((prev) => (prev && prev.id === invoiceId ? updated : prev));
      await loadDashboardData(user, filters);
    } finally {
      setActionLoadingId(null);
    }
  }

  async function handleUpdateUserRole(userId, newRole) {
    const updated = await api.updateUserRole(userId, newRole);
    setUsers((prev) => prev.map((u) => (u.id === userId ? updated : u)));
    if (user && updated.id === user.id) {
      setUser(updated);
    }
  }

  if (booting) {
    return (
      <div className="boot-screen">
        <span className="spinner" />
        <p>Connecting to ApprovaFlow AI...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  const roleMeta = getRoleMeta(user.role);
  const spotlightInvoice = aiSelectedInvoice || invoices[0] || null;
  const spotlightMeta = getAiAnalysisMeta(spotlightInvoice);
  const spotlightRisk = getRiskMeta(spotlightInvoice?.risk_level);

  return (
    <div className="app-shell">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={user}
        pendingCount={stats?.pending_manager_count ?? 0}
        escalatedCount={stats?.escalated_admin_count ?? 0}
        onLogout={handleLogout}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="main-workspace">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={20} />
            </button>
            <div>
              <h1 className="topbar-title">{TAB_TITLES[activeTab] || 'ApprovaFlow AI'}</h1>
              <p className="topbar-subtitle">
                {roleMeta.label} Dashboard • {roleMeta.description}
              </p>
            </div>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                loadDashboardData(user, filters);
                if (user.role === 'admin') loadUsersDirectory(user);
              }}
              disabled={loadingData}
            >
              <RefreshCw size={15} className={loadingData ? 'spin' : ''} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setSubmitModalOpen(true)}
            >
              <Plus size={16} />
              <span>Submit Invoice</span>
            </button>
          </div>
        </header>

        <main className="content-area">
          {toast && (
            <div className="toast-banner" role="status">
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                <CheckCircle2 size={17} color="#34d399" />
                <span>{toast}</span>
              </div>
              <button type="button" onClick={() => setToast('')} aria-label="Dismiss notification">
                <X size={16} />
              </button>
            </div>
          )}

          {dataError && (
            <div className="alert alert-error">
              <AlertCircle size={16} />
              <span>{dataError}</span>
            </div>
          )}

          {activeTab === 'overview' && (
            <>
              <StatsCards stats={stats} loading={loadingData} />

              <div className="overview-split">
                <section className="panel-card">
                  <div className="panel-header">
                    <div className="section-title-icon">
                      <Bot size={18} color="#7c3aed" />
                      <h2 className="panel-title">Latest AI Agent Decision</h2>
                    </div>
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => setActiveTab('ai-agent')}
                    >
                      Open AI Agent <ArrowRight size={14} />
                    </button>
                  </div>

                  {spotlightInvoice ? (
                    <>
                      <p className="panel-subtitle" style={{ marginBottom: 10 }}>
                        <strong>{spotlightInvoice.invoice_number}</strong> •{' '}
                        {spotlightInvoice.vendor_name} •{' '}
                        {formatCurrency(spotlightInvoice.amount, spotlightInvoice.currency)}
                      </p>
                      <p style={{ color: '#334155', fontSize: 13.5 }}>
                        {spotlightInvoice.ai_summary}
                      </p>
                      <div className="spotlight-metrics">
                        <div className="spotlight-box">
                          <span>AI Decision</span>
                          <strong>{spotlightInvoice.is_auto_approved ? 'Auto-Approved' : spotlightInvoice.risk_level === 'medium' ? 'Manager Queue' : 'Admin Escalated'}</strong>
                        </div>
                        <div className="spotlight-box">
                          <span>Risk Level</span>
                          <strong>
                            {spotlightRisk.short} ({Number(spotlightInvoice.risk_score).toFixed(1)})
                          </strong>
                        </div>
                        <div className="spotlight-box">
                          <span>Confidence</span>
                          <strong>
                            {spotlightMeta.confidence !== null
                              ? `${Math.round(spotlightMeta.confidence * 100)}%`
                              : 'N/A'}
                          </strong>
                        </div>
                      </div>
                    </>
                  ) : (
                    <p className="panel-subtitle">
                      No invoices submitted yet. Click <strong>Submit Invoice</strong> to run
                      the AI risk engine.
                    </p>
                  )}
                </section>

                <section className="panel-card role-highlight-card">
                  <div className="role-banner-top">
                    <span className={`badge badge-${roleMeta.tone}`}>
                      {roleMeta.label} Role Workspace
                    </span>
                  </div>
                  <h2 className="panel-title">
                    {user.role === 'admin'
                      ? 'Escalation & Governance Control'
                      : user.role === 'manager'
                      ? 'Manager Approval Workspace'
                      : 'Employee Submission Workspace'}
                  </h2>
                  <p className="panel-subtitle" style={{ marginTop: 6 }}>
                    {user.role === 'admin'
                      ? `You have ${stats?.escalated_admin_count ?? 0} escalated high-risk invoices and ${stats?.pending_manager_count ?? 0} manager-pending items.`
                      : user.role === 'manager'
                      ? `There are ${stats?.pending_manager_count ?? 0} pending invoices awaiting manager review.`
                      : `You have submitted ${stats?.total_invoices ?? 0} invoices with ${stats?.approved_count ?? 0} approved.`}
                  </p>

                  <div className="role-quick-actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => setSubmitModalOpen(true)}
                    >
                      <Plus size={15} /> New Invoice
                    </button>
                    {(user.role === 'manager' || user.role === 'admin') && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => setActiveTab('approvals')}
                      >
                        Review Queue
                      </button>
                    )}
                    {user.role === 'admin' && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => setActiveTab('users')}
                      >
                        Manage Users
                      </button>
                    )}
                  </div>
                </section>
              </div>

              <InvoiceTable
                title="Recent Invoices"
                subtitle="Click any row to inspect AI risk explanation and audit history"
                invoices={invoices.slice(0, 8)}
                loading={loadingData}
                onSelectInvoice={(inv) => setDetailInvoice(inv)}
                selectedInvoiceId={detailInvoice?.id}
                compact
              />
            </>
          )}

          {activeTab === 'invoices' && (
            <InvoiceTable
              title="All Invoices"
              subtitle={
                user.role === 'employee'
                  ? 'Showing invoices submitted by your account'
                  : 'Organization-wide invoice ledger with live filtering'
              }
              invoices={invoices}
              loading={loadingData}
              filters={filters}
              onFilterChange={setFilters}
              onSelectInvoice={(inv) => setDetailInvoice(inv)}
              selectedInvoiceId={detailInvoice?.id}
            />
          )}

          {activeTab === 'ai-agent' && (
            <AiAgentView
              invoices={invoices}
              selectedInvoice={aiSelectedInvoice}
              onSelectInvoice={(inv) => setAiSelectedInvoice(inv)}
              onOpenSubmitModal={() => setSubmitModalOpen(true)}
            />
          )}

          {activeTab === 'approvals' && (
            <ApprovalsView
              invoices={invoices}
              user={user}
              onDecision={handleDecision}
              onInspectInvoice={(inv) => setDetailInvoice(inv)}
              actionLoadingId={actionLoadingId}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView invoices={invoices} stats={stats} />
          )}

          {activeTab === 'users' && (
            <UsersView
              currentUser={user}
              users={users}
              loading={loadingUsers}
              error={usersError}
              onRefresh={() => loadUsersDirectory(user)}
              onUpdateRole={handleUpdateUserRole}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              user={user}
              onApiBaseUpdated={() => loadDashboardData(user, filters)}
            />
          )}
        </main>
      </div>

      <SubmitInvoiceModal
        isOpen={submitModalOpen}
        onClose={() => setSubmitModalOpen(false)}
        onCreated={handleInvoiceCreated}
      />

      <InvoiceDetailModal
        invoice={detailInvoice}
        user={user}
        onClose={() => setDetailInvoice(null)}
        onDecision={handleDecision}
        actionLoading={detailInvoice ? actionLoadingId === detailInvoice.id : false}
      />
    </div>
  );
}
