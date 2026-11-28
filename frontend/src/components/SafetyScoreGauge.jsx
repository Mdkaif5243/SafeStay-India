import { useState } from "react";
import { HelpCircle, ShieldAlert, CheckCircle, X } from "lucide-react";
import { useLanguage } from "../context/LanguageContext";

export default function SafetyScoreGauge({
  score = 95,
  factors = [],
  recommendedAction = "NONE",
  engineUsed = "ready",
  mlAnomalyScore = null,
  onSoftCheckinSafe,
  onSoftCheckinHelp,
}) {
  const { t } = useLanguage();
  const [showWhy, setShowWhy] = useState(false);

  const clamped = Math.max(0, Math.min(100, Number(score)));
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  const colorTier =
    clamped >= 80
      ? {
          ring: "stroke-emerald-400",
          text: "text-emerald-400",
          badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
          label: "SAFE",
        }
      : clamped >= 50
        ? {
            ring: "stroke-amber-400",
            text: "text-amber-400",
            badge: "bg-amber-500/15 text-amber-300 border-amber-500/40",
            label: "CAUTION",
          }
        : {
            ring: "stroke-rose-500",
            text: "text-rose-400",
            badge: "bg-rose-500/15 text-rose-300 border-rose-500/40",
            label: "CRITICAL",
          };

  return (
    <div className="relative rounded-2xl border border-slate-800 bg-slate-900/85 p-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">
            {t("safetyScoreTitle")}
          </h3>
          <p className="text-[11px] text-slate-400">
            Engine: <span className="font-mono text-slate-300">{engineUsed}</span>
            {mlAnomalyScore !== null && (
              <>
                {" "}
                • ML Outlier:{" "}
                <span className="font-mono text-slate-300">
                  {Number(mlAnomalyScore).toFixed(2)}
                </span>
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowWhy((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
        >
          <HelpCircle className="h-3.5 w-3.5 text-emerald-400" />
          <span>{t("whyScoreBtn")}</span>
        </button>
      </div>

      <div className="mt-4 flex items-center gap-5">
        <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
          <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100">
            <circle
              cx="50"
              cy="50"
              r={radius}
              strokeWidth="8"
              className="fill-none stroke-slate-800"
            />
            <circle
              cx="50"
              cy="50"
              r={radius}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className={`fill-none transition-all duration-500 ${colorTier.ring}`}
            />
          </svg>
          <div className="absolute text-center">
            <div className={`text-2xl font-extrabold ${colorTier.text}`}>
              {clamped}
            </div>
            <div className="text-[10px] font-semibold text-slate-400">/ 100</div>
          </div>
        </div>

        <div className="flex-1 space-y-2">
          <div className="flex items-center gap-2">
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-wider ${colorTier.badge}`}
            >
              {colorTier.label}
            </span>
            <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
              Action: {recommendedAction}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-slate-300">
            {factors.length > 0
              ? factors[0].reason
              : "Move or run a classroom simulation ping to evaluate live IsolationForest risk."}
          </p>
        </div>
      </div>

      {/* Why this score popover */}
      {showWhy && (
        <div className="mt-4 rounded-xl border border-slate-700 bg-slate-950/95 p-3.5 text-xs shadow-xl">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-semibold text-emerald-300">
              Score Breakdown (Explainable AI)
            </span>
            <button
              type="button"
              onClick={() => setShowWhy(false)}
              className="text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {factors.length === 0 ? (
            <p className="text-slate-400">
              Baseline score 95–100 with no anomaly deductions recorded yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {factors.map((f, idx) => (
                <li
                  key={`${f.label}-${idx}`}
                  className="flex items-start justify-between gap-3 rounded-lg border border-slate-800/80 bg-slate-900/70 p-2"
                >
                  <div>
                    <div className="font-semibold text-slate-100">{f.label}</div>
                    <div className="text-[11px] text-slate-400">{f.reason}</div>
                  </div>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[11px] font-bold ${
                      f.impact < 0
                        ? "bg-rose-500/15 text-rose-300"
                        : "bg-emerald-500/15 text-emerald-300"
                    }`}
                  >
                    {f.impact > 0 ? `+${f.impact}` : f.impact}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Soft Check-in Banner */}
      {recommendedAction === "SOFT_CHECKIN" && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
          <div className="flex items-center gap-2 text-amber-200">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
            <span>{t("softCheckinBanner")}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSoftCheckinSafe}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <CheckCircle className="h-3.5 w-3.5" />
              <span>{t("imSafeBtn")}</span>
            </button>
            <button
              type="button"
              onClick={onSoftCheckinHelp}
              className="rounded-lg border border-rose-500/50 bg-rose-500/20 px-2.5 py-1 font-semibold text-rose-200 hover:bg-rose-500/30"
            >
              {t("needHelpBtn")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
