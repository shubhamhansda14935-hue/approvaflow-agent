import { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
  AreaChart,
  Area,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { formatCurrency } from '../utils/invoiceHelpers';

const RISK_COLORS = {
  Low: '#10b981',
  Medium: '#f59e0b',
  High: '#8b5cf6',
};

const STATUS_COLORS = ['#2563eb', '#f59e0b', '#7c3aed', '#64748b'];

export default function AnalyticsView({ invoices, stats }) {
  const riskData = useMemo(() => {
    const counts = { Low: 0, Medium: 0, High: 0 };
    invoices.forEach((inv) => {
      if (inv.risk_level === 'low') counts.Low += 1;
      else if (inv.risk_level === 'medium') counts.Medium += 1;
      else if (inv.risk_level === 'high') counts.High += 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [invoices]);

  const statusData = useMemo(() => {
    return [
      { name: 'Approved', value: stats?.approved_count ?? 0 },
      { name: 'Pending', value: stats?.pending_manager_count ?? 0 },
      { name: 'Escalated', value: stats?.escalated_admin_count ?? 0 },
      { name: 'Rejected', value: stats?.rejected_count ?? 0 },
    ].filter((item) => item.value > 0);
  }, [stats]);

  const categorySpendData = useMemo(() => {
    const grouped = {};
    invoices.forEach((inv) => {
      const key = inv.category || 'other';
      if (!grouped[key]) {
        grouped[key] = { category: key, amount: 0, count: 0 };
      }
      grouped[key].amount += Number(inv.amount || 0);
      grouped[key].count += 1;
    });
    return Object.values(grouped)
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 7);
  }, [invoices]);

  const timelineTrendData = useMemo(() => {
    const grouped = {};
    invoices.forEach((inv) => {
      const dateKey = inv.invoice_date || String(inv.created_at || '').slice(0, 10);
      if (!dateKey) return;
      if (!grouped[dateKey]) {
        grouped[dateKey] = { date: dateKey, amount: 0, avgRisk: 0, totalRisk: 0, count: 0 };
      }
      grouped[dateKey].amount += Number(inv.amount || 0);
      grouped[dateKey].totalRisk += Number(inv.risk_score || 0);
      grouped[dateKey].count += 1;
    });

    return Object.values(grouped)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((item) => ({
        date: item.date,
        amount: Math.round(item.amount * 100) / 100,
        avgRisk: Math.round((item.totalRisk / item.count) * 10) / 10,
      }));
  }, [invoices]);

  if (!invoices.length) {
    return (
      <div className="panel-card empty-panel">
        <BarChart3 size={40} className="empty-icon-purple" />
        <h3>No analytics data available yet</h3>
        <p>
          Submit invoices to generate live spend distributions, AI risk trends, and
          workflow status breakdowns.
        </p>
      </div>
    );
  }

  return (
    <div className="view-stack">
      <div className="analytics-grid">
        <section className="panel-card chart-card">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Spend by Category</h3>
              <p className="panel-subtitle">Total invoice volume across categories</p>
            </div>
          </div>
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={categorySpendData} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="category" tick={{ fill: '#475569', fontSize: 12 }} />
                <YAxis tick={{ fill: '#475569', fontSize: 12 }} />
                <Tooltip
                  formatter={(value) => formatCurrency(value)}
                  contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0' }}
                />
                <Bar dataKey="amount" fill="#2563eb" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel-card chart-card">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">AI Risk Distribution</h3>
              <p className="panel-subtitle">Low, Medium &amp; High risk classifications</p>
            </div>
          </div>
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={riskData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={58}
                  outerRadius={92}
                  paddingAngle={4}
                >
                  {riskData.map((entry) => (
                    <Cell key={entry.name} fill={RISK_COLORS[entry.name]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel-card chart-card">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Daily Invoice Volume &amp; Trend</h3>
              <p className="panel-subtitle">Submitted invoice amounts over time</p>
            </div>
          </div>
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={timelineTrendData} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                <defs>
                  <linearGradient id="amountFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#7c3aed" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#7c3aed" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fill: '#475569', fontSize: 12 }} />
                <YAxis tick={{ fill: '#475569', fontSize: 12 }} />
                <Tooltip
                  formatter={(value) => formatCurrency(value)}
                  contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0' }}
                />
                <Area
                  type="monotone"
                  dataKey="amount"
                  stroke="#7c3aed"
                  strokeWidth={2.5}
                  fill="url(#amountFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel-card chart-card">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Workflow Status Breakdown</h3>
              <p className="panel-subtitle">Outcome distribution across approvals</p>
            </div>
          </div>
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={statusData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={92}
                  paddingAngle={3}
                >
                  {statusData.map((entry, idx) => (
                    <Cell key={entry.name} fill={STATUS_COLORS[idx % STATUS_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
}

