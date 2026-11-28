import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import {
  QrCode,
  Camera,
  FileJson,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  ShieldAlert,
  VideoOff,
} from "lucide-react";
import { verifyApi } from "../services/api";
import { useLanguage } from "../context/LanguageContext";

const ERROR_EXPLANATIONS = {
  REPLAY: "QR timestamp exceeded the 45-second freshness window. Possible screenshot replay attempt.",
  FORGED_SIGNATURE: "secp256k1 cryptographic signature recovery failed or payload was altered after signing.",
  NOT_ON_CHAIN: "Credential keccak256 hash does not exist on SafeStayRegistry.sol.",
  ISSUER_REVOKED: "The issuing hotel or authority has had its ISSUER_ROLE revoked by FRRO Admin.",
  EXPIRED: "Credential validUntil timestamp has passed on the blockchain.",
  REVOKED: "This credential was explicitly revoked on-chain.",
  DB_TAMPERED: "Decrypted MongoDB PII no longer matches the immutable on-chain keccak256 hash.",
};

export default function QrScannerPanel({ onScanComplete }) {
  const { t } = useLanguage();
  const [tab, setTab] = useState("paste"); // "paste" | "camera"
  const [jsonInput, setJsonInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [parseError, setParseError] = useState("");

  // Camera state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const scannerRef = useRef(null);

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        await scannerRef.current.clear();
      } catch {
        // Ignore stop errors if already idle
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const verifyParsedPayload = async (rawText) => {
    setParseError("");
    setResult(null);

    let parsed;
    try {
      parsed = typeof rawText === "string" ? JSON.parse(rawText) : rawText;
    } catch {
      setParseError("Invalid JSON format. Paste the exact JSON from /tourist.");
      return;
    }

    const qrPayload = parsed?.data && parsed?.signature ? parsed : { data: parsed, signature: parsed?.signature };

    setLoading(true);
    try {
      const data = await verifyApi.scan(qrPayload, { lat: 25.575, lng: 91.896 });
      setResult({ ok: true, ...data });
    } catch (err) {
      const errData = err?.response?.data;
      if (errData && errData.code) {
        setResult({
          ok: false,
          code: errData.code,
          message: errData.message,
        });
      } else {
        setParseError(
          errData?.message || "Verification request failed. Ensure backend & Hardhat node are running."
        );
      }
    } finally {
      setLoading(false);
      onScanComplete?.();
    }
  };

  const startCamera = async () => {
    setCameraError("");
    try {
      const cameras = await Html5Qrcode.getCameras();
      if (!cameras || cameras.length === 0) {
        setCameraError(
          "No camera device detected. Switch to the 'Paste QR JSON' tab for indoor demos."
        );
        return;
      }
      const html5Qr = new Html5Qrcode("safestay-qr-reader");
      scannerRef.current = html5Qr;
      setCameraActive(true);

      await html5Qr.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        async (decodedText) => {
          await stopCamera();
          setJsonInput(decodedText);
          await verifyParsedPayload(decodedText);
        },
        () => {}
      );
    } catch (err) {
      setCameraActive(false);
      setCameraError(
        err?.message ||
          "Camera access unavailable or denied. Use 'Paste QR JSON' tab for indoor laptop demos."
      );
    }
  };

  const switchTab = async (nextTab) => {
    if (nextTab !== "camera" && cameraActive) {
      await stopCamera();
    }
    setTab(nextTab);
  };

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/85 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <QrCode className="h-4 w-4 text-sky-400" />
          <h3 className="text-sm font-semibold text-white">
            {t("scannerTitle")}
          </h3>
        </div>

        <div className="flex rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => switchTab("paste")}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
              tab === "paste"
                ? "bg-sky-500/20 text-sky-300"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <FileJson className="h-3.5 w-3.5" />
            <span>{t("tabPasteJson")}</span>
          </button>
          <button
            type="button"
            onClick={() => switchTab("camera")}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
              tab === "camera"
                ? "bg-sky-500/20 text-sky-300"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            <span>{t("tabCamera")}</span>
          </button>
        </div>
      </div>

      {tab === "paste" ? (
        <div className="mt-4 space-y-3">
          <textarea
            rows={5}
            value={jsonInput}
            onChange={(e) => setJsonInput(e.target.value)}
            placeholder='Paste {"data": {...}, "signature": "0x..."} copied from /tourist'
            className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-[11px] text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none"
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={loading || !jsonInput.trim()}
              onClick={() => verifyParsedPayload(jsonInput)}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>{loading ? "Verifying 6 Steps..." : t("verifyQrBtn")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setJsonInput("");
                setResult(null);
                setParseError("");
              }}
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
            >
              Clear
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <div
            id="safestay-qr-reader"
            className="min-h-[200px] overflow-hidden rounded-xl border border-slate-800 bg-slate-950"
          />
          {cameraError && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
              <VideoOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>{cameraError}</span>
            </div>
          )}
          <div className="flex gap-2">
            {!cameraActive ? (
              <button
                type="button"
                onClick={startCamera}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400"
              >
                <Camera className="h-4 w-4" />
                <span>Start Webcam Scanner</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopCamera}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
              >
                <VideoOff className="h-4 w-4" />
                <span>Stop Camera</span>
              </button>
            )}
          </div>
        </div>
      )}

      {parseError && (
        <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          {parseError}
        </div>
      )}

      {/* Verdict Card */}
      {result && result.ok && (
        <div className="mt-4 rounded-xl border border-emerald-500/50 bg-emerald-500/10 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/30 pb-2.5">
            <div className="flex items-center gap-2 font-bold text-emerald-300">
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              <span>{t("verdictVerified")}</span>
            </div>
            <span className="rounded-full border border-emerald-500/40 bg-slate-950 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
              {result.scope === "FULL_DOSSIER"
                ? "OFFICER • FULL DOSSIER"
                : "HOTEL • BASIC KYC ONLY"}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-1.5 text-[11px] text-emerald-200">
            <div className="flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Freshness (&lt;45s)
            </div>
            <div className="flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> secp256k1 Sig
            </div>
            <div className="flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> EVM On-Chain
            </div>
            <div className="flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Anti-Tamper Hash
            </div>
          </div>

          <div className="mt-3 space-y-1.5 rounded-lg border border-emerald-500/20 bg-slate-950/70 p-3">
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Tourist Name</span>
              <span className="font-semibold text-white">{result.credential.name}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Credential ID</span>
              <span className="font-mono text-emerald-300">
                {result.credential.credentialId}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Nationality</span>
              <span className="text-slate-100">{result.credential.nationality}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Passport / Govt ID</span>
              <span className="font-mono text-slate-100">
                {result.credential.passportOrId}
              </span>
            </div>
            {result.credential.emergencyContact && (
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Emergency Contact</span>
                <span className="font-mono text-amber-300">
                  {result.credential.emergencyContact}
                </span>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Verified Issuer</span>
              <span className="text-slate-200">{result.credential.issuerName}</span>
            </div>
            {result.credential.txHash && (
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Sepolia TxHash</span>
                <a href={`https://sepolia.etherscan.io/tx/${result.credential.txHash}`} target="_blank" rel="noopener noreferrer" className="font-mono text-sky-300 underline hover:text-sky-200" title={result.credential.txHash}>
                  {result.credential.txHash.slice(0, 12)}...
                  {result.credential.txHash.slice(-6)}
                 &#8599;</a>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Valid Until</span>
              <span className="text-slate-200">
                {new Date(result.credential.validUntil * 1000).toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      )}

      {result && !result.ok && (
        <div className="mt-4 rounded-xl border border-rose-500/60 bg-rose-500/15 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-500/30 pb-2.5">
            <div className="flex items-center gap-2 font-bold text-rose-200">
              <XCircle className="h-5 w-5 text-rose-400" />
              <span>{t("verdictRejected")}</span>
            </div>
            <span className="rounded-full border border-rose-500/50 bg-rose-950 px-2.5 py-0.5 font-mono text-[11px] font-bold text-rose-300">
              CODE: {result.code}
            </span>
          </div>
          <p className="mt-2.5 font-semibold text-rose-100">{result.message}</p>
          <p className="mt-1 text-[11px] text-rose-200/80">
            <ShieldAlert className="mr-1 inline h-3.5 w-3.5 text-rose-400" />
            {ERROR_EXPLANATIONS[result.code] ||
              "Cryptographic or blockchain verification check failed."}
          </p>
        </div>
      )}
    </div>
  );
}
