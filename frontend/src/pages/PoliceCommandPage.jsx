import { useCallback, useEffect, useState } from "react";
import { io } from "socket.io-client";
import {
  Radio,
  Volume2,
  VolumeX,
  Flame,
  MapPin,
  FileDown,
  CheckCircle2,
  RefreshCw,
  AlertTriangle,
  History,
} from "lucide-react";
import { SOCKET_URL, policeApi, touristApi, verifyApi } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import PoliceMap from "../components/PoliceMap";
import QrScannerPanel from "../components/QrScannerPanel";

function playSosBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(660, ctx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // Browser autoplay policy may block audio before user gesture
  }
}

const STATUS_BADGE = {
  ACTIVE: "border-rose-500/50 bg-rose-500/20 text-rose-200",
  RESOLVED: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  CANCELLED: "border-slate-600 bg-slate-800 text-slate-300",
};

export default function PoliceCommandPage() {
  const { token } = useAuth();
  const { t } = useLanguage();

  const [socketConnected, setSocketConnected] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [showHeatmap, setShowHeatmap] = useState(true);

  const [zones, setZones] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [liveTourists, setLiveTourists] = useState({});
  const [audits, setAudits] = useState([]);
  const [focusCoords, setFocusCoords] = useState(null);
  const [busyId, setBusyId] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const loadInitialData = useCallback(async () => {
    try {
      const [zonesRes, incRes, auditRes] = await Promise.all([
        touristApi.getZones(),
        policeApi.getIncidents(),
        verifyApi.getAudits(25),
      ]);
      setZones(zonesRes.zones || []);
      setIncidents(incRes.incidents || []);
      setAudits(auditRes.audits || []);
    } catch (err) {
      setErrorMsg(
        err?.response?.data?.message || "Failed to load command center feeds."
      );
    }
  }, []);

  const refreshAudits = useCallback(async () => {
    try {
      const res = await verifyApi.getAudits(25);
      setAudits(res.audits || []);
    } catch {
      // Ignore refresh failure
    }
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  // Real-time Socket.IO connection
  useEffect(() => {
    if (!token) return;
    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
    });

    socket.on("connect", () => {
      setSocketConnected(true);
      socket.emit("join:police");
    });

    socket.on("disconnect", () => {
      setSocketConnected(false);
    });

    socket.on("location:update", (payload) => {
      if (!payload?.touristId) return;
      setLiveTourists((prev) => ({
        ...prev,
        [payload.touristId]: payload,
      }));
    });

    socket.on("alert:new", (incident) => {
      if (!incident) return;
      setIncidents((prev) => {
        const filtered = prev.filter((i) => i.incidentId !== incident.incidentId);
        return [incident, ...filtered];
      });
      if (audioEnabled) {
        playSosBeep();
      }
    });

    socket.on("alert:updated", (updated) => {
      if (!updated) return;
      setIncidents((prev) =>
        prev.map((inc) =>
          inc.incidentId === updated.incidentId ? updated : inc
        )
      );
    });

    return () => {
      socket.disconnect();
    };
  }, [token, audioEnabled]);

  const handleDownloadEfir = async (incidentId) => {
    setBusyId(`efir-${incidentId}`);
    try {
      const blob = await policeApi.downloadEfirBlob(incidentId);
      const url = window.URL.createObjectURL(
        new Blob([blob], { type: "application/pdf" })
      );
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `EFIR-${incidentId}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.open(url, "_blank", "noopener");
      setTimeout(() => window.URL.revokeObjectURL(url), 10000);
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || "Failed to generate E-FIR PDF.");
    } finally {
      setBusyId("");
    }
  };

  const handleResolve = async (incidentId) => {
    setBusyId(`res-${incidentId}`);
    try {
      const res = await policeApi.resolveIncident(
        incidentId,
        "Verified & resolved by Tourist Police Command"
      );
      setIncidents((prev) =>
        prev.map((inc) =>
          inc.incidentId === res.incident.incidentId ? res.incident : inc
        )
      );
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || "Could not resolve incident.");
    } finally {
      setBusyId("");
    }
  };

  const activeCount = incidents.filter((i) => i.status === "ACTIVE").length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      {/* Header & Live Telemetry Controls */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                socketConnected
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : "border-amber-500/40 bg-amber-500/15 text-amber-300"
              }`}
            >
              <Radio className={`h-3.5 w-3.5 ${socketConnected ? "animate-pulse" : ""}`} />
              <span>{socketConnected ? "SOCKET LIVE" : "CONNECTING..."}</span>
            </span>

            <span className="rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-300">
              {activeCount} {t("activeAlertsBadge")}
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-bold text-white">
            {t("policeTitle")}
          </h1>
          <p className="mt-0.5 text-xs text-slate-400 sm:text-sm">
            {t("policeSubtitle")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHeatmap((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              showHeatmap
                ? "border-amber-500/50 bg-amber-500/15 text-amber-200"
                : "border-slate-700 bg-slate-900 text-slate-300"
            }`}
          >
            <Flame className="h-4 w-4" />
            <span>{t("toggleHeatmap")}</span>
          </button>

          <button
            type="button"
            onClick={() => setAudioEnabled((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              audioEnabled
                ? "border-sky-500/50 bg-sky-500/15 text-sky-200"
                : "border-slate-700 bg-slate-900 text-slate-400"
            }`}
          >
            {audioEnabled ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
            <span>{audioEnabled ? "SOS Audio ON" : "SOS Audio Muted"}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Tactical Map + Incident Queue */}
        <div className="space-y-6 lg:col-span-7">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/85 p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">
                {t("tacticalMapTitle")}
              </h2>
              <span className="font-mono text-[11px] text-slate-400">
                Tracked Live: {Object.keys(liveTourists).length} • Zones: {zones.length}
              </span>
            </div>

            <PoliceMap
              zones={zones}
              liveTourists={liveTourists}
              incidents={incidents}
              showHeatmap={showHeatmap}
              focusCoords={focusCoords}
            />
          </div>

          {/* Live Incident & SOS Response Queue */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/85 p-5">
            <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-sm font-semibold text-white">
                {t("incidentQueueTitle")}
              </h2>
              <button
                type="button"
                onClick={loadInitialData}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-400 hover:text-sky-300"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Refresh</span>
              </button>
            </div>

            {incidents.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No SOS, geofence, or anomaly incidents recorded yet.
              </div>
            ) : (
              <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
                {incidents.map((inc) => (
                  <div
                    key={inc.incidentId}
                    className={`rounded-xl border p-4 text-xs ${
                      inc.status === "ACTIVE"
                        ? "border-rose-500/40 bg-rose-950/15"
                        : "border-slate-800 bg-slate-950/60"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                          {inc.type}
                        </span>
                        <span className="font-mono font-bold text-sky-300">
                          {inc.incidentId}
                        </span>
                      </div>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                          STATUS_BADGE[inc.status] || STATUS_BADGE.CANCELLED
                        }`}
                      >
                        {inc.status}
                      </span>
                    </div>

                    <div className="mt-2 grid gap-1 text-[11px] text-slate-300 sm:grid-cols-2">
                      <div>
                        Tourist:{" "}
                        <strong className="text-white">
                          {inc.touristDetails?.name || "Verified Visitor"}
                        </strong>
                      </div>
                      <div>
                        Credential:{" "}
                        <span className="font-mono text-emerald-300">
                          {inc.touristDetails?.credentialId || "N/A"}
                        </span>
                      </div>
                      <div>
                        Coords:{" "}
                        <span className="font-mono">
                          {inc.coordinates?.lat?.toFixed(4)},{" "}
                          {inc.coordinates?.lng?.toFixed(4)}
                        </span>
                      </div>
                      <div>
                        Time:{" "}
                        <span>{new Date(inc.createdAt).toLocaleString()}</span>
                      </div>
                    </div>

                    {inc.notes && (
                      <p className="mt-2 text-[11px] text-slate-400">{inc.notes}</p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setFocusCoords({
                            lat: inc.coordinates?.lat,
                            lng: inc.coordinates?.lng,
                            ts: Date.now(),
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-sky-500/50 hover:text-sky-300"
                      >
                        <MapPin className="h-3.5 w-3.5 text-sky-400" />
                        <span>{t("locateOnMapBtn")}</span>
                      </button>

                      <button
                        type="button"
                        disabled={busyId === `efir-${inc.incidentId}`}
                        onClick={() => handleDownloadEfir(inc.incidentId)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/20 disabled:opacity-50"
                      >
                        <FileDown className="h-3.5 w-3.5" />
                        <span>
                          {busyId === `efir-${inc.incidentId}`
                            ? "Generating PDF..."
                            : t("downloadEfirBtn")}
                        </span>
                      </button>

                      {inc.status === "ACTIVE" && (
                        <button
                          type="button"
                          disabled={busyId === `res-${inc.incidentId}`}
                          onClick={() => handleResolve(inc.incidentId)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{t("markResolvedBtn")}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: 6-Step QR Scanner + Scan Audit Log */}
        <div className="space-y-6 lg:col-span-5">
          <QrScannerPanel onScanComplete={refreshAudits} />

          {/* Scan Audit Log Panel */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/85 p-5">
            <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-white">
                  {t("auditLogTitle")}
                </h3>
              </div>
              <button
                type="button"
                onClick={refreshAudits}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400 hover:text-emerald-300"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Refresh</span>
              </button>
            </div>

            {audits.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                No QR verification audits logged yet.
              </div>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1 text-[11px]">
                {audits.map((a) => {
                  const isOk = a.result === "VALID";
                  return (
                    <div
                      key={a._id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-mono font-semibold text-slate-200">
                          {a.credentialId}
                        </div>
                        <div className="truncate text-[10px] text-slate-400">
                          {a.officerId} ({a.role}) •{" "}
                          {new Date(a.timestamp).toLocaleTimeString()}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold ${
                          isOk
                            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                            : "border-rose-500/40 bg-rose-500/15 text-rose-300"
                        }`}
                      >
                        {a.result}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
