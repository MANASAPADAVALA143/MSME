import { useState } from "react";
import { NavLink } from "react-router-dom";
import {
  LayoutGrid,
  Users,
  Package,
  ShoppingCart,
  FileText,
  Truck,
  Megaphone,
  Phone,
  MessageCircle,
  BarChart3,
  Settings as SettingsIcon,
  Menu,
  Leaf,
  LogOut,
} from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { initials } from "../lib/utils";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutGrid, end: true },
  { to: "/contacts", label: "Contacts", icon: Users },
  { to: "/inventory", label: "Inventory", icon: Package },
  { to: "/orders", label: "Orders", icon: ShoppingCart },
  { to: "/billing", label: "Billing", icon: FileText },
  { to: "/purchase-orders", label: "Purchase Orders", icon: Truck },
  { to: "/campaigns", label: "Campaigns", icon: Megaphone },
  { to: "/voice-agent", label: "Voice Agent", icon: Phone },
  { to: "/whatsapp-inbox", label: "WhatsApp Inbox", icon: MessageCircle },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/settings", label: "Settings", icon: SettingsIcon },
];

export default function Sidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const { user, logout } = useAuth();

  return (
    <aside
      className="flex flex-col bg-sidebar text-white transition-all duration-200"
      style={{ width: collapsed ? 64 : 230 }}
    >
      <div className="flex items-center justify-between px-4 py-4">
        {!collapsed && (
          <div className="flex items-center gap-2 font-bold">
            <Leaf size={20} className="text-primary" />
            <span>Gnanova Biz</span>
          </div>
        )}
        <button onClick={() => setCollapsed((c) => !c)} className="text-white/70 hover:text-white">
          <Menu size={18} />
        </button>
      </div>

      <nav className="flex-1 space-y-1 px-2">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-control px-3 py-2 text-sm transition-colors ${
                isActive ? "bg-sidebarActive text-primary" : "text-white/70 hover:bg-sidebarActive/60 hover:text-white"
              }`
            }
          >
            <Icon size={18} />
            {!collapsed && <span>{label}</span>}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-white/10 px-3 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/20 text-xs font-bold text-primary">
            {initials(user?.name || "U")}
          </div>
          {!collapsed && (
            <div className="flex-1 truncate">
              <p className="truncate text-sm font-medium">{user?.name}</p>
              <p className="truncate text-xs text-white/50">{user?.role}</p>
            </div>
          )}
          <button onClick={logout} title="Logout" className="text-white/60 hover:text-white">
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </aside>
  );
}
