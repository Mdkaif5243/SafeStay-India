import { useState } from "react";
import {
  UserPlus,
  Sparkles,
  CheckCircle2,
  Copy,
  Check,
  Shield,
  Link2,
  AlertTriangle,
  QrCode,
} from "lucide-react";
import { govApi } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { ROUTE_PRESETS, SAMPLE_TOURIST_PROFILES } from "../data/presets";
import QrScannerPanel from "../components/QrScannerPanel";

export default function GovCheckinPage() {
  const { user } = useAuth();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState("checkin"); // "checkin" | "verify"
  const [sampleIndex, setSampleIndex] = useState(0);
  const [form, setForm] = useState({
    name: "",
    passportOrId: "",
    nationality: "",
    emergencyContact: "",
    validDays: 14,
    routePreset: "shillong",
    liveTrackingOptIn: false,
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [copiedId, setCopiedId] = useState(false);

  const fillSample = () => {
    const profile = SAMPLE_TOURIST_PROFILES[sampleIndex % SAMPLE_TOURIST_PROFILES.length];
    setForm({
      name: profile.name,
      passportOrId: profile.passportOrId,
      nationality: profile.nationality,
      emergencyContact: profile.emergencyContact,
      validDays: profile.validDays,
      routePreset: profile.routePreset,
      liveTrackingOptIn: false,
    });
    setSampleIndex((prev) => prev + 1);
    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const result = await govApi.checkin({
        name: form.name,
        passportOrId: form.passportOrId,
        nationality: form.nationality,
        emergencyContact: form.emergencyContact,
        validDays: Number(form.validDays),
        liveTrackingOptIn: Boolean(form.liveTrackingOptIn),
      });
      setReceipt({ ...result, routePreset: form.routePreset });
      localStorage.setItem("safestay_latest_credential_id", result.credentialId);
      localStorage.setItem("safestay_latest_route_preset", form.routePreset);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          "Check-in failed. Ensure Hardhat local node (8545) and MongoDB are running."
      );
    } finally {
      setLoading(false);
    }
  };

  const copyCredentialId = async () => {
    if (!receipt?.credentialId) return;
    await navigator.clipboard.writeText(receipt.credentialId);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const truncateHex = (val) =>
    val && val.length > 18 ? `${val.slice(0, 10)}...${val.slice(-8)}` : val;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            <Shield className="h-3.5 w-3.5" />
            <span>{user?.issuerLabel || user?.role}</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold text-white">{t("govTitle")}</h1>
          <p className="mt-1 text-sm text-slate-400">{t("govSubtitle")}</p>
        </div>

        {activeTab === "checkin" && (
          <button
            type="button"
            onClick={fillSample}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
          >
            <Sparkles className="h-4 w-4" />
            <span>{t("fillSampleBtn")}</span>
          </button>
        )}
      </div>

      {user?.role === "HOTEL_ISSUER" && (
        <div className="mb-6 flex gap-2 border-b border-slate-800 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab("checkin")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeTab === "checkin"
                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                : "border border-slate-800 bg-slate-900 text-slate-400 hover:text-white"
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>{t("tabHotelCheckin")}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("verify")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeTab === "verify"
                ? "bg-sky-500/20 text-sky-300 border border-sky-500/40"
                : "border border-slate-800 bg-slate-900 text-slate-400 hover:text-white"
            }`}
          >
            <QrCode className="h-3.5 w-3.5" />
            <span>{t("tabHotelVerify")}</span>
          </button>
        </div>
      )}

      {activeTab === "verify" && user?.role === "HOTEL_ISSUER" ? (
        <div className="mx-auto max-w-2xl space-y-4">
          <div className="rounded-xl border border-teal-500/30 bg-teal-500/10 p-3.5 text-xs text-teal-200">
            <strong>Role-Scoped Data Minimization:</strong> As a{" "}
            <code className="text-teal-300">HOTEL_ISSUER</code>, scanning a tourist QR
            returns <strong>Basic KYC Only</strong> (masked passport ID, no emergency
            contact) — unlike Police Officers who receive the full dossier.
          </div>
          <QrScannerPanel />
        </div>
      ) : (
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Onboarding Form */}
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-6 lg:col-span-7"
        >
          <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
            <UserPlus className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">
              Tourist KYC & Route Registration
            </h2>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Full Name (Encrypted Off-Chain)
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Elena Vance"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Passport / Govt ID Number
              </label>
              <input
                type="text"
                required
                value={form.passportOrId}
                onChange={(e) => setForm({ ...form, passportOrId: e.target.value })}
                placeholder="UK-9843210"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Nationality
              </label>
              <input
                type="text"
                required
                value={form.nationality}
                onChange={(e) => setForm({ ...form, nationality: e.target.value })}
                placeholder="United Kingdom"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Emergency Contact
              </label>
              <input
                type="text"
                required
                value={form.emergencyContact}
                onChange={(e) =>
                  setForm({ ...form, emergencyContact: e.target.value })
                }
                placeholder="+44-7700-900123"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Validity (Days)
              </label>
              <input
                type="number"
                min={1}
                max={365}
                required
                value={form.validDays}
                onChange={(e) => setForm({ ...form, validDays: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Planned Route Preset (North-East Grid)
              </label>
              <select
                value={form.routePreset}
                onChange={(e) => setForm({ ...form, routePreset: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              >
                {Object.values(ROUTE_PRESETS).map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={form.liveTrackingOptIn}
              onChange={(e) =>
                setForm({ ...form, liveTrackingOptIn: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-emerald-500 focus:ring-emerald-500"
            />
            <span>
              Tourist opted into continuous telemetry at check-in (DPDP consent; default OFF).
            </span>
          </label>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Link2 className="h-4 w-4" />
            <span>{loading ? t("anchoringBtn") : t("anchorBtn")}</span>
          </button>
        </form>

        {/* Anchoring Receipt Card */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h2 className="text-sm font-semibold text-white">{t("receiptTitle")}</h2>
            {receipt && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Anchored
              </span>
            )}
          </div>

          {!receipt ? (
            <div className="flex h-64 flex-col items-center justify-center text-center text-xs text-slate-500">
              <Shield className="mb-3 h-10 w-10 text-slate-700" />
              <p className="max-w-xs">
                Submit a tourist check-in to encrypt PII locally and anchor the
                canonical keccak256 hash onto <code className="text-slate-300">SafeStayRegistry.sol</code>.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-3 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
                <div>
                  <div className="text-[11px] text-emerald-300/80">Credential ID</div>
                  <div className="font-mono text-sm font-bold text-emerald-200">
                    {receipt.credentialId}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={copyCredentialId}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-slate-950 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 hover:bg-slate-900"
                >
                  {copiedId ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy ID</span>
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Issuer</span>
                  <span className="font-medium text-slate-100">
                    {receipt.issuerName}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Issuer Address</span>
                  <span className="font-mono text-slate-300">
                    {truncateHex(receipt.issuerAddress)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">keccak256 Hash</span>
                  <span
                    className="font-mono text-emerald-300"
                    title={receipt.credentialHash}
                  >
                    {truncateHex(receipt.credentialHash)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Sepolia TxHash</span>
                  <a href={`https://sepolia.etherscan.io/tx/${receipt.txHash}`} target="_blank" rel="noopener noreferrer" className="font-mono text-sky-300 underline hover:text-sky-200" title={receipt.txHash}>
                    {truncateHex(receipt.txHash)}
                   &#8599;</a>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Valid Until</span>
                  <span className="text-slate-200">
                    {new Date(receipt.validUntil * 1000).toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-[11px] text-slate-400">
                Saved <code className="text-emerald-300">{receipt.credentialId}</code>{" "}
                to browser storage — switch to the{" "}
                <strong className="text-slate-200">Demo Tourist</strong> login to
                auto-load this ID in <code className="text-slate-300">/tourist</code>.
              </div>
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
