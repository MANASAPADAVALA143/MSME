import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import DataTable from "../components/DataTable";
import StatusBadge from "../components/StatusBadge";
import Modal from "../components/Modal";
import api from "../lib/api";

const FESTIVAL_TEMPLATES = {
  Diwali: "Happy Diwali {{name}}! 🪔 Enjoy special festive discounts this week.",
  Sankranti: "Happy Sankranti {{name}}! Celebrate with our festive offers.",
  "New Year": "Wishing you a prosperous New Year, {{name}}! Special deals await.",
  Dussehra: "Happy Dussehra {{name}}! Check out our festive collection.",
  "Monthly Special": "Hi {{name}}, don't miss this month's special offers!",
};

export default function Campaigns() {
  const [campaigns, setCampaigns] = useState([]);
  const [inactiveCount, setInactiveCount] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ name: "", campaign_type: "custom", message_template: "", target: "all" });

  function load() {
    api.get("/campaigns").then((res) => setCampaigns(res.data));
    api.get("/analytics/summary").then((res) => setInactiveCount(res.data.inactive_contacts));
  }

  useEffect(() => { load(); }, []);

  async function sendReengagement() {
    try {
      const res = await api.post("/campaigns", {
        name: "Re-engagement Blast",
        campaign_type: "reengagement",
        message_template: "Hi {{name}}, we miss you! Come back for a special offer.",
      });
      await api.post(`/campaigns/${res.data.id}/send`, null, { params: { target: "inactive" } });
      toast.success(`Sent to ${inactiveCount} inactive contacts`);
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to send campaign");
    }
  }

  async function submitCampaign(e) {
    e.preventDefault();
    try {
      await api.post("/campaigns", form);
      toast.success("Campaign created");
      setModalOpen(false);
      setForm({ name: "", campaign_type: "custom", message_template: "", target: "all" });
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to create campaign");
    }
  }

  async function sendCampaign(id, target) {
    try {
      await api.post(`/campaigns/${id}/send`, null, { params: { target } });
      toast.success("Campaign sent");
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to send");
    }
  }

  const columns = [
    { key: "name", header: "Name" },
    { key: "campaign_type", header: "Type", render: (row) => <StatusBadge status={row.campaign_type || "custom"} /> },
    { key: "sent_count", header: "Sent" },
    { key: "delivered_count", header: "Delivered" },
    { key: "replied_count", header: "Replied" },
    { key: "order_count", header: "Orders" },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
    {
      key: "actions",
      header: "Actions",
      render: (row) => (
        <button onClick={() => sendCampaign(row.id, "all")} className="text-xs font-medium text-primary hover:underline">
          Send Now
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button onClick={() => setModalOpen(true)} className="btn-primary">+ New Campaign</button>
      </div>

      <div className="rounded-card p-6 text-white" style={{ background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)" }}>
        <p className="label text-white/60">Quick Send</p>
        <p className="mt-2 text-sm">
          {inactiveCount} contacts have been inactive for 60+ days. Send a personalized re-engagement message now.
        </p>
        <button onClick={sendReengagement} className="mt-4 btn-primary">
          Send Re-engagement to {inactiveCount} contacts
        </button>
      </div>

      <DataTable columns={columns} data={campaigns} emptyMessage="No campaigns yet" />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New Campaign">
        <form onSubmit={submitCampaign} className="space-y-3">
          <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Campaign Name" className="input" required />
          <select
            value={form.campaign_type}
            onChange={(e) => {
              const type = e.target.value;
              setForm((f) => ({ ...f, campaign_type: type, message_template: FESTIVAL_TEMPLATES[type] || f.message_template }));
            }}
            className="input"
          >
            <option value="festival">Festival</option>
            <option value="reengagement">Re-engagement</option>
            <option value="payment_reminder">Payment Reminder</option>
            <option value="stock_alert">Stock Alert</option>
            <option value="custom">Custom</option>
            {Object.keys(FESTIVAL_TEMPLATES).map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <select value={form.target} onChange={(e) => setForm((f) => ({ ...f, target: e.target.value }))} className="input">
            <option value="all">All contacts</option>
            <option value="active">Active only</option>
            <option value="inactive">Inactive only</option>
          </select>
          <textarea
            value={form.message_template}
            onChange={(e) => setForm((f) => ({ ...f, message_template: e.target.value }))}
            placeholder="Message template (use {{name}}, {{product}}, {{amount}})"
            className="input h-24"
          />
          {form.message_template && (
            <div className="rounded-control bg-slate-50 p-3 text-sm text-text-secondary">
              Preview: {form.message_template.replace("{{name}}", "Ramesh")}
            </div>
          )}
          <button type="submit" className="w-full btn-primary py-2.5">Create Campaign</button>
        </form>
      </Modal>
    </div>
  );
}
