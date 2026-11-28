import { useCallback, useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  QrCode,
  RefreshCw,
  Copy,
  Check,
  ShieldAlert,
  Navigation,
  MapPin,
  Clock,
  Footprints,
  AlertTriangle,
} from "lucide-react";
import { touristApi } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { ROUTE_PRESETS } from "../data/presets";
import SafetyScoreGauge from "../components/SafetyScoreGauge";
import TouristMap from "../components/TouristMap";
import HoldSosButton from "../components/HoldSosButton";

export default function TouristPage() {
  const { user } = useAuth();
  const { t } = useLanguage();

  const [credentialId, setCredentialId] = useState(
    () => localStorage.getItem("safestay_latest_credential_id") || ""
  );
  const [inputCredId, setInputCredId] = useState(
    () => localStorage.getItem("safestay_latest_credential_id") || ""
  );

  // Rotating QR state
  const [qrBundle, setQrBundle] = useState(null);
  const [qrError, setQrError] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [copiedMode, setCopiedMode] = useState("");

  // Map, AI Score & Zones state
  const [zones, setZones] = useState([]);
  const [routeKey, setRouteKey] = useState(
    () => localStorage.getItem("safestay_latest_route_preset") || "shillong"
  );
  const [position, setPosition] = useState({ lat: 25.5752, lng: 91.8964 });
  const [liveTrackingOptIn, setLiveTrackingOptIn] = useState(false);
  const [riskState, setRiskState] = useState({
    safetyScore: 95,
    factors: [],
    recommendedAction: "NONE",
    engineUsed: "standby",
    mlAnomalyScore: null,
    inRiskZone: null,
  });

  const [riskZoneTarget, setRiskZoneTarget] = useState("kaziranga");
  const [toast, setToast] = useState(null);
  const [simLoading, setSimLoading] = useState(false);

  const activeRoute = ROUTE_PRESETS[routeKey] || ROUTE_PRESETS.shillong;

  // Load GeoJSON RiskZones once
  useEffect(() => {
    touristApi
      .getZones()
      .then((res) => setZones(res.zones || []))
      .catch(() => {});
  }, []);

  const loadQr = useCallback(async (credId, tampered = false) => {
    if (!credId) return;
    setQrError("");
    try {
      const data = await touristApi.getQr(credId, tampered);
      setQrBundle(data);
      setSecondsLeft(30);
      return data;
    } catch (err) {
      setQrError(
        err?.response?.data?.message ||
          "Could not fetch QR payload. Check Credential ID."
      );
      return null;
    }
  }, []);

  // Auto-load & 30s auto-rotate QR
  useEffect(() => {
    if (!credentialId) return;
    loadQr(credentialId, false);

    const countdownTimer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          loadQr(credentialId, false);
          return 30;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(countdownTimer);
  }, [credentialId, loadQr]);

  // Browser GPS watcher when DPDP Consent Toggle is ON
  useEffect(() => {
    if (!liveTrackingOptIn || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setPosition(coords);
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [liveTrackingOptIn]);

  const handleApplyCredId = (e) => {
    e.preventDefault();
    const cleaned = inputCredId.trim();
    if (!cleaned) return;
    localStorage.setItem("safestay_latest_credential_id", cleaned);
    setCredentialId(cleaned);
  };

  const copyLiveQrJson = async () => {
    const fresh = await loadQr(credentialId, false);
    if (!fresh) return;
    const payload = JSON.stringify({ data: fresh.data, signature: fresh.signature }, null, 2);
    await navigator.clipboard.writeText(payload);
    setCopiedMode("live");
    setTimeout(() => setCopiedMode(""), 2000);
  };

  const generateTamperedQrJson = async () => {
    const tampered = await loadQr(credentialId, true);
    if (!tampered) return;
    const payload = JSON.stringify(
      { data: tampered.data, signature: tampered.signature },
      null,
      2
    );
    await navigator.clipboard.writeText(payload);
    setCopiedMode("tampered");
    setTimeout(() => setCopiedMode(""), 3000);
  };

  const runSimulation = async (mode) => {
    setSimLoading(true);
    setToast(null);
    const now = new Date();
    let pingBody = {
      touristId: user?.id || "demo-tourist",
      credentialId: credentialId || undefined,
      plannedRoute: ROUTE_PRESETS.shillong.plannedRoute,
      localHour: 14,
    };

    if (mode === "normal") {
      setRouteKey("shillong");
      pingBody = {
        ...pingBody,
        ...ROUTE_PRESETS.shillong.normalPoint,
        recentPings: [
          {
            lat: 25.5762,
            lng: 91.8955,
            timestamp: new Date(now.getTime() - 3 * 60000).toISOString(),
          },
          {
            lat: 25.5775,
            lng: 91.8944,
            timestamp: new Date(now.getTime() - 6 * 60000).toISOString(),
          },
        ],
      };
    } else if (mode === "deviate") {
      setRouteKey("shillong");
      pingBody = {
        ...pingBody,
        ...ROUTE_PRESETS.shillong.deviatePoint,
        recentPings: [
          {
            lat: 25.5750,
            lng: 91.9010,
            timestamp: new Date(now.getTime() - 4 * 60000).toISOString(),
          },
        ],
      };
    } else if (mode === "night") {
      setRouteKey("shillong");
      const base = ROUTE_PRESETS.shillong.nightInactivityPoint;
      pingBody = {
        ...pingBody,
        lat: base.lat,
        lng: base.lng,
        speed: 0,
        localHour: 23,
        recentPings: [
          {
            lat: base.lat + 0.00002,
            lng: base.lng + 0.00002,
            timestamp: new Date(now.getTime() - 8 * 60000).toISOString(),
          },
          {
            lat: base.lat + 0.00001,
            lng: base.lng + 0.00001,
            timestamp: new Date(now.getTime() - 17 * 60000).toISOString(),
          },
          {
            lat: base.lat + 0.00003,
            lng: base.lng - 0.00001,
            timestamp: new Date(now.getTime() - 25 * 60000).toISOString(),
          },
        ],
      };
    } else if (mode === "riskzone") {
      const targetPreset =
        riskZoneTarget === "cherrapunji"
          ? ROUTE_PRESETS.cherrapunji
          : ROUTE_PRESETS.kaziranga;
      setRouteKey(targetPreset.id);
      pingBody = {
        ...pingBody,
        lat: targetPreset.riskZonePoint.lat,
        lng: targetPreset.riskZonePoint.lng,
        speed: targetPreset.riskZonePoint.speed,
        plannedRoute: targetPreset.plannedRoute,
        localHour: 22,
        recentPings: [
          {
            lat: targetPreset.plannedRoute[0].lat,
            lng: targetPreset.plannedRoute[0].lng,
            timestamp: new Date(now.getTime() - 5 * 60000).toISOString(),
          },
        ],
      };
    }

    try {
      const res = await touristApi.sendPing(pingBody);
      setPosition({ lat: pingBody.lat, lng: pingBody.lng });
      setRiskState({
        safetyScore: res.safetyScore,
        factors: res.factors || [],
        recommendedAction: res.recommendedAction || "NONE",
        engineUsed: res.engineUsed || "ai-engine",
        mlAnomalyScore: res.mlAnomalyScore ?? null,
        inRiskZone: res.inRiskZone || null,
      });

      if (res.inRiskZone) {
        setToast({
          level: "danger",
          title: `Geofence Alert: ${res.inRiskZone.name} (${res.inRiskZone.riskLevel})`,
          detail: res.inRiskZone.safeExitCoords
            ? `Safe Exit: ${res.inRiskZone.safeExitCoords.label} (${res.inRiskZone.safeExitCoords.lat}, ${res.inRiskZone.safeExitCoords.lng})`
            : "Exit immediately toward verified highway.",
        });
      } else if (res.recommendedAction === "ESCALATE_POLICE") {
        setToast({
          level: "danger",
          title: "AI Escalation Sent to Police Command",
          detail: `Safety score dropped to ${res.safetyScore}/100 (${(res.riskFlags || []).join(", ")}).`,
        });
      } else if (res.recommendedAction === "SOFT_CHECKIN") {
        setToast({
          level: "warn",
          title: "Route Anomaly Flagged — Soft Check-In Active",
          detail: `Safety score: ${res.safetyScore}/100.`,
        });
      } else {
        setToast({
          level: "safe",
          title: "Safe Corridor Confirmed",
          detail: `AI Safety Score: ${res.safetyScore}/100 (${res.engineUsed}).`,
        });
      }
    } catch (err) {
      setToast({
        level: "danger",
        title: "Ping Failed",
        detail: err?.response?.data?.message || "Ensure backend server is running.",
      });
    } finally {
      setSimLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white sm:text-2xl">
            {t("touristTitle")}
          </h1>
          <p className="mt-0.5 text-xs text-slate-400 sm:text-sm">
            {t("touristSubtitle")}
          </p>
        </div>

        {/* DPDP Opt-In Consent Pill */}
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/90 px-3.5 py-2">
          <div>
            <div className="text-xs font-semibold text-slate-100">
              {t("dpdpConsentTitle")}
            </div>
            <div className="text-[10px] text-slate-400">
              {t("dpdpConsentDesc")}
            </div>
          </div>
          <input
            type="checkbox"
            checked={liveTrackingOptIn}
            onChange={(e) => setLiveTrackingOptIn(e.target.checked)}
            className="h-4 w-4 rounded border-slate-600 bg-slate-950 text-emerald-500 focus:ring-emerald-500"
          />
        </label>
      </div>

      {/* Live Alert Toast */}
      {toast && (
        <div
          className={`mb-5 flex items-start gap-3 rounded-2xl border p-3.5 text-xs ${
            toast.level === "danger"
              ? "border-rose-500/50 bg-rose-500/15 text-rose-100"
              : toast.level === "warn"
                ? "border-amber-500/50 bg-amber-500/15 text-amber-100"
                : "border-emerald-500/40 bg-emerald-500/10 text-emerald-100"
          }`}
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="font-bold">{toast.title}</div>
            <div className="mt-0.5 opacity-90">{toast.detail}</div>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Digital ID + 30s Rotating QR + SOS */}
        <div className="space-y-6 lg:col-span-5">
          {/* QR Card */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/85 p-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <QrCode className="h-4 w-4 text-emerald-400" />
                <h2 className="text-sm font-semibold text-white">
                  {t("qrCardTitle")}
                </h2>
              </div>
              {credentialId && (
                <button
                  type="button"
                  onClick={() => loadQr(credentialId, false)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400 hover:text-emerald-300"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Rotate</span>
                </button>
              )}
            </div>

            <form onSubmit={handleApplyCredId} className="mt-3 flex gap-2">
              <input
                type="text"
                value={inputCredId}
                onChange={(e) => setInputCredId(e.target.value)}
                placeholder="CRED-XXXXXXXXXXXX"
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                Load
              </button>
            </form>

            {qrError && (
              <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-200">
                {qrError}
              </div>
            )}

            {!qrBundle ? (
              <div className="mt-4 flex h-56 flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-950/60 p-4 text-center text-xs text-slate-500">
                <QrCode className="mb-2 h-9 w-9 text-slate-700" />
                <p>
                  Enter a checked-in <code className="text-slate-300">credentialId</code>{" "}
                  from <code className="text-emerald-400">/gov</code> to display your
                  30s rotating signed QR pass.
                </p>
              </div>
            ) : (
              <div className="mt-4">
                {qrBundle.tampered && (
                  <div className="mb-3 rounded-lg border border-rose-500/60 bg-rose-500/20 px-3 py-1.5 text-center text-[11px] font-bold text-rose-200">
                    TAMPERED DEMO PAYLOAD ACTIVE — Signature Verification Will Reject!
                  </div>
                )}

                <div className="flex flex-col items-center rounded-xl bg-white p-4">
                  <QRCodeSVG
                    value={JSON.stringify({
                      data: qrBundle.data,
                      signature: qrBundle.signature,
                    })}
                    size={190}
                    level="M"
                  />
                </div>

                {/* 30s Countdown Bar */}
                <div className="mt-3">
                  <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
                    <span>{t("qrRefreshIn")}</span>
                    <span className="font-mono font-bold text-emerald-300">
                      {secondsLeft}s
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-1000"
                      style={{ width: `${(secondsLeft / 30) * 100}%` }}
                    />
                  </div>
                </div>

                {/* Viva Demo Helpers */}
                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={copyLiveQrJson}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
                  >
                    {copiedMode === "live" ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {copiedMode === "live" ? "Copied Live JSON" : t("copyQrBtn")}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={generateTamperedQrJson}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    <span>
                      {copiedMode === "tampered"
                        ? "Copied Tampered JSON"
                        : t("tamperedQrBtn")}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 3-Second Hold SOS Button */}
          <HoldSosButton
            credentialId={credentialId}
            position={position}
            onSosTriggered={(inc) =>
              setToast({
                level: "danger",
                title: `SOS Dispatched (${inc.incidentId})`,
                detail: "Police Command notified via Socket.IO.",
              })
            }
            onSosCancelled={() =>
              setToast({
                level: "safe",
                title: "SOS Cancelled After CAPTCHA Verification",
                detail: "Police Command updated with cancellation.",
              })
            }
          />
        </div>

        {/* Right Column: AI Safety Gauge + Live OSM Map + Classroom GPS Simulator */}
        <div className="space-y-6 lg:col-span-7">
          <SafetyScoreGauge
            score={riskState.safetyScore}
            factors={riskState.factors}
            recommendedAction={riskState.recommendedAction}
            engineUsed={riskState.engineUsed}
            mlAnomalyScore={riskState.mlAnomalyScore}
            onSoftCheckinSafe={() => {
              setRiskState((prev) => ({ ...prev, recommendedAction: "NONE" }));
              setToast({
                level: "safe",
                title: "Safety Confirmed",
                detail: "Thank you for checking in. Stay on verified corridors.",
              });
            }}
            onSoftCheckinHelp={() =>
              setToast({
                level: "danger",
                title: "Need Assistance?",
                detail: "Press and hold the red SOS button for 3 seconds to dispatch Police.",
              })
            }
          />

          {/* Live Leaflet OSM Map */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/85 p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-white">
                  Live Corridor & GeoJSON Risk Zones (OpenStreetMap)
                </h3>
              </div>
              <span className="font-mono text-[11px] text-slate-400">
                {position.lat.toFixed(4)}, {position.lng.toFixed(4)}
              </span>
            </div>

            <TouristMap
              position={position}
              plannedRoute={activeRoute.plannedRoute}
              zones={zones}
              safetyScore={riskState.safetyScore}
            />

            <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> Planned Route
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-500/70" /> HIGH Risk Zone
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-rose-500/80" /> RESTRICTED Zone
              </span>
            </div>
          </div>

          {/* Classroom GPS Simulator */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/85 p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Navigation className="h-4 w-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-white">
                  {t("simulatorTitle")}
                </h3>
              </div>

              <select
                value={riskZoneTarget}
                onChange={(e) => setRiskZoneTarget(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] text-slate-200 focus:border-emerald-500 focus:outline-none"
              >
                <option value="kaziranga">Zone: Kaziranga (RESTRICTED)</option>
                <option value="cherrapunji">Zone: Cherrapunji (HIGH)</option>
              </select>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                disabled={simLoading}
                onClick={() => runSimulation("normal")}
                className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-left text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/20 disabled:opacity-50"
              >
                <Footprints className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>{t("simNormal")}</span>
              </button>

              <button
                type="button"
                disabled={simLoading}
                onClick={() => runSimulation("deviate")}
                className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-left text-xs font-semibold text-amber-200 transition hover:bg-amber-500/20 disabled:opacity-50"
              >
                <Navigation className="h-4 w-4 shrink-0 text-amber-400" />
                <span>{t("simDeviate")}</span>
              </button>

              <button
                type="button"
                disabled={simLoading}
                onClick={() => runSimulation("night")}
                className="flex items-center gap-2 rounded-xl border border-orange-500/30 bg-orange-500/10 px-3.5 py-2.5 text-left text-xs font-semibold text-orange-200 transition hover:bg-orange-500/20 disabled:opacity-50"
              >
                <Clock className="h-4 w-4 shrink-0 text-orange-400" />
                <span>{t("simNight")}</span>
              </button>

              <button
                type="button"
                disabled={simLoading}
                onClick={() => runSimulation("riskzone")}
                className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-left text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-50"
              >
                <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{t("simRiskZone")}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
