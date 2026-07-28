import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import DataTable from "../components/DataTable";
import StatusBadge from "../components/StatusBadge";
import Modal from "../components/Modal";
import KPICard from "../components/KPICard";
import api from "../lib/api";
import { formatCurrency, formatDate } from "../lib/utils";
import { ShoppingCart, Clock, Truck as TruckIcon, CheckCircle2, TrendingUp } from "lucide-react";

export default function Orders() {
  const [orders, setOrders] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ contact_id: "", items: [], delivery_address: "", notes: "", source: "manual" });
  const [lineItem, setLineItem] = useState({ product_id: "", name: "", qty: 1, unit_price: 0 });

  function loadOrders() {
    api.get("/orders").then((res) => setOrders(res.data)).finally(() => setLoading(false));
  }

  useEffect(() => {
    loadOrders();
    api.get("/contacts").then((res) => setContacts(res.data));
    api.get("/products").then((res) => setProducts(res.data));
  }, []);

  const total = orders.filter((o) => o.status !== "Cancelled").reduce((s, o) => s + Number(o.total_amount), 0);
  const today = new Date().toDateString();
  const todaysOrders = orders.filter((o) => new Date(o.created_at).toDateString() === today);
  const pending = orders.filter((o) => o.status === "Pending");
  const delivered = orders.filter((o) => o.status === "Delivered");

  function addLineItem() {
    if (!lineItem.name || !lineItem.qty) return;
    const amount = Number(lineItem.qty) * Number(lineItem.unit_price);
    setForm((f) => ({ ...f, items: [...f.items, { ...lineItem, amount }] }));
    setLineItem({ product_id: "", name: "", qty: 1, unit_price: 0 });
  }

  function removeLineItem(idx) {
    setForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }));
  }

  function selectProduct(id) {
    const product = products.find((p) => p.id === id);
    if (product) {
      setLineItem({ product_id: product.id, name: product.name, qty: 1, unit_price: product.selling_price });
    }
  }

  async function submitOrder(e) {
    e.preventDefault();
    if (form.items.length === 0) {
      toast.error("Add at least one item");
      return;
    }
    const totalAmount = form.items.reduce((s, i) => s + i.amount, 0);
    try {
      await api.post("/orders", { ...form, total_amount: totalAmount });
      toast.success("Order created");
      setModalOpen(false);
      setForm({ contact_id: "", items: [], delivery_address: "", notes: "", source: "manual" });
      loadOrders();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to create order");
    }
  }

  async function createInvoiceFromOrder(orderId) {
    try {
      const res = await api.post(`/orders/${orderId}/create-invoice`);
      toast.success(`Invoice ${res.data.invoice_number} created`);
      loadOrders();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to create invoice");
    }
  }

  const columns = [
    { key: "order_number", header: "Order #" },
    {
      key: "contact_id",
      header: "Contact",
      render: (row) => contacts.find((c) => c.id === row.contact_id)?.name || "-",
    },
    { key: "items", header: "Items", render: (row) => row.items.map((i) => i.name).join(", ") },
    { key: "total_amount", header: "Total", render: (row) => formatCurrency(row.total_amount) },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
    { key: "source", header: "Source", render: (row) => <StatusBadge status={row.source} /> },
    { key: "created_at", header: "Date", render: (row) => formatDate(row.created_at) },
    {
      key: "actions",
      header: "Actions",
      render: (row) => (
        <button
          disabled={!!row.invoice_id}
          onClick={() => createInvoiceFromOrder(row.id)}
          className="text-xs font-medium text-primary hover:underline disabled:text-text-muted"
        >
          {row.invoice_id ? "Invoiced" : "Create Invoice"}
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button onClick={() => setModalOpen(true)} className="btn-primary">+ New Order</button>
      </div>

      <div className="grid grid-cols-5 gap-3">
        <KPICard label="Total Orders" value={orders.length} icon={ShoppingCart} color="purple" />
        <KPICard label="Today's Orders" value={todaysOrders.length} icon={Clock} color="blue" />
        <KPICard label="Pending" value={pending.length} icon={TruckIcon} color="amber" />
        <KPICard label="Delivered" value={delivered.length} icon={CheckCircle2} color="green" />
        <KPICard label="Revenue" value={formatCurrency(total)} icon={TrendingUp} color="indigo" />
      </div>

      {loading ? (
        <p className="text-sm text-text-muted">Loading orders...</p>
      ) : (
        <DataTable columns={columns} data={orders} emptyMessage="No orders yet" />
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New Order" wide>
        <form onSubmit={submitOrder} className="space-y-3">
          <select
            value={form.contact_id}
            onChange={(e) => setForm((f) => ({ ...f, contact_id: e.target.value }))}
            className="input"
            required
          >
            <option value="">Select contact...</option>
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>{c.name} - {c.mobile}</option>
            ))}
          </select>

          <div className="rounded-control border border-border p-3">
            <div className="flex gap-2">
              <select
                value={lineItem.product_id}
                onChange={(e) => selectProduct(e.target.value)}
                className="input"
              >
                <option value="">Select product...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                value={lineItem.qty}
                onChange={(e) => setLineItem((l) => ({ ...l, qty: e.target.value }))}
                className="input w-24"
                placeholder="Qty"
              />
              <input
                type="number"
                step="0.01"
                value={lineItem.unit_price}
                onChange={(e) => setLineItem((l) => ({ ...l, unit_price: e.target.value }))}
                className="input w-28"
                placeholder="Price"
              />
              <button type="button" onClick={addLineItem} className="btn-secondary whitespace-nowrap">Add Item</button>
            </div>

            {form.items.length > 0 && (
              <table className="mt-3 w-full text-sm">
                <tbody>
                  {form.items.map((item, idx) => (
                    <tr key={idx} className="border-t border-border">
                      <td className="py-1.5">{item.name}</td>
                      <td className="py-1.5">x{item.qty}</td>
                      <td className="py-1.5">{formatCurrency(item.amount)}</td>
                      <td className="py-1.5 text-right">
                        <button type="button" onClick={() => removeLineItem(idx)} className="text-xs text-red-600">
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <textarea
            value={form.delivery_address}
            onChange={(e) => setForm((f) => ({ ...f, delivery_address: e.target.value }))}
            placeholder="Delivery address"
            className="input"
          />
          <textarea
            value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            placeholder="Notes"
            className="input"
          />
          <select
            value={form.source}
            onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))}
            className="input"
          >
            <option value="manual">Manual</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="voice">Voice</option>
            <option value="web">Web</option>
          </select>

          <button type="submit" className="w-full btn-primary py-2.5">Create Order</button>
        </form>
      </Modal>
    </div>
  );
}
