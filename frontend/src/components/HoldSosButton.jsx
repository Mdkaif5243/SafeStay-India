import { useEffect, useRef, useState } from "react";
import { AlertOctagon, ShieldOff, X, Loader2 } from "lucide-react";
import { touristApi } from "../services/api";
import { useLanguage } from "../context/LanguageContext";

const HOLD_DURATION_MS = 3000;

export default function HoldSosButton({
  credentialId,
  position,
  onSosTriggered,
  onSosCancelled,
}) {
  const { t } = useLanguage();
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [activeIncident, setActiveIncident] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // CAPTCHA modal state
  const [captchaModal, setCaptchaModal] = useState(null);
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [captchaError, setCaptchaError] = useState("");

  const rafRef = useRef(null);
  const startTimeRef = useRef(0);
  const triggeredRef = useRef(false);

  const stopHold = () => {
    setHolding(false);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (!triggeredRef.current) {
      setProgress(0);
    }
  };

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const triggerSosNow = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await touristApi.triggerSos({
        credentialId: credentialId || undefined,
        lat: position.lat,
        lng: position.lng,
        notes: "Tourist triggered 3-second Press-and-Hold SOS",
      });
      setActiveIncident(res.incident);
      onSosTriggered?.(res.incident);
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to send SOS alert");
    } finally {
      setBusy(false);
      setProgress(0);
    }
  };

  const startHold = () => {
    if (busy || activeIncident) return;
    triggeredRef.current = false;
    setHolding(true);
    startTimeRef.current = performance.now();

    const tick = (now) => {
      const elapsed = now - startTimeRef.current;
      const pct = Math.min(100, (elapsed / HOLD_DURATION_MS) * 100);
      setProgress(pct);

      if (elapsed >= HOLD_DURATION_MS) {
        triggeredRef.current = true;
        setHolding(false);
        triggerSosNow();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  const openCancelCaptcha = async () => {
    setCaptchaError("");
    setCaptchaAnswer("");
    try {
      const data = await touristApi.getSosCaptcha();
      setCaptchaModal(data);
    } catch (err) {
      setError(err?.response?.data?.message || "Could not load CAPTCHA");
    }
  };

  const submitCancel = async (e) => {
    e.preventDefault();
    if (!activeIncident || !captchaModal) return;
    setCaptchaError("");
    setBusy(true);
    try {
      const res = await touristApi.cancelSos(activeIncident.incidentId, {
        captchaToken: captchaModal.captchaToken,
        captchaAnswer,
      });
      setActiveIncident(null);
      setCaptchaModal(null);
      onSosCancelled?.(res.incident);
    } catch (err) {
      setCaptchaError(
        err?.response?.data?.message || "Incorrect CAPTCHA answer. Try again."
      );
    } finally {
      setBusy(false);
    }
  };

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (progress / 100) * circumference;

  return (
    <div className="rounded-2xl border border-rose-500/30 bg-gradient-to-br from-slate-900 to-rose-950/20 p-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-white">{t("sosHoldTitle")}</h3>
        <span className="rounded bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-300">
          3s Hold Guard
        </span>
      </div>

      {error && (
        <div className="mt-3 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2 text-xs text-rose-200">
          {error}
        </div>
      )}

      {!activeIncident ? (
        <div className="mt-5 flex flex-col items-center text-center">
          <div className="relative flex h-36 w-36 items-center justify-center">
            <svg className="pointer-events-none absolute h-36 w-36 -rotate-90" viewBox="0 0 130 130">
              <circle
                cx="65"
                cy="65"
                r={radius}
                strokeWidth="7"
                className="fill-none stroke-slate-800"
              />
              <circle
                cx="65"
                cy="65"
                r={radius}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="fill-none stroke-rose-500 transition-none"
              />
            </svg>

            <button
              type="button"
              onPointerDown={startHold}
              onPointerUp={stopHold}
              onPointerLeave={stopHold}
              onPointerCancel={stopHold}
              disabled={busy}
              className={`flex h-28 w-28 touch-none select-none flex-col items-center justify-center rounded-full border-2 font-bold text-white shadow-xl transition ${
                holding
                  ? "scale-95 border-rose-300 bg-rose-600 shadow-rose-500/40"
                  : "border-rose-400/60 bg-rose-600/90 hover:bg-rose-500 shadow-rose-900/50"
              }`}
            >
              {busy ? (
                <Loader2 className="h-7 w-7 animate-spin" />
              ) : (
                <>
                  <AlertOctagon className="mb-1 h-7 w-7" />
                  <span className="text-[11px] leading-tight px-2">
                    {holding
                      ? `${Math.ceil(((100 - progress) / 100) * 3)}s...`
                      : t("sosHoldLabel")}
                  </span>
                </>
              )}
            </button>
          </div>
          <p className="mt-3 text-xs text-slate-400">{t("sosHoldHint")}</p>
        </div>
      ) : (
        <div className="mt-4 space-y-3 rounded-xl border border-rose-500/60 bg-rose-500/15 p-4 text-xs">
          <div className="flex items-center gap-2 font-bold text-rose-200">
            <AlertOctagon className="h-5 w-5 animate-pulse text-rose-400" />
            <span>{t("sosActiveBanner")}</span>
          </div>
          <div className="space-y-1 font-mono text-[11px] text-rose-100/90">
            <div>Incident ID: {activeIncident.incidentId}</div>
            <div>
              Coords: {activeIncident.coordinates?.lat?.toFixed(4)},{" "}
              {activeIncident.coordinates?.lng?.toFixed(4)}
            </div>
          </div>
          <button
            type="button"
            onClick={openCancelCaptcha}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-600 bg-slate-950 px-3 py-2 font-semibold text-slate-200 hover:bg-slate-900"
          >
            <ShieldOff className="h-4 w-4 text-amber-400" />
            <span>{t("cancelSosBtn")}</span>
          </button>
        </div>
      )}

      {/* Server-Signed CAPTCHA Cancel Modal */}
      {captchaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h4 className="text-sm font-bold text-white">
                {t("captchaModalTitle")}
              </h4>
              <button
                type="button"
                onClick={() => setCaptchaModal(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={submitCancel} className="mt-4 space-y-3">
              <p className="text-xs text-slate-300">
                Solve the server-signed challenge to prevent accidental SOS cancellation:
              </p>
              <div className="rounded-xl border border-emerald-500/30 bg-slate-950 p-3 text-center font-mono text-base font-bold text-emerald-300">
                {captchaModal.question}
              </div>

              {captchaError && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2 text-xs text-rose-200">
                  {captchaError}
                </div>
              )}

              <input
                type="text"
                required
                autoFocus
                value={captchaAnswer}
                onChange={(e) => setCaptchaAnswer(e.target.value)}
                placeholder="Enter numeric answer"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                {busy ? "Verifying..." : t("captchaSubmitBtn")}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
