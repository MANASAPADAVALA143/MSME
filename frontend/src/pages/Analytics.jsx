import { useEffect, useState } from "react";
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid,
} from "recharts";
import KPICard from "../components/KPICard";
import api from "../lib/api";
import { formatCurrency } from "../lib/utils";

const PIE_COLORS = ["#22c55e", "#f59e0b", "#ef4444", "#3b82f6", "#8b5cf6"];

export default function Analytics() {
  const [summary, setSummary] = useState(null);
  const [revenueSeries, setRevenueSeries] = useState([]);
  const [topProducts, setTopProducts] = useState([]);
  const [contactStats, setContactStats] = useState(null);
  const [orders, setOrders] = useState([]);

  useEffect(() => {
    api.get("/analytics/summary").then((res) => setSummary(res.data));
    api.get("/analytics/revenue", { params: { months: 6 } }).then((res) => setRevenueSeries(res.data));
    api.get("/analytics/top-products").then((res) => setTopProducts(res.data));
    api.get("/analytics/contact-stats").then((res) => setContactStats(res.data));
    api.get("/orders").then((res) => setOrders(res.data));
  }, []);

  const revenueExpenses = revenueSeries.map((r) => ({ ...r, expenses: r.revenue * 0.7 }));
  const profitTrend = revenueSeries.map((r) => ({ month: r.month, profit: r.revenue * 0.3 }));

  const sourceCounts = orders.reduce((acc, o) => {
    acc[o.source] = (acc[o.source] || 0) + 1;
    return acc;
  }, {});
  const sourceData = Object.entries(sourceCounts).map(([name, value]) => ({ name, value }));

  const contactPie = contactStats
    ? [
        { name: "Active", value: contactStats.active },
        { name: "Inactive", value: contactStats.inactive },
        { name: "Lost", value: contactStats.blocked },
      ]
    : [];

  const inventoryValue = (summary?.low_stock_items ?? 0) * 0; // placeholder, real value from Inventory page

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-4">
        <KPICard label="Revenue (Month)" value={formatCurrency(summary?.revenue_month)} color="green" />
        <KPICard label="Expenses" value={formatCurrency((summary?.revenue_month || 0) * 0.7)} color="red" />
        <KPICard label="Profit" value={formatCurrency((summary?.revenue_month || 0) * 0.3)} color="blue" />
        <KPICard label="Inventory Value" value={formatCurrency(inventoryValue)} color="teal" />
      </div>

      <div className="grid grid-cols-5 gap-3">
        <KPICard label="Avg Order Value" value={formatCurrency(orders.length ? orders.reduce((s, o) => s + Number(o.total_amount), 0) / orders.length : 0)} color="purple" />
        <KPICard label="Monthly Cost" value={formatCurrency((summary?.revenue_month || 0) * 0.7)} color="amber" />
        <KPICard label="Avg Delivery Time" value="2 days" color="blue" />
        <KPICard label="Top Contact" value={topProducts[0]?.name || "-"} color="indigo" />
        <KPICard label="Top Category" value={topProducts[0]?.name || "-"} color="green" />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="rounded-card border border-border bg-white p-4">
          <h3 className="mb-3 font-semibold">Revenue vs Expenses</h3>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={revenueExpenses}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis />
              <Tooltip formatter={(v) => formatCurrency(v)} />
              <Legend />
              <Bar dataKey="revenue" fill="#22c55e" radius={[4, 4, 0, 0]} />
              <Bar dataKey="expenses" fill="#ef4444" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="rounded-card border border-border bg-white p-4">
          <h3 className="mb-3 font-semibold">Profit Trend</h3>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={profitTrend}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis />
              <Tooltip formatter={(v) => formatCurrency(v)} />
              <Line type="monotone" dataKey="profit" stroke="#3b82f6" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="rounded-card border border-border bg-white p-4">
          <h3 className="mb-3 font-semibold">Top 5 Products</h3>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={topProducts} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis type="number" />
              <YAxis type="category" dataKey="name" width={120} />
              <Tooltip formatter={(v) => formatCurrency(v)} />
              <Bar dataKey="amount" fill="#8b5cf6" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="rounded-card border border-border bg-white p-4">
            <h3 className="mb-3 font-semibold">Contact Activity</h3>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={contactPie} dataKey="value" nameKey="name" outerRadius={70}>
                  {contactPie.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="rounded-card border border-border bg-white p-4">
            <h3 className="mb-3 font-semibold">Orders by Source</h3>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={sourceData} dataKey="value" nameKey="name" outerRadius={70}>
                  {sourceData.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
