import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Leaf } from "lucide-react";
import toast from "react-hot-toast";
import { useAuth } from "../hooks/useAuth";

export default function Login() {
  const { login, loginDemo, loading } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    try {
      await login(email, password);
      navigate("/");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Login failed");
    }
  }

  async function handleDemo(kind) {
    try {
      await loginDemo(kind);
      navigate("/");
    } catch (err) {
      toast.error("Demo login failed. Is the backend running and seeded?");
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg">
      <div className="w-full max-w-sm rounded-card border border-border bg-white p-8 shadow-sm">
        <div className="mb-6 flex flex-col items-center gap-2">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-sidebar">
            <Leaf size={22} className="text-primary" />
          </div>
          <h1 className="text-xl font-bold">Gnanova Biz</h1>
          <p className="text-sm text-text-secondary">Sign in to your account</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full rounded-control border border-border px-3.5 py-2.5 text-sm focus:border-primary focus:outline-none"
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="w-full rounded-control border border-border px-3.5 py-2.5 text-sm focus:border-primary focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-control bg-primary py-2.5 text-sm font-medium text-white hover:bg-primary/90 disabled:opacity-60"
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <div className="mt-6">
          <p className="mb-2 text-center text-xs text-text-muted">Or try a demo account</p>
          <div className="flex gap-2">
            <button
              onClick={() => handleDemo("owner")}
              className="flex-1 rounded-control bg-slate-100 py-2 text-xs font-medium text-text-primary hover:bg-slate-200"
            >
              Owner
            </button>
            <button
              onClick={() => handleDemo("manager")}
              className="flex-1 rounded-control bg-slate-100 py-2 text-xs font-medium text-text-primary hover:bg-slate-200"
            >
              Manager
            </button>
            <button
              onClick={() => handleDemo("demo")}
              className="flex-1 rounded-control bg-slate-100 py-2 text-xs font-medium text-text-primary hover:bg-slate-200"
            >
              Demo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
