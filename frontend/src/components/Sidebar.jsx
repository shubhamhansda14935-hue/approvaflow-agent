import {
  LayoutDashboard,
  FileText,
  Bot,
  CheckSquare,
  BarChart3,
  Users,
  Settings,
  LogOut,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { getRoleMeta } from '../utils/invoiceHelpers';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'invoices', label: 'Invoices', icon: FileText },
  { id: 'ai-agent', label: 'AI Agent', icon: Bot },
  { id: 'approvals', label: 'Approvals', icon: CheckSquare },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({
  activeTab,
  onSelectTab,
  user,
  pendingCount,
  escalatedCount,
  onLogout,
  mobileOpen,
  onCloseMobile,
}) {
  const roleMeta = getRoleMeta(user?.role);

  return (
    <>
      {mobileOpen && (
        <div
          className="sidebar-backdrop"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">
            <Sparkles size={20} />
          </div>
          <div className="brand-copy">
            <span className="brand-name">ApprovaFlow AI</span>
            <span className="brand-sub">Workflow Automation</span>
          </div>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        <div className="sidebar-role-pill">
          <ShieldCheck size={14} />
          <span>{roleMeta.label} Workspace</span>
        </div>

        <nav className="sidebar-nav" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const badgeCount =
              item.id === 'approvals'
                ? (pendingCount || 0) + (user?.role === 'admin' ? escalatedCount || 0 : 0)
                : 0;

            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${isActive ? 'nav-item-active' : ''}`}
                onClick={() => {
                  onSelectTab(item.id);
                  onCloseMobile();
                }}
              >
                <Icon size={18} className="nav-icon" />
                <span className="nav-label">{item.label}</span>
                {badgeCount > 0 && (
                  <span className="nav-badge">{badgeCount}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user-card">
            <div className="user-avatar">
              {(user?.full_name || user?.username || 'U').slice(0, 2).toUpperCase()}
            </div>
            <div className="user-meta">
              <span className="user-name">{user?.full_name || user?.username}</span>
              <span className="user-role-tag">{roleMeta.label}</span>
            </div>
          </div>

          <button type="button" className="logout-btn" onClick={onLogout}>
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
    </>
  );
}

