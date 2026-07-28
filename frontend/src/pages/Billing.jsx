import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { useBilling } from "../hooks/useBilling";
import DataTable from "../components/DataTable";
import StatusBadge from "../components/StatusBadge";
import Modal from "../components/Modal";
import KPICard from "../components/KPICard";
import InvoiceBuilder from "../components/InvoiceBuilder";
import api from "../lib/api";
import { formatCurrency, formatDate } from "../lib/utils";

const TABS = ["Revenue", "Payments", "Profit"];

export default function Billing() {
  const { invoices, refetch, recordPayment } = useBilling();
  const [tab, setTab] = useState("Revenue");
  const [contacts, setContacts] = useState([]);
  const [products, setProducts] = useState([]);
  const [tenant, setTenant] = useState(null);
  const [revenueSeries, setRevenueSeries] = useState([]);
  const [topProducts, setTopProducts] = useState([]);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [paymentModal, setPaymentModal] = useState(null);
  const [paymentAmount, setPaymentAmount] = useState(0);
  const [paymentMode, setPaymentMode] = useState("cash");

  useEffect(() => {
    api.get("/contacts").then((res) => setContacts(res.data));
    api.get("/products").then((res) => setProducts(res.data));
    api.get("/settings").then((res) => setTenant(res.data));
    api.get("/analytics/revenue", { params: { months: 6 } }).then((res) => setRevenueSeries(res.data));
    api.get("/analytics/top-products").then((res) => setTopProducts(res.data));
  }, []);

  const today = new Date().toDateString();
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

  const revenueToday = invoices.filter((i) => new Date(i.invoice_date).toDateString() === today).reduce((s, i) => s + Number(i.total_amount), 0);
  const revenueMonth = invoices.filter((i) => new Date(i.invoice_date) >= monthStart).reduce((s, i) => s + Number(i.total_amount), 0);
  const revenueAll = invoices.reduce((s, i) => s + Number(i.total_amount), 0);

  const outstanding = invoices.reduce((s, i) => s + Number(i.outstanding_amount), 0);
  const totalPaid = invoices.reduce((s, i) => s + Number(i.paid_amount), 0);
  const activeDues = new Set(invoices.filter((i) => i.outstanding_amount > 0).map((i) => i.contact_id)).size;

  const ledger = useMemo(() => {
    const map = {};
    invoices.forEach((inv) => {
      const contact = contacts.find((c) => c.id === inv.contact_id);
      const name = contact?.name || "Unknown";
      if (!map[name]) map[name] = { name, billed: 0, paid: 0, outstanding: 0 };
      map[name].billed += Number(inv.total_amount);
      map[name].paid += Number(inv.paid_amount);
      map[name].outstanding += Number(inv.outstanding_amount);
    });
    return Object.values(map);
  }, [invoices, contacts]);

  const profitToday = revenueToday * 0.25;
  const profitMonth = revenueMonth * 0.25;
  const profitAll = revenueAll * 0.25;

  async function submitPayment(e) {
    e.preventDefault();
    try {
      await recordPayment(paymentModal.id, { amount: Number(paymentAmount), payment_mode: paymentMode });
      toast.success("Payment recorded");
      setPaymentModal(null);
      setPaymentAmount(0);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to record payment");
    }
  }

  const invoiceColumns = [
    { key: "invoice_number", header: "Invoice #" },
    { key: "contact_id", header: "Contact", render: (row) => contacts.find((c) => c.id === row.contact_id)?.name || "-" },
    { key: "total_amount", header: "Amount", render: (row) => formatCurrency(row.total_amount) },
    { key: "due_date", header: "Due Date", render: (row) => formatDate(row.due_date) },
    { key: "payment_status", header: "Status", render: (row) => <StatusBadge status={row.payment_status} /> },
    {
      key: "actions",
      header: "Actions",
      render: (row) => (
        <button onClick={() => setPaymentModal(row)} className="text-xs font-medium text-primary hover:underline">
          Record Payment
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-badge px-3 py-1.5 text-xs font-medium ${
                tab === t ? "bg-primary text-white" : "bg-slate-100 text-text-secondary hover:bg-slate-200"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        <button onClick={() => setBuilderOpen(true)} className="btn-primary">+ New Invoice</button>
      </div>

      {tab === "Revenue" && (
        <div className="space-y-4">
          <div className="grid grid-cols-4 gap-4">
            <KPICard label="Today" value={formatCurrency(revenueToday)} color="green" />
            <KPICard label="This Week" value={formatCurrency(revenueMonth)} color="blue" />
            <KPICard label="This Month" value={formatCurrency(revenueMonth)} color="purple" />
            <KPICard label="All Time" value={formatCurrency(revenueAll)} color="teal" />
          </div>
          <DataTable columns={invoiceColumns} data={invoices} emptyMessage="No invoices yet" />
        </div>
      )}

      {tab === "Payments" && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-4">
            <KPICard label="Outstanding Dues" value={formatCurrency(outstanding)} color="amber" />
            <KPICard label="Total Paid" value={formatCurrency(totalPaid)} color="green" />
            <KPICard label="Contacts with Dues" value={activeDues} color="red" />
          </div>
          <DataTable
            columns={[
              { key: "name", header: "Contact" },
              { key: "billed", header: "Total Billed", render: (r) => formatCurrency(r.billed) },
              { key: "paid", header: "Paid", render: (r) => formatCurrency(r.paid) },
              { key: "outstanding", header: "Outstanding", render: (r) => <span className="font-medium text-red-600">{formatCurrency(r.outstanding)}</span> },
            ]}
            data={ledger}
            emptyMessage="No ledger data yet"
          />
        </div>
      )}

      {tab === "Profit" && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-4">
            <KPICard label="Today's Profit" value={formatCurrency(profitToday)} color="blue" />
            <KPICard label="This Month" value={formatCurrency(profitMonth)} color="green" />
            <KPICard label="All Time" value={formatCurrency(profitAll)} color="purple" />
          </div>
          <div className="rounded-card border border-border bg-white p-4">
            <h3 className="mb-3 font-semibold">Revenue (last 6 months)</h3>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={revenueSeries}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip formatter={(v) => formatCurrency(v)} />
                <Bar dataKey="revenue" fill="#22c55e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="rounded-card border border-border bg-white p-4">
            <h3 className="mb-3 font-semibold">Top Selling Products</h3>
            {topProducts.map((p) => {
              const max = topProducts[0]?.amount || 1;
              return (
                <div key={p.name} className="mb-2">
                  <div className="flex justify-between text-sm"><span>{p.name}</span><span>{formatCurrency(p.amount)}</span></div>
                  <div className="h-2 rounded-full bg-slate-100">
                    <div className="h-2 rounded-full bg-primary" style={{ width: `${(p.amount / max) * 100}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <Modal open={builderOpen} onClose={() => setBuilderOpen(false)} title="New Invoice" wide>
        <InvoiceBuilder
          contacts={contacts}
          products={products}
          tenant={tenant}
          onCreated={refetch}
          onClose={() => setBuilderOpen(false)}
        />
      </Modal>

      <Modal open={!!paymentModal} onClose={() => setPaymentModal(null)} title="Record Payment">
        {paymentModal && (
          <form onSubmit={submitPayment} className="space-y-3">
            <p className="text-sm text-text-secondary">
              Invoice {paymentModal.invoice_number} — Outstanding: {formatCurrency(paymentModal.outstanding_amount)}
            </p>
            <input
              type="number"
              step="0.01"
              value={paymentAmount}
              onChange={(e) => setPaymentAmount(e.target.value)}
              placeholder="Amount Paid"
              className="input"
              required
            />
            <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)} className="input">
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
              <option value="bank">Bank Transfer</option>
              <option value="credit">Credit</option>
            </select>
            <button type="submit" className="w-full btn-primary py-2.5">Record Payment</button>
          </form>
        )}
      </Modal>
    </div>
  );
}
