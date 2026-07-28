import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { useForm } from "react-hook-form";
import { useContacts } from "../hooks/useContacts";
import DataTable from "../components/DataTable";
import StatusBadge from "../components/StatusBadge";
import Modal from "../components/Modal";
import WhatsAppButton from "../components/WhatsAppButton";
import { formatCurrency, formatDate, initials } from "../lib/utils";

const FILTER_PILLS = ["All", "Active", "Inactive", "Overdue", "High Value"];

export default function Contacts() {
  const { contacts, loading, createContact, updateContact, deleteContact } = useContacts();
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const { register, handleSubmit, reset } = useForm();

  const filtered = useMemo(() => {
    return contacts.filter((c) => {
      if (search && !c.name.toLowerCase().includes(search.toLowerCase()) && !c.mobile.includes(search)) {
        return false;
      }
      if (filter === "Active") return c.status === "Active";
      if (filter === "Inactive") return c.status === "Inactive";
      if (filter === "Overdue") return c.outstanding_amount > 0;
      if (filter === "High Value") return c.total_purchases > 100000;
      return true;
    });
  }, [contacts, filter, search]);

  function openAdd() {
    setEditing(null);
    reset({ name: "", mobile: "", email: "", company: "", city: "", contact_type: "customer", credit_days: 0 });
    setModalOpen(true);
  }

  function openEdit(contact) {
    setEditing(contact);
    reset(contact);
    setModalOpen(true);
  }

  async function onSubmit(data) {
    try {
      if (editing) {
        await updateContact(editing.id, data);
        toast.success("Contact updated");
      } else {
        await createContact(data);
        toast.success("Contact added");
      }
      setModalOpen(false);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to save contact");
    }
  }

  const columns = [
    {
      key: "name",
      header: "Name",
      render: (row) => (
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-xs font-bold">
            {initials(row.name)}
          </span>
          <span className="font-medium">{row.name}</span>
        </div>
      ),
    },
    { key: "mobile", header: "Mobile" },
    { key: "contact_type", header: "Type" },
    { key: "city", header: "City" },
    {
      key: "outstanding_amount",
      header: "Outstanding",
      render: (row) => (
        <span className={row.outstanding_amount > 0 ? "font-medium text-red-600" : ""}>
          {formatCurrency(row.outstanding_amount)}
        </span>
      ),
    },
    { key: "last_order_date", header: "Last Order", render: (row) => formatDate(row.last_order_date) },
    { key: "credit_days", header: "Credit Days" },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
    {
      key: "actions",
      header: "Actions",
      render: (row) => (
        <div className="flex items-center gap-2">
          <WhatsAppButton phone={row.mobile} message={`Hi ${row.name}, `} />
          <button onClick={() => openEdit(row)} className="text-xs font-medium text-primary hover:underline">
            Edit
          </button>
          <button
            onClick={() => deleteContact(row.id)}
            className="text-xs font-medium text-red-600 hover:underline"
          >
            Delete
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          {FILTER_PILLS.map((pill) => (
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
        <button onClick={openAdd} className="rounded-control bg-primary px-4 py-2 text-sm font-medium text-white">
          + Add Contact
        </button>
      </div>

      <input
        type="text"
        placeholder="Search by name or mobile..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full max-w-sm rounded-control border border-border px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
      />

      {loading ? (
        <p className="text-sm text-text-muted">Loading contacts...</p>
      ) : (
        <DataTable columns={columns} data={filtered} emptyMessage="No contacts yet" />
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit Contact" : "Add Contact"}>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
          <input {...register("name", { required: true })} placeholder="Name" className="input" />
          <input {...register("mobile", { required: true })} placeholder="Mobile" className="input" />
          <input {...register("email")} placeholder="Email" className="input" />
          <input {...register("company")} placeholder="Company" className="input" />
          <input {...register("gstin")} placeholder="GSTIN" className="input" />
          <input {...register("city")} placeholder="City" className="input" />
          <input {...register("address")} placeholder="Address" className="input" />
          <select {...register("contact_type")} className="input">
            <option value="customer">Customer</option>
            <option value="dealer">Dealer</option>
            <option value="patient">Patient</option>
            <option value="client">Client</option>
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input type="number" {...register("credit_days")} placeholder="Credit Days" className="input" />
            <input type="number" {...register("credit_limit")} placeholder="Credit Limit" className="input" />
          </div>
          <button type="submit" className="w-full rounded-control bg-primary py-2.5 text-sm font-medium text-white">
            Save Contact
          </button>
        </form>
      </Modal>
    </div>
  );
}
