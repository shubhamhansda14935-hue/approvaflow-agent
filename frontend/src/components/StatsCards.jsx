import {
  FileSpreadsheet,
  CheckCircle2,
  Clock3,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import { formatCurrency } from '../utils/invoiceHelpers';

export default function StatsCards({ stats, loading }) {
  const cards = [
    {
      id: 'total',
      title: 'Total Invoices',
      value: stats?.total_invoices ?? 0,
      subtitle: `${formatCurrency(stats?.total_amount ?? 0)} total volume`,
      icon: FileSpreadsheet,
      accent: 'blue',
    },
    {
      id: 'approved',
      title: 'Approved Invoices',
      value: stats?.approved_count ?? 0,
      subtitle: `${stats?.auto_approved_count ?? 0} auto-approved by AI`,
      icon: CheckCircle2,
      accent: 'emerald',
    },
    {
      id: 'pending',
      title: 'Pending Invoices',
      value: stats?.pending_manager_count ?? 0,
      subtitle: 'Awaiting manager decision',
      icon: Clock3,
      accent: 'amber',
    },
    {
      id: 'escalated',
      title: 'Escalated Invoices',
      value: stats?.escalated_admin_count ?? 0,
      subtitle: `${formatCurrency(stats?.high_risk_amount ?? 0)} high-risk value`,
      icon: AlertTriangle,
      accent: 'purple',
    },
  ];

  return (
    <section className="stats-grid" aria-label="Invoice Statistics">
      {cards.map((card, index) => {
        const Icon = card.icon;
        return (
          <article
            key={card.id}
            className={`stat-card stat-card-${card.accent}`}
            style={{ animationDelay: `${index * 60}ms` }}
          >
            <div className="stat-card-top">
              <span className="stat-title">{card.title}</span>
              <div className={`stat-icon-wrap stat-icon-${card.accent}`}>
                <Icon size={20} />
              </div>
            </div>
            <div className="stat-value">
              {loading ? <span className="skeleton-num" /> : card.value}
            </div>
            <div className="stat-subtitle">
              {card.id === 'approved' && <Sparkles size={13} />}
              <span>{card.subtitle}</span>
            </div>
          </article>
        );
      })}
    </section>
  );
}

