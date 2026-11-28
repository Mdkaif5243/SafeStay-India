const { ethers } = require("ethers");
const {
  decryptPII,
  buildCanonicalCredentialPayload,
  hashCanonicalPayload,
  recoverSigner,
} = require("./crypto.service");

const QR_MAX_AGE_SECONDS = 45;
const CLOCK_SKEW_SECONDS = 10;

function maskPassport(value) {
  const str = String(value || "");
  if (str.length <= 4) return "****";
  return `${"*".repeat(str.length - 4)}${str.slice(-4)}`;
}

/**
 * Pure 6-step verification pipeline so it can be run against live DB/chain
 * or unit-tested with injected adapters.
 */
async function executeSixStepVerification({
  qrPayload,
  scannerUser,
  scannerLocation,
  deps,
}) {
  const nowSec = deps.nowSec ? deps.nowSec() : Math.floor(Date.now() / 1000);
  const data = qrPayload?.data || qrPayload;
  const signature = qrPayload?.signature;

  const auditAndFail = async (httpStatus, code, message) => {
    await deps.recordAudit({
      officerId: scannerUser.badgeId || scannerUser.sub || "unknown",
      officerName: scannerUser.name || "Unknown",
      role: scannerUser.role,
      credentialId: data?.credentialId || "UNKNOWN",
      result: code,
      location: scannerLocation,
    });
    return { ok: false, httpStatus, code, message };
  };

  if (!data || !data.credentialId || !data.credentialHash || !data.issuerAddress || !data.issuedAt || !signature) {
    return auditAndFail(400, "FORGED_SIGNATURE", "Malformed QR payload or missing signature");
  }

  // Step 1: QR freshness (< 45s)
  const ageSeconds = nowSec - Number(data.issuedAt);
  if (ageSeconds > QR_MAX_AGE_SECONDS || Number(data.issuedAt) > nowSec + CLOCK_SKEW_SECONDS) {
    return auditAndFail(
      401,
      "REPLAY",
      `QR code expired (age ${ageSeconds}s > ${QR_MAX_AGE_SECONDS}s limit). Possible replay attack.`
    );
  }

  // Step 2: secp256k1 Signature Recovery
  let recoveredAddress;
  try {
    recoveredAddress = recoverSigner(data, signature);
  } catch {
    return auditAndFail(401, "FORGED_SIGNATURE", "Invalid secp256k1 signature encoding");
  }

  if (recoveredAddress.toLowerCase() !== String(data.issuerAddress).toLowerCase()) {
    return auditAndFail(
      401,
      "FORGED_SIGNATURE",
      "QR signature does not match declared issuer address"
    );
  }

  // Step 3: On-chain SafeStayRegistry.verify()
  const onChain = await deps.verifyOnChain(data.credentialHash);
  if (!onChain.issuer || onChain.issuer === ethers.ZeroAddress) {
    return auditAndFail(404, "NOT_ON_CHAIN", "Credential hash is not anchored on SafeStayRegistry");
  }
  if (onChain.revoked) {
    return auditAndFail(403, "REVOKED", "Credential has been revoked on-chain");
  }
  if (!onChain.issuerActive) {
    return auditAndFail(403, "ISSUER_REVOKED", "Issuing authority has been revoked by FRRO/Admin");
  }
  if (nowSec >= Number(onChain.validUntil) || !onChain.isValid) {
    return auditAndFail(403, "EXPIRED", "Credential validity period has expired on-chain");
  }

  // Step 4: Database record consistency check
  const credential = await deps.findCredentialById(data.credentialId);
  if (
    !credential ||
    credential.credentialHash !== data.credentialHash ||
    credential.issuerAddress.toLowerCase() !== onChain.issuer.toLowerCase() ||
    Number(credential.validUntil) !== Number(onChain.validUntil)
  ) {
    return auditAndFail(
      409,
      "DB_TAMPERED",
      "Database record missing or inconsistent with on-chain anchor"
    );
  }

  if (credential.revoked) {
    return auditAndFail(403, "REVOKED", "Credential is marked revoked in registry");
  }

  // Step 5: Decrypt AES-256-GCM PII & recompute canonical hash (Anti-tamper)
  let decrypted;
  try {
    const name = decryptPII(credential.encryptedPii.name);
    const passportOrId = decryptPII(credential.encryptedPii.passportOrId);
    const nationality = decryptPII(credential.encryptedPii.nationality);
    const emergencyContact = decryptPII(credential.encryptedPii.emergencyContact);
    const salt = decryptPII(credential.encryptedPii.salt);

    const canonical = buildCanonicalCredentialPayload({
      credentialId: credential.credentialId,
      name,
      passportOrId,
      nationality,
      emergencyContact,
      salt,
      issuerAddress: credential.issuerAddress,
      validUntil: credential.validUntil,
    });
    const recomputedHash = hashCanonicalPayload(canonical);

    if (recomputedHash !== credential.credentialHash || recomputedHash !== data.credentialHash) {
      return auditAndFail(
        409,
        "DB_TAMPERED",
        "Decrypted PII canonical hash mismatch — database tampering detected"
      );
    }

    decrypted = { name, passportOrId, nationality, emergencyContact };
  } catch {
    return auditAndFail(
      409,
      "DB_TAMPERED",
      "AES-256-GCM authentication tag failure — encrypted PII corrupted or tampered"
    );
  }

  // Step 6: Record successful audit & return role-scoped identity dossier
  await deps.recordAudit({
    officerId: scannerUser.badgeId || scannerUser.sub || "unknown",
    officerName: scannerUser.name || "Unknown",
    role: scannerUser.role,
    credentialId: credential.credentialId,
    result: "VALID",
    location: scannerLocation,
  });

  const isOfficer = scannerUser.role === "OFFICER";
  const dossier = isOfficer
    ? {
        credentialId: credential.credentialId,
        name: decrypted.name,
        passportOrId: decrypted.passportOrId,
        nationality: decrypted.nationality,
        emergencyContact: decrypted.emergencyContact,
        issuerName: onChain.issuerName || credential.issuerName,
        issuerAddress: credential.issuerAddress,
        txHash: credential.txHash,
        validUntil: credential.validUntil,
        liveTrackingOptIn: credential.liveTrackingOptIn,
      }
    : {
        credentialId: credential.credentialId,
        name: decrypted.name,
        nationality: decrypted.nationality,
        passportOrId: maskPassport(decrypted.passportOrId),
        issuerName: onChain.issuerName || credential.issuerName,
        validUntil: credential.validUntil,
      };

  return {
    ok: true,
    httpStatus: 200,
    code: "VALID",
    scope: isOfficer ? "FULL_DOSSIER" : "BASIC_KYC",
    credential: dossier,
  };
}

module.exports = { executeSixStepVerification, QR_MAX_AGE_SECONDS };
