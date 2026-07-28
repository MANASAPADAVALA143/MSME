import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import DataTable from "../components/DataTable";
import StatusBadge from "../components/StatusBadge";
import Modal from "../components/Modal";
import KPICard from "../components/KPICard";
import api from "../lib/api";
import { formatCurrency } from "../lib/utils";
import { Truck, Clock, CheckCircle2, PackageCheck } from "lucide-react";

export default function PurchaseOrders() {
  const [pos, setPos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ supplier_name: "", supplier_mobile: "", items: [], notes: "" });
  const [lineItem, setLineItem] = useState({ name: "", qty: 1, unit_price: 0 });

  function load() {
    api.get("/purchase-orders").then((res) => setPos(res.data)).finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, []);

  const pending = pos.filter((p) => p.status === "Sent" || p.status === "Draft");
  const confirmed = pos.filter((p) => p.status === "Confirmed");
  const received = pos.filter((p) => p.status === "Received");

  function addLineItem() {
    if (!lineItem.name) return;
    const amount = Number(lineItem.qty) * Number(lineItem.unit_price);
    setForm((f) => ({ ...f, items: [...f.items, { ...lineItem, amount }] }));
    setLineItem({ name: "", qty: 1, unit_price: 0 });
  }

  async function submitPO(e) {
    e.preventDefault();
    if (form.items.length === 0) {
      toast.error("Add at least one item");
      return;
    }
    try {
      await api.post("/purchase-orders", form);
      toast.success("Purchase order created");
      setModalOpen(false);
      setForm({ supplier_name: "", supplier_mobile: "", items: [], notes: "" });
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to create PO");
    }
  }

  async function autoGenerate() {
    try {
      await api.post("/purchase-orders/auto-generate");
      toast.success("Auto-generated PO from low stock items");
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || "No low stock items to reorder");
    }
  }

  async function sendSupplier(id) {
    try {
      await api.post(`/purchase-orders/${id}/send-supplier`);
      toast.success("Sent to supplier via WhatsApp");
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to send");
    }
  }

  const columns = [
    { key: "po_number", header: "PO Number" },
    { key: "supplier_name", header: "Supplier" },
    { key: "items", header: "Items", render: (row) => row.items.map((i) => i.name).join(", ") },
    { key: "total_amount", header: "Total", render: (row) => formatCurrency(row.total_amount) },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
    { key: "auto_generated", header: "Auto", render: (row) => (row.auto_generated ? <StatusBadge status="Draft" /> : "-") },
    {
      key: "actions",
      header: "Actions",
      render: (row) => (
        <button onClick={() => sendSupplier(row.id)} className="text-xs font-medium text-primary hover:underline">
          Send WhatsApp
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-end gap-2">
        <button onClick={autoGenerate} className="btn-secondary">Auto-create from Low Stock</button>
        <button onClick={() => setModalOpen(true)} className="btn-primary">+ New PO</button>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <KPICard label="Total POs" value={pos.length} icon={Truck} color="blue" />
        <KPICard label="Pending" value={pending.length} icon={Clock} color="amber" />
        <KPICard label="Confirmed" value={confirmed.length} icon={CheckCircle2} color="purple" />
        <KPICard label="Received" value={received.length} icon={PackageCheck} color="green" />
      </div>

      {loading ? <p className="text-sm text-text-muted">Loading...</p> : <DataTable columns={columns} data={pos} emptyMessage="No purchase orders yet" />}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New Purchase Order" wide>
        <form onSubmit={submitPO} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <input value={form.supplier_name} onChange={(e) => setForm((f) => ({ ...f, supplier_name: e.target.value }))} placeholder="Supplier Name" className="input" />
            <input value={form.supplier_mobile} onChange={(e) => setForm((f) => ({ ...f, supplier_mobile: e.target.value }))} placeholder="Supplier Mobile" className="input" />
          </div>
          <div className="rounded-control border border-border p-3">
            <div className="flex gap-2">
              <input value={lineItem.name} onChange={(e) => setLineItem((l) => ({ ...l, name: e.target.value }))} placeholder="Item name" className="input" />
              <input type="number" value={lineItem.qty} onChange={(e) => setLineItem((l) => ({ ...l, qty: e.target.value }))} placeholder="Qty" className="input w-24" />
              <input type="number" step="0.01" value={lineItem.unit_price} onChange={(e) => setLineItem((l) => ({ ...l, unit_price: e.target.value }))} placeholder="Price" className="input w-28" />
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
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <textarea value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Notes" className="input" />
          <button type="submit" className="w-full btn-primary py-2.5">Create Purchase Order</button>
        </form>
      </Modal>
    </div>
  );
}
