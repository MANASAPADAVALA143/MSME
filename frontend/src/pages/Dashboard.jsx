import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Users, TrendingUp, AlertTriangle, ShoppingCart, PhoneMissed, PackageX } from "lucide-react";
import toast from "react-hot-toast";
import api from "../lib/api";
import KPICard from "../components/KPICard";
import AIBriefingCard from "../components/AIBriefingCard";
import { formatCurrency } from "../lib/utils";

export default function Dashboard() {
  const [summary, setSummary] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    api
      .get("/analytics/summary")
      .then((res) => setSummary(res.data))
      .catch(() => toast.error("Could not load dashboard summary"));
  }, []);

  const kpis = [
    { label: "Total Contacts", value: summary?.total_contacts ?? "-", icon: Users, color: "blue" },
    { label: "Revenue This Month", value: formatCurrency(summary?.revenue_month), icon: TrendingUp, color: "green" },
    { label: "Outstanding Dues", value: formatCurrency(summary?.outstanding_dues), icon: AlertTriangle, color: "amber" },
    { label: "Orders Today", value: summary?.orders_today ?? "-", icon: ShoppingCart, color: "purple" },
    { label: "Missed Calls", value: summary?.missed_calls ?? "-", icon: PhoneMissed, color: "indigo" },
    { label: "Low Stock Items", value: summary?.low_stock_items ?? "-", icon: PackageX, color: "red" },
  ];

  const quickActions = [
    { label: "New Invoice", to: "/billing" },
    { label: "Send Campaign", to: "/campaigns" },
    { label: "New Order", to: "/orders" },
    { label: "View Reports", to: "/analytics" },
  ];

  return (
    <div className="space-y-6">
      <AIBriefingCard
        summary={summary}
        onSendReminder={() => navigate("/campaigns")}
        onViewDetails={() => navigate("/analytics")}
      />

      <div className="grid grid-cols-3 gap-4">
        {kpis.map((kpi) => (
          <KPICard key={kpi.label} {...kpi} />
        ))}
      </div>

      <div className="grid grid-cols-4 gap-3">
        {quickActions.map((action) => (
          <button
            key={action.label}
            onClick={() => navigate(action.to)}
            className="rounded-card border border-border bg-white py-3 text-sm font-medium hover:border-primary hover:text-primary"
          >
            {action.label}
          </button>
        ))}
      </div>

      <div className="rounded-card border border-border bg-white p-4">
        <h3 className="mb-3 font-semibold">Recent Activity</h3>
        <p className="text-sm text-text-muted">
          Activity feed populates as invoices, orders, calls and WhatsApp messages happen.
        </p>
      </div>
    </div>
  );
}
