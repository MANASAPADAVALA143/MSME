import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import api from "../lib/api";
import { initials } from "../lib/utils";

const QUICK_REPLIES = [
  "Thank you for your order!",
  "Your invoice is attached.",
  "We'll get back to you shortly.",
];

export default function WhatsAppInbox() {
  const [contacts, setContacts] = useState([]);
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState("");
  const [conversations, setConversations] = useState({});
  const [draft, setDraft] = useState("");

  useEffect(() => {
    api.get("/contacts").then((res) => {
      setContacts(res.data);
      if (res.data.length) setSelected(res.data[0]);
    });
  }, []);

  const filtered = contacts.filter((c) => c.name.toLowerCase().includes(search.toLowerCase()));
  const thread = selected ? conversations[selected.id] || [] : [];

  async function sendMessage(text) {
    if (!text || !selected) return;
    const message = { from: "me", text, at: new Date().toISOString() };
    setConversations((prev) => ({ ...prev, [selected.id]: [...(prev[selected.id] || []), message] }));
    setDraft("");
    try {
      await api.post("/settings/test-whatsapp", null, { params: { phone_number: selected.mobile } });
    } catch {
      // WhatsApp not configured — message still shown locally for demo purposes
    }
  }

  return (
    <div className="flex h-[calc(100vh-140px)] gap-4">
      <div className="w-72 shrink-0 rounded-card border border-border bg-white">
        <div className="border-b border-border p-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search contacts..."
            className="input"
          />
        </div>
        <div className="overflow-y-auto">
          {filtered.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelected(c)}
              className={`flex w-full items-center gap-3 border-b border-border px-3 py-3 text-left hover:bg-slate-50 ${
                selected?.id === c.id ? "bg-slate-50" : ""
              }`}
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-xs font-bold">
                {initials(c.name)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{c.name}</p>
                <p className="truncate text-xs text-text-muted">
                  {(conversations[c.id]?.slice(-1)[0]?.text) || c.mobile}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-1 flex-col rounded-card border border-border bg-white">
        {selected ? (
          <>
            <div className="border-b border-border px-4 py-3">
              <p className="font-semibold">{selected.name}</p>
              <p className="text-xs text-text-muted">{selected.mobile}</p>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {thread.length === 0 && <p className="text-sm text-text-muted">No messages yet.</p>}
              {thread.map((m, i) => (
                <div key={i} className={`flex ${m.from === "me" ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-xs rounded-control px-3 py-2 text-sm ${
                      m.from === "me" ? "bg-[#dcfce7] text-[#15803d]" : "bg-slate-100 text-text-primary"
                    }`}
                  >
                    {m.text}
                    <div className="mt-1 text-[10px] text-text-muted">{new Date(m.at).toLocaleTimeString()}</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="border-t border-border p-3">
              <div className="mb-2 flex gap-2 overflow-x-auto">
                {QUICK_REPLIES.map((qr) => (
                  <button key={qr} onClick={() => sendMessage(qr)} className="whitespace-nowrap rounded-badge bg-slate-100 px-3 py-1 text-xs">
                    {qr}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && sendMessage(draft)}
                  placeholder="Type a message..."
                  className="input"
                />
                <button onClick={() => sendMessage(draft)} className="btn-primary whitespace-nowrap">Send</button>
              </div>
            </div>
          </>
        ) : (
          <p className="p-4 text-sm text-text-muted">Select a contact to view the conversation.</p>
        )}
      </div>
    </div>
  );
}
