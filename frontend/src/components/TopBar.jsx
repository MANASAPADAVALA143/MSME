import { useLocation } from "react-router-dom";

const TITLES = {
  "/": "Dashboard",
  "/contacts": "Contacts",
  "/inventory": "Inventory Management",
  "/orders": "Orders",
  "/billing": "Billing & Invoices",
  "/purchase-orders": "Purchase Orders",
  "/campaigns": "WhatsApp Campaigns",
  "/voice-agent": "Voice Agent",
  "/whatsapp-inbox": "WhatsApp Inbox",
  "/analytics": "Analytics",
  "/settings": "Settings",
};

export default function TopBar() {
  const { pathname } = useLocation();
  const title = TITLES[pathname] || "Gnanova Biz";

  return (
    <header className="flex items-center justify-between border-b border-border bg-white px-6 py-4">
      <h1 className="page-title">{title}</h1>
    </header>
  );
}
