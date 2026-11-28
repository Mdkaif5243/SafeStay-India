import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldCheck, Lock, Mail, Sparkles, AlertCircle, ArrowRight } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { DEMO_ACCOUNTS } from "../data/presets";

export default function LoginPage() {
  const { login, getHomeRouteForRole } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const user = await login({ email, password });
      navigate(getHomeRouteForRole(user.role), { replace: true });
    } catch (err) {
      setError(
        err?.response?.data?.message || "Invalid credentials. Check email/badge ID."
      );
    } finally {
      setLoading(false);
    }
  };

  const applyDemoAccount = (acc) => {
    setEmail(acc.email);
    setPassword(acc.password);
    setError("");
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-65px)] max-w-5xl items-center justify-center px-4 py-10">
      <div className="grid w-full gap-8 lg:grid-cols-12">
        {/* Left Info Panel */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/30 p-7 lg:col-span-5">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>RBAC • Zero-PII EVM • FastAPI AI</span>
            </div>
            <h1 className="mt-5 text-2xl font-bold tracking-tight text-white">
              {t("brandName")}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              {t("loginSubtitle")}
            </p>
          </div>

          <div className="mt-8 space-y-3 border-t border-slate-800/80 pt-6 text-xs text-slate-400">
            <div className="flex items-center justify-between">
              <span>EVM Registry</span>
              <span className="font-mono text-emerald-400">Ethereum Sepolia (11155111)</span>
            </div>
            <div className="flex items-center justify-between">
              <span>PII Encryption</span>
              <span className="font-mono text-slate-200">AES-256-GCM + RFC 8785</span>
            </div>
            <div className="flex items-center justify-between">
              <span>AI Anomaly Engine</span>
              <span className="font-mono text-slate-200">IsolationForest + Shapely</span>
            </div>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-7 shadow-2xl lg:col-span-7">
          <h2 className="text-xl font-bold text-white">{t("loginTitle")}</h2>
          <p className="mt-1 text-xs text-slate-400">
            Authenticate with your issued role credentials or select a demo chip below.
          </p>

          {error && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                {t("emailLabel")}
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="frro@safestay.gov.in or POL-ML-104"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                {t("passwordLabel")}
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span>{loading ? "Signing in..." : t("signInBtn")}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Quick Demo Chips */}
          <div className="mt-7 border-t border-slate-800 pt-5">
            <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
              <span>{t("quickDemoTitle")}</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => applyDemoAccount(acc)}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-left transition hover:border-emerald-500/50 hover:bg-slate-900"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-100">
                      {acc.label}
                    </div>
                    <div className="text-[11px] text-slate-400">{acc.email}</div>
                  </div>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                    {acc.badge}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
