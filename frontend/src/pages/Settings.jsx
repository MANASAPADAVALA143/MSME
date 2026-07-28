import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import api from "../lib/api";

const TABS = ["Business Profile", "WhatsApp", "Voice Agent", "Team", "Billing Plan"];
const INDUSTRIES = [
  { value: "paints_wholesale", label: "Paints Wholesale" },
  { value: "organic_food", label: "Organic Food" },
  { value: "clinic", label: "Clinic" },
  { value: "restaurant", label: "Restaurant" },
  { value: "retail", label: "Retail" },
  { value: "other", label: "Other" },
];

export default function Settings() {
  const [tab, setTab] = useState("Business Profile");
  const [tenant, setTenant] = useState(null);
  const [twilioSid, setTwilioSid] = useState("");
  const [twilioToken, setTwilioToken] = useState("");
  const [testPhone, setTestPhone] = useState("");

  useEffect(() => {
    api.get("/settings").then((res) => setTenant(res.data));
  }, []);

  async function saveProfile(e) {
    e.preventDefault();
    try {
      const res = await api.put("/settings", {
        business_name: tenant.business_name,
        industry: tenant.industry,
        gstin: tenant.gstin,
        address: tenant.address,
        city: tenant.city,
        state: tenant.state,
        owner_phone: tenant.owner_phone,
      });
      setTenant(res.data);
      toast.success("Business profile saved");
    } catch (err) {
      toast.error("Failed to save");
    }
  }

  async function saveWhatsApp(e) {
    e.preventDefault();
    try {
      const res = await api.put("/settings", { twilio_number: tenant.twilio_number });
      setTenant(res.data);
      toast.success("WhatsApp settings saved (Twilio SID/Token stored server-side via .env)");
    } catch (err) {
      toast.error("Failed to save");
    }
  }

  async function testWhatsApp() {
    if (!testPhone) return toast.error("Enter a phone number to test");
    try {
      await api.post("/settings/test-whatsapp", null, { params: { phone_number: testPhone } });
      toast.success("Test message sent (or skipped if Twilio isn't configured)");
    } catch (err) {
      toast.error("Test failed");
    }
  }

  async function saveVoiceAgent(e) {
    e.preventDefault();
    try {
      const res = await api.put("/settings", { vapi_assistant_id: tenant.vapi_assistant_id });
      setTenant(res.data);
      toast.success("Voice agent settings saved");
    } catch (err) {
      toast.error("Failed to save");
    }
  }

  async function testVapi() {
    if (!testPhone) return toast.error("Enter a phone number to test");
    try {
      await api.post("/settings/test-vapi", null, { params: { phone_number: testPhone } });
      toast.success("Test call triggered (or skipped if VAPI isn't configured)");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Test failed");
    }
  }

  if (!tenant) return <p className="text-sm text-text-muted">Loading settings...</p>;

  return (
    <div className="space-y-4">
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

      {tab === "Business Profile" && (
        <form onSubmit={saveProfile} className="max-w-lg space-y-3 rounded-card border border-border bg-white p-4">
          <input value={tenant.business_name || ""} onChange={(e) => setTenant((t) => ({ ...t, business_name: e.target.value }))} placeholder="Business Name" className="input" />
          <input value={tenant.gstin || ""} onChange={(e) => setTenant((t) => ({ ...t, gstin: e.target.value }))} placeholder="GSTIN" className="input" />
          <input value={tenant.address || ""} onChange={(e) => setTenant((t) => ({ ...t, address: e.target.value }))} placeholder="Address" className="input" />
          <div className="grid grid-cols-2 gap-3">
            <input value={tenant.city || ""} onChange={(e) => setTenant((t) => ({ ...t, city: e.target.value }))} placeholder="City" className="input" />
            <input value={tenant.state || ""} onChange={(e) => setTenant((t) => ({ ...t, state: e.target.value }))} placeholder="State" className="input" />
          </div>
          <select value={tenant.industry} onChange={(e) => setTenant((t) => ({ ...t, industry: e.target.value }))} className="input">
            {INDUSTRIES.map((i) => (
              <option key={i.value} value={i.value}>{i.label}</option>
            ))}
          </select>
          <input value={tenant.owner_phone || ""} onChange={(e) => setTenant((t) => ({ ...t, owner_phone: e.target.value }))} placeholder="Owner Phone" className="input" />
          <button type="submit" className="btn-primary">Save Profile</button>
        </form>
      )}

      {tab === "WhatsApp" && (
        <form onSubmit={saveWhatsApp} className="max-w-lg space-y-3 rounded-card border border-border bg-white p-4">
          <input value={twilioSid} onChange={(e) => setTwilioSid(e.target.value)} placeholder="Twilio Account SID" className="input" />
          <input value={twilioToken} onChange={(e) => setTwilioToken(e.target.value)} placeholder="Twilio Auth Token" className="input" type="password" />
          <input value={tenant.twilio_number || ""} onChange={(e) => setTenant((t) => ({ ...t, twilio_number: e.target.value }))} placeholder="WhatsApp From Number" className="input" />
          <p className="text-xs text-text-muted">Credentials are configured server-side via backend/.env for security.</p>
          <button type="submit" className="btn-primary">Save</button>
          <div className="flex gap-2 pt-2">
            <input value={testPhone} onChange={(e) => setTestPhone(e.target.value)} placeholder="Test phone number" className="input" />
            <button type="button" onClick={testWhatsApp} className="btn-secondary whitespace-nowrap">Test WhatsApp</button>
          </div>
        </form>
      )}

      {tab === "Voice Agent" && (
        <form onSubmit={saveVoiceAgent} className="max-w-lg space-y-3 rounded-card border border-border bg-white p-4">
          <input value={tenant.vapi_assistant_id || ""} onChange={(e) => setTenant((t) => ({ ...t, vapi_assistant_id: e.target.value }))} placeholder="VAPI Assistant ID" className="input" />
          <p className="text-xs text-text-muted">VAPI API key is configured server-side via backend/.env.</p>
          <button type="submit" className="btn-primary">Save</button>
          <div className="flex gap-2 pt-2">
            <input value={testPhone} onChange={(e) => setTestPhone(e.target.value)} placeholder="Test phone number" className="input" />
            <button type="button" onClick={testVapi} className="btn-secondary whitespace-nowrap">Test Call</button>
          </div>
        </form>
      )}

      {tab === "Team" && (
        <div className="max-w-lg space-y-3 rounded-card border border-border bg-white p-4">
          <div className="flex gap-2">
            <input placeholder="Email" className="input" />
            <select className="input w-40">
              <option>Owner</option>
              <option>Manager</option>
              <option>Staff</option>
            </select>
            <button className="btn-primary whitespace-nowrap">Invite</button>
          </div>
          <p className="text-xs text-text-muted">Team invitations require Supabase auth configured in .env.</p>
        </div>
      )}

      {tab === "Billing Plan" && (
        <div className="max-w-lg space-y-3 rounded-card border border-border bg-white p-4">
          <p className="text-sm">Current plan: <span className="font-semibold capitalize">{tenant.plan}</span></p>
          <div className="flex gap-2">
            {["starter", "growth", "pro"].map((plan) => (
              <span key={plan} className={`rounded-badge px-3 py-1.5 text-xs font-medium ${tenant.plan === plan ? "bg-primary text-white" : "bg-slate-100"}`}>
                {plan}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
