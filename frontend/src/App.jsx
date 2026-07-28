import { Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { AuthProvider, useAuth } from "./hooks/useAuth";
import Sidebar from "./components/Sidebar";
import TopBar from "./components/TopBar";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Contacts from "./pages/Contacts";
import Inventory from "./pages/Inventory";
import Orders from "./pages/Orders";
import Billing from "./pages/Billing";
import PurchaseOrders from "./pages/PurchaseOrders";
import Campaigns from "./pages/Campaigns";
import VoiceAgent from "./pages/VoiceAgent";
import WhatsAppInbox from "./pages/WhatsAppInbox";
import Analytics from "./pages/Analytics";
import Settings from "./pages/Settings";

function ProtectedLayout({ children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return (
    <div className="flex h-screen overflow-hidden bg-bg">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <TopBar />
        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Toaster position="top-right" />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<ProtectedLayout><Dashboard /></ProtectedLayout>} />
        <Route path="/contacts" element={<ProtectedLayout><Contacts /></ProtectedLayout>} />
        <Route path="/inventory" element={<ProtectedLayout><Inventory /></ProtectedLayout>} />
        <Route path="/orders" element={<ProtectedLayout><Orders /></ProtectedLayout>} />
        <Route path="/billing" element={<ProtectedLayout><Billing /></ProtectedLayout>} />
        <Route path="/purchase-orders" element={<ProtectedLayout><PurchaseOrders /></ProtectedLayout>} />
        <Route path="/campaigns" element={<ProtectedLayout><Campaigns /></ProtectedLayout>} />
        <Route path="/voice-agent" element={<ProtectedLayout><VoiceAgent /></ProtectedLayout>} />
        <Route path="/whatsapp-inbox" element={<ProtectedLayout><WhatsAppInbox /></ProtectedLayout>} />
        <Route path="/analytics" element={<ProtectedLayout><Analytics /></ProtectedLayout>} />
        <Route path="/settings" element={<ProtectedLayout><Settings /></ProtectedLayout>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
