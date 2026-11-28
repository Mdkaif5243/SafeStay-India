const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const crypto = require("node:crypto");
const { ethers } = require("ethers");

// Ensure env config loads before importing modules
const config = require("../config/env");
const cryptoService = require("../services/crypto.service");
const { executeSixStepVerification } = require("../services/verify.service");
const { evaluateLocationRisk, detectRiskZone } = require("../services/risk.service");
const { generateEfirPdf } = require("../services/efir.service");
const { createApp } = require("../app");
const LocationPing = require("../models/LocationPing");
const RiskZone = require("../models/RiskZone");
const { SEED_ZONES } = require("../seed");

const FRRO_WALLET = new ethers.Wallet(config.frroPrivateKey);

function buildSampleCredential(nowSec) {
  const credentialId = "CRED-TEST001";
  const salt = "00112233445566778899aabbccddeeff";
  const validUntil = nowSec + 86400;
  const pii = {
    name: "Elena Vance",
    passportOrId: "UK-9843210",
    nationality: "United Kingdom",
    emergencyContact: "+44-7700-900123",
  };

  const canonical = cryptoService.buildCanonicalCredentialPayload({
    credentialId,
    ...pii,
    salt,
    issuerAddress: FRRO_WALLET.address,
    validUntil,
  });

  const credentialHash = cryptoService.hashCanonicalPayload(canonical);

  const dbRecord = {
    credentialId,
    encryptedPii: {
      name: cryptoService.encryptPII(pii.name),
      passportOrId: cryptoService.encryptPII(pii.passportOrId),
      nationality: cryptoService.encryptPII(pii.nationality),
      emergencyContact: cryptoService.encryptPII(pii.emergencyContact),
      salt: cryptoService.encryptPII(salt),
    },
    credentialHash,
    issuerAddress: FRRO_WALLET.address,
    issuerName: "FRRO India (Gov)",
    txHash: "0x" + "ab".repeat(32),
    validUntil,
    revoked: false,
    liveTrackingOptIn: true,
  };

  return { dbRecord, pii, credentialHash, validUntil };
}

test("Crypto Service: AES-256-GCM encryption roundtrip & tamper detection", () => {
  const secret = "PASSPORT-IN-991122";
  const encrypted = cryptoService.encryptPII(secret);
  assert.equal(encrypted.split(":").length, 3);
  assert.notEqual(encrypted, secret);
  assert.equal(cryptoService.decryptPII(encrypted), secret);

  // Tamper ciphertext byte
  const [iv, tag, cipher] = encrypted.split(":");
  const flipped = (cipher.startsWith("00") ? "ff" : "00") + cipher.slice(2);
  assert.throws(() => cryptoService.decryptPII(`${iv}:${tag}:${flipped}`));
});

test("Crypto Service: Canonical keccak256 & secp256k1 sign/recover", async () => {
  const payloadA = { b: 2, a: "hello" };
  const payloadB = { a: "hello", b: 2 };
  assert.equal(
    cryptoService.hashCanonicalPayload(payloadA),
    cryptoService.hashCanonicalPayload(payloadB)
  );

  const signature = await cryptoService.signPayload(payloadA, config.frroPrivateKey);
  const recovered = cryptoService.recoverSigner(payloadB, signature);
  assert.equal(recovered.toLowerCase(), FRRO_WALLET.address.toLowerCase());
});

test("Verification Pipeline: 6-step check valid + role-scoped dossiers + all 7 error codes", async () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const { dbRecord, pii, credentialHash, validUntil } = buildSampleCredential(nowSec);
  const qrData = {
    credentialId: dbRecord.credentialId,
    credentialHash,
    issuerAddress: FRRO_WALLET.address,
    issuedAt: nowSec,
    expiresAt: nowSec + 30,
    nonce: "nonce123",
  };
  const signature = await cryptoService.signPayload(qrData, config.frroPrivateKey);

  const audits = [];
  const baseDeps = {
    nowSec: () => nowSec,
    verifyOnChain: async () => ({
      isValid: true,
      issuer: FRRO_WALLET.address,
      validUntil,
      revoked: false,
      issuerName: "FRRO India (Gov)",
      issuerActive: true,
    }),
    findCredentialById: async () => dbRecord,
    recordAudit: async (entry) => audits.push(entry),
  };

  // 1. Valid OFFICER scan -> FULL_DOSSIER
  const officerRes = await executeSixStepVerification({
    qrPayload: { data: qrData, signature },
    scannerUser: { badgeId: "POL-ML-104", name: "Inspector", role: "OFFICER" },
    deps: baseDeps,
  });
  assert.equal(officerRes.ok, true);
  assert.equal(officerRes.scope, "FULL_DOSSIER");
  assert.equal(officerRes.credential.passportOrId, pii.passportOrId);
  assert.equal(officerRes.credential.emergencyContact, pii.emergencyContact);

  // 2. Valid HOTEL_ISSUER scan -> BASIC_KYC (masked passport, no emergency contact)
  const hotelRes = await executeSixStepVerification({
    qrPayload: { data: qrData, signature },
    scannerUser: { badgeId: "HTL-TAJ-01", name: "Hotel", role: "HOTEL_ISSUER" },
    deps: baseDeps,
  });
  assert.equal(hotelRes.ok, true);
  assert.equal(hotelRes.scope, "BASIC_KYC");
  assert.equal(hotelRes.credential.passportOrId.endsWith("3210"), true);
  assert.equal(hotelRes.credential.passportOrId.startsWith("*"), true);
  assert.equal(hotelRes.credential.emergencyContact, undefined);

  // 3. REPLAY (>45s old QR)
  const replayRes = await executeSixStepVerification({
    qrPayload: { data: qrData, signature },
    scannerUser: { badgeId: "POL-ML-104", role: "OFFICER" },
    deps: { ...baseDeps, nowSec: () => nowSec + 60 },
  });
  assert.equal(replayRes.code, "REPLAY");

  // 4. FORGED_SIGNATURE (?tampered=true equivalent)
  const forgedRes = await executeSixStepVerification({
    qrPayload: { data: { ...qrData, nonce: "TAMPERED" }, signature },
    scannerUser: { badgeId: "POL-ML-104", role: "OFFICER" },
    deps: baseDeps,
  });
  assert.equal(forgedRes.code, "FORGED_SIGNATURE");

  // 5. NOT_ON_CHAIN
  const notOnChainRes = await executeSixStepVerification({
    qrPayload: { data: qrData, signature },
    scannerUser: { badgeId: "POL-ML-104", role: "OFFICER" },
    deps: {
      ...baseDeps,
      verifyOnChain: async () => ({
        isValid: false,
        issuer: ethers.ZeroAddress,
        validUntil: 0,
        revoked: false,
        issuerActive: false,
      }),
    },
  });
  assert.equal(notOnChainRes.code, "NOT_ON_CHAIN");

  // 6. ISSUER_REVOKED
  const issuerRevokedRes = await executeSixStepVerification({
    qrPayload: { data: qrData, signature },
    scannerUser: { badgeId: "POL-ML-104", role: "OFFICER" },
    deps: {
      ...baseDeps,
      verifyOnChain: async () => ({
        isValid: false,
        issuer: FRRO_WALLET.address,
        validUntil,
        revoked: false,
        issuerActive: false,
      }),
    },
  });
  assert.equal(issuerRevokedRes.code, "ISSUER_REVOKED");

  // 7. EXPIRED
  const expiredRes = await executeSixStepVerification({
    qrPayload: { data: qrData, signature },
    scannerUser: { badgeId: "POL-ML-104", role: "OFFICER" },
    deps: {
      ...baseDeps,
      verifyOnChain: async () => ({
        isValid: false,
        issuer: FRRO_WALLET.address,
        validUntil: nowSec - 1,
        revoked: false,
        issuerActive: true,
      }),
    },
  });
  assert.equal(expiredRes.code, "EXPIRED");

  // 8. REVOKED
  const revokedRes = await executeSixStepVerification({
    qrPayload: { data: qrData, signature },
    scannerUser: { badgeId: "POL-ML-104", role: "OFFICER" },
    deps: {
      ...baseDeps,
      verifyOnChain: async () => ({
        isValid: false,
        issuer: FRRO_WALLET.address,
        validUntil,
        revoked: true,
        issuerActive: true,
      }),
    },
  });
  assert.equal(revokedRes.code, "REVOKED");

  // 9. DB_TAMPERED (encrypted PII modified with valid re-encryption of wrong name)
  const tamperedDbRecord = {
    ...dbRecord,
    encryptedPii: {
      ...dbRecord.encryptedPii,
      name: cryptoService.encryptPII("Imposter Name"),
    },
  };
  const dbTamperedRes = await executeSixStepVerification({
    qrPayload: { data: qrData, signature },
    scannerUser: { badgeId: "POL-ML-104", role: "OFFICER" },
    deps: { ...baseDeps, findCredentialById: async () => tamperedDbRecord },
  });
  assert.equal(dbTamperedRes.code, "DB_TAMPERED");
  assert.equal(audits.length, 9);
});

test("Geofencing & Risk Fallback: @turf/turf polygon check & rule-based safety score", async () => {
  // Inside Kaziranga RESTRICTED zone ([93.155..93.195, 26.565..26.595])
  const matched = detectRiskZone(26.58, 93.175, SEED_ZONES);
  assert.ok(matched);
  assert.equal(matched.riskLevel, "RESTRICTED");

  const assessment = await evaluateLocationRisk({
    touristId: "tourist-1",
    lat: 26.58,
    lng: 93.175,
    speed: 5,
    timestamp: new Date("2026-11-28T06:00:00Z"),
    recentPings: [],
    riskZones: SEED_ZONES,
  });

  assert.equal(assessment.engineUsed, "rule-based-fallback");
  assert.ok(assessment.safetyScore <= 40);
  assert.ok(assessment.riskFlags.some((f) => f.includes("RESTRICTED_ZONE")));
});

test("E-FIR PDF Service & CAPTCHA Verification", async () => {
  const pdfBuffer = await generateEfirPdf(
    {
      incidentId: "SOS-ABCD1234",
      type: "SOS",
      status: "ACTIVE",
      coordinates: { lat: 25.275, lng: 91.695 },
      safetyScore: 10,
      touristDetails: {
        credentialId: "CRED-TEST001",
        txHash: "0x" + "12".repeat(32),
        credentialHash: "0x" + "34".repeat(32),
        issuerName: "FRRO India (Gov)",
      },
      createdAt: new Date(),
    },
    {
      name: "Elena Vance",
      nationality: "United Kingdom",
      passportOrId: "UK-9843210",
      emergencyContact: "+44-7700-900123",
    }
  );
  assert.ok(Buffer.isBuffer(pdfBuffer));
  assert.equal(pdfBuffer.subarray(0, 5).toString("utf8"), "%PDF-");

  const challenge = cryptoService.createSignedCaptcha();
  assert.ok(challenge.captchaToken);
  assert.ok(challenge.question.startsWith("What is "));

  // Extract operands from "What is A + B?" or "What is A - B?"
  const match = challenge.question.match(/What is (\d+) ([+-]) (\d+)\?/);
  assert.ok(match);
  const ans =
    match[2] === "+"
      ? Number(match[1]) + Number(match[3])
      : Number(match[1]) - Number(match[3]);

  assert.equal(cryptoService.verifySignedCaptcha(challenge.captchaToken, String(ans)).valid, true);
  assert.equal(cryptoService.verifySignedCaptcha(challenge.captchaToken, "99999").valid, false);
});

test("Mongoose Indexes: 2dsphere and 7-day TTL indexes configured", () => {
  const pingIndexes = LocationPing.schema.indexes();
  const hasGeo = pingIndexes.some(([spec]) => spec.location === "2dsphere");
  const hasTtl = pingIndexes.some(
    ([spec, opts]) => spec.timestamp === 1 && opts.expireAfterSeconds === 604800
  );
  assert.equal(hasGeo, true);
  assert.equal(hasTtl, true);

  const zoneIndexes = RiskZone.schema.indexes();
  assert.equal(
    zoneIndexes.some(([spec]) => spec.geometry === "2dsphere"),
    true
  );
});

test("Express App Structure: health endpoint and RBAC auth guard", async () => {
  const { PassThrough } = require("node:stream");
  const app = createApp();

  const invokeApp = (method, url, body = null, headers = {}) =>
    new Promise((resolve, reject) => {
      const socket = new PassThrough();
      const req = new http.IncomingMessage(socket);
      req.method = method;
      req.url = url;
      req.headers = {
        host: "127.0.0.1:5000",
        "content-type": "application/json",
        ...headers,
      };
      if (body !== null) {
        const raw = Buffer.from(JSON.stringify(body));
        req.headers["content-length"] = String(raw.length);
        req.push(raw);
      }
      req.push(null);

      const res = new http.ServerResponse(req);
      const chunks = [];
      res.write = (chunk) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        return true;
      };
      res.end = (chunk) => {
        if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        const rawBody = Buffer.concat(chunks).toString("utf8");
        resolve({
          status: res.statusCode,
          body: rawBody ? JSON.parse(rawBody) : null,
        });
      };

      app(req, res, reject);
    });

  const healthRes = await invokeApp("GET", "/api/v1/health");
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.body.status, "ok");
  assert.equal(healthRes.body.contractAddress, config.contract.address);

  // Unauthenticated call to protected route must return 401
  const unauthRes = await invokeApp("POST", "/api/v1/gov/checkin", {});
  assert.equal(unauthRes.status, 401);
  assert.equal(unauthRes.body.error, "UNAUTHORIZED");

  const unauthAudits = await invokeApp("GET", "/api/v1/verify/audits");
  assert.equal(unauthAudits.status, 401);

  const unauthResolve = await invokeApp("PATCH", "/api/v1/incidents/SOS-TEST/resolve", {});
  assert.equal(unauthResolve.status, 401);
});
