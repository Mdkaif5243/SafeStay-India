import { Radio, QrCode, FileText, Map } from "lucide-react";
import { useLanguage } from "../context/LanguageContext";

export default function PolicePlaceholderPage() {
  const { t } = useLanguage();

  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-8 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-sky-500/40 bg-sky-500/15 text-sky-400">
          <Radio className="h-7 w-7" />
        </div>
        <h1 className="mt-4 text-2xl font-bold text-white">
          {t("policePlaceholderTitle")}
        </h1>
        <p className="mx-auto mt-2 max-w-lg text-sm text-slate-400">
          Reserved for Phase 4B: real-time Socket.IO command map with Leaflet.heat
          density overlays, 6-step QR fraud scanner, and one-click E-FIR PDF dispatch.
        </p>

        <div className="mt-8 grid gap-4 text-left sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
            <Map className="mb-2 h-5 w-5 text-emerald-400" />
            <div className="text-xs font-semibold text-white">
              Live Socket.IO + Heatmaps
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Real-time tourist markers, RiskZones, and leaflet.heat clusters.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
            <QrCode className="mb-2 h-5 w-5 text-sky-400" />
            <div className="text-xs font-semibold text-white">
              6-Step QR Fraud Scanner
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Camera & JSON verification via html5-qrcode + EVM anchor checks.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
            <FileText className="mb-2 h-5 w-5 text-amber-400" />
            <div className="text-xs font-semibold text-white">
              Pre-Filled E-FIR PDF
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              One-click official PDF download with blockchain txHash proof.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
