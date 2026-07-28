import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import toast from "react-hot-toast";
import { useInventory } from "../hooks/useInventory";
import DataTable from "../components/DataTable";
import StatusBadge from "../components/StatusBadge";
import Modal from "../components/Modal";
import KPICard from "../components/KPICard";
import { formatCurrency } from "../lib/utils";
import { Package, AlertTriangle, PackageX, Wallet } from "lucide-react";
import api from "../lib/api";

const UNITS = ["pcs", "kg", "litre", "box", "dozen", "metre", "bag", "gram"];
const GST_RATES = [0, 5, 12, 18, 28];

function stockStatus(p) {
  if (p.stock_qty <= 0) return "Out of Stock";
  if (p.stock_qty <= p.reorder_level) return "Low Stock";
  return "Active";
}

export default function Inventory() {
  const { products, loading, createProduct, updateProduct, deleteProduct, refetch } = useInventory();
  const [filter, setFilter] = useState("All");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const { register, handleSubmit, reset } = useForm();

  const lowStock = products.filter((p) => p.stock_qty <= p.reorder_level && p.stock_qty > 0);
  const outOfStock = products.filter((p) => p.stock_qty <= 0);
  const totalValue = products.reduce((sum, p) => sum + p.stock_qty * p.purchase_price, 0);

  const filtered = useMemo(() => {
    if (filter === "Low Stock") return lowStock;
    if (filter === "Out of Stock") return outOfStock;
    return products;
  }, [products, filter, lowStock, outOfStock]);

  function openAdd() {
    setEditing(null);
    reset({ name: "", category: "", sku: "", unit: "pcs", purchase_price: 0, selling_price: 0, dealer_price: 0, stock_qty: 0, reorder_level: 10, gst_rate: 18, hsn_code: "" });
    setModalOpen(true);
  }

  function openEdit(product) {
    setEditing(product);
    reset(product);
    setModalOpen(true);
  }

  async function onSubmit(data) {
    const payload = {
      ...data,
      purchase_price: Number(data.purchase_price),
      selling_price: Number(data.selling_price),
      dealer_price: Number(data.dealer_price),
      stock_qty: Number(data.stock_qty),
      reorder_level: Number(data.reorder_level),
      gst_rate: Number(data.gst_rate),
    };
    try {
      if (editing) {
        await updateProduct(editing.id, payload);
        toast.success("Product updated");
      } else {
        await createProduct(payload);
        toast.success("Product added");
      }
      setModalOpen(false);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to save product");
    }
  }

  async function autoCreatePO() {
    try {
      await api.post("/purchase-orders/auto-generate");
      toast.success("Purchase order created from low stock items");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Could not auto-create PO");
    }
  }

  const columns = [
    { key: "name", header: "Product Name" },
    { key: "category", header: "Category" },
    { key: "sku", header: "SKU" },
    { key: "stock_qty", header: "Stock", render: (row) => `${row.stock_qty} ${row.unit}` },
    { key: "reorder_level", header: "Reorder Level" },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={stockStatus(row)} /> },
    { key: "purchase_price", header: "Purchase Price", render: (row) => formatCurrency(row.purchase_price) },
    { key: "selling_price", header: "Selling Price", render: (row) => formatCurrency(row.selling_price) },
    { key: "gst_rate", header: "GST", render: (row) => `${row.gst_rate}%` },
    {
      key: "actions",
      header: "Actions",
      render: (row) => (
        <div className="flex gap-2">
          <button onClick={() => openEdit(row)} className="text-xs font-medium text-primary hover:underline">
            Edit
          </button>
          <button onClick={() => deleteProduct(row.id)} className="text-xs font-medium text-red-600 hover:underline">
            Delete
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button onClick={openAdd} className="btn-primary">+ Add Product</button>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <KPICard label="Total Products" value={products.length} icon={Package} color="blue" />
        <KPICard label="Low Stock Items" value={lowStock.length} icon={AlertTriangle} color="amber" />
        <KPICard label="Out of Stock" value={outOfStock.length} icon={PackageX} color="red" />
        <KPICard label="Inventory Value" value={formatCurrency(totalValue)} icon={Wallet} color="green" />
      </div>

      {lowStock.length > 0 && (
        <div className="flex items-center justify-between rounded-card border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>⚠️ {lowStock.length} items are running low — Create Purchase Order</span>
          <button onClick={autoCreatePO} className="rounded-control bg-red-600 px-3 py-1.5 text-xs font-medium text-white">
            Auto-create PO
          </button>
        </div>
      )}

      <div className="flex gap-2">
        {["All", "Low Stock", "Out of Stock"].map((pill) => (
          <button
            key={pill}
            onClick={() => setFilter(pill)}
            className={`rounded-badge px-3 py-1.5 text-xs font-medium ${
              filter === pill ? "bg-primary text-white" : "bg-slate-100 text-text-secondary hover:bg-slate-200"
            }`}
          >
            {pill}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-text-muted">Loading inventory...</p>
      ) : (
        <DataTable columns={columns} data={filtered} emptyMessage="No products yet" />
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit Product" : "Add Product"}>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
          <input {...register("name", { required: true })} placeholder="Name" className="input" />
          <input {...register("category")} placeholder="Category" className="input" />
          <input {...register("sku")} placeholder="SKU" className="input" />
          <select {...register("unit")} className="input">
            {UNITS.map((u) => (
              <option key={u} value={u}>{u}</option>
            ))}
          </select>
          <div className="grid grid-cols-3 gap-3">
            <input type="number" step="0.01" {...register("purchase_price")} placeholder="Purchase Price" className="input" />
            <input type="number" step="0.01" {...register("selling_price")} placeholder="Selling Price" className="input" />
            <input type="number" step="0.01" {...register("dealer_price")} placeholder="Dealer Price" className="input" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input type="number" step="0.01" {...register("stock_qty")} placeholder="Stock Qty" className="input" />
            <input type="number" step="0.01" {...register("reorder_level")} placeholder="Reorder Level" className="input" />
          </div>
          <select {...register("gst_rate")} className="input">
            {GST_RATES.map((r) => (
              <option key={r} value={r}>{r}%</option>
            ))}
          </select>
          <input {...register("hsn_code")} placeholder="HSN Code" className="input" />
          <button type="submit" className="w-full btn-primary py-2.5">Save Product</button>
        </form>
      </Modal>
    </div>
  );
}
