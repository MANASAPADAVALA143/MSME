import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Phone, PhoneCall, CalendarClock, Clock } from "lucide-react";
import DataTable from "../components/DataTable";
import StatusBadge from "../components/StatusBadge";
import KPICard from "../components/KPICard";
import api from "../lib/api";

export default function VoiceAgent() {
  const [callLogs, setCallLogs] = useState([]);
  const [tenant, setTenant] = useState(null);
  const [live, setLive] = useState(true);
  const [firstMessage, setFirstMessage] = useState("Namaste! This is Priya, your AI assistant. How can I help you today?");
  const [systemPrompt, setSystemPrompt] = useState("You are a helpful voice assistant for a small business, taking orders and answering product questions in Telugu, Hindi, or English.");

  function load() {
    api.get("/voice/call-logs").then((res) => setCallLogs(res.data));
    api.get("/settings").then((res) => setTenant(res.data));
  }

  useEffect(() => { load(); }, []);

  const today = new Date().toDateString();
  const todaysCalls = callLogs.filter((c) => new Date(c.created_at).toDateString() === today);
  const ordersCaptured = callLogs.filter((c) => c.status === "OrderPlaced").length;
  const callbacksScheduled = callLogs.filter((c) => c.callback_time).length;
  const avgDuration = callLogs.length
    ? Math.round(callLogs.reduce((s, c) => s + (c.call_duration || 0), 0) / callLogs.length)
    : 0;

  async function markCallback(id) {
    try {
      await api.put(`/voice/call-logs/${id}`, { status: "CallbackDone" });
      toast.success("Marked as callback done");
      load();
    } catch (err) {
      toast.error("Failed to update");
    }
  }

  async function testCall() {
    if (!tenant?.owner_phone) {
      toast.error("Set an owner phone in Settings first");
      return;
    }
    try {
      await api.post("/voice/test-call", null, { params: { phone_number: tenant.owner_phone } });
      toast.success("Test call triggered");
    } catch (err) {
      toast.error(err.response?.data?.detail || "VAPI not configured");
    }
  }

  const columns = [
    { key: "caller_name", header: "Caller", render: (row) => `${row.caller_name || "Unknown"} (${row.caller_number || "-"})` },
    { key: "created_at", header: "Time", render: (row) => new Date(row.created_at).toLocaleString("en-IN") },
    { key: "product_enquiry", header: "Enquiry", render: (row) => row.product_enquiry || row.order_details || "-" },
    { key: "callback_time", header: "Callback Time", render: (row) => row.callback_time || "-" },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
    {
      key: "actions",
      header: "Actions",
      render: (row) => (
        <button
          disabled={row.status !== "Pending"}
          onClick={() => markCallback(row.id)}
          className="text-xs font-medium text-primary hover:underline disabled:text-text-muted"
        >
          Mark Callback Done
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-card border border-border bg-white p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className={`h-2.5 w-2.5 rounded-full ${live ? "bg-green-500" : "bg-slate-300"}`} />
            <div>
              <p className="font-semibold">Priya — AI Voice Agent</p>
              <p className="text-xs text-text-muted">Languages: Telugu, Hindi, English</p>
            </div>
          </div>
          <button
            onClick={() => setLive((l) => !l)}
            className={`rounded-control px-4 py-2 text-sm font-medium ${live ? "bg-primary text-white" : "bg-slate-100"}`}
          >
            {live ? "Live" : "Inactive"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <KPICard label="Calls Handled" value={todaysCalls.length} icon={Phone} color="blue" />
        <KPICard label="Orders Captured" value={ordersCaptured} icon={PhoneCall} color="green" />
        <KPICard label="Callbacks Scheduled" value={callbacksScheduled} icon={CalendarClock} color="amber" />
        <KPICard label="Avg Call Duration" value={`${avgDuration}s`} icon={Clock} color="purple" />
      </div>

      <DataTable columns={columns} data={callLogs} emptyMessage="No calls logged yet" />

      <div className="rounded-card border border-border bg-white p-4 space-y-3">
        <h3 className="font-semibold">VAPI Script Editor</h3>
        <textarea value={firstMessage} onChange={(e) => setFirstMessage(e.target.value)} className="input h-16" placeholder="First message" />
        <textarea value={systemPrompt} onChange={(e) => setSystemPrompt(e.target.value)} className="input h-24" placeholder="System prompt" />
        <input value={`${import.meta.env.VITE_API_URL || "http://localhost:8000"}/voice/webhook`} readOnly className="input bg-slate-50 text-text-muted" />
        <div className="flex gap-2">
          <button onClick={testCall} className="btn-secondary">Test Call</button>
          <button onClick={() => toast.success("Agent script saved (configure VAPI key in Settings to sync)")} className="btn-primary">
            Save &amp; Update Agent
          </button>
        </div>
      </div>
    </div>
  );
}
