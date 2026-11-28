const crypto = require("crypto");
const canonicalizePkg = require("json-canonicalize");
const canonicalize =
  typeof canonicalizePkg === "function"
    ? canonicalizePkg
    : canonicalizePkg.canonicalize || canonicalizePkg.default;
const { ethers } = require("ethers");
const jwt = require("jsonwebtoken");
const config = require("../config/env");

const AES_ALGO = "aes-256-gcm";
const IV_BYTES = 12;

function getEncryptionKey(keyHex = config.piiEncryptionKey) {
  if (!keyHex || !/^[0-9a-fA-F]{64}$/.test(keyHex)) {
    throw new Error("PII_ENCRYPTION_KEY must be a 64-character hex string (32 bytes)");
  }
  return Buffer.from(keyHex, "hex");
}

function encryptPII(plaintext, keyHex = config.piiEncryptionKey) {
  if (plaintext === undefined || plaintext === null) {
    throw new Error("Cannot encrypt null or undefined PII value");
  }
  const key = getEncryptionKey(keyHex);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(AES_ALGO, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(String(plaintext), "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

function decryptPII(ciphertextPayload, keyHex = config.piiEncryptionKey) {
  if (!ciphertextPayload || typeof ciphertextPayload !== "string") {
    throw new Error("Invalid encrypted PII payload");
  }
  const parts = ciphertextPayload.split(":");
  if (parts.length !== 3) {
    throw new Error("Malformed AES-256-GCM payload");
  }
  const [ivHex, tagHex, dataHex] = parts;
  const key = getEncryptionKey(keyHex);
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(tagHex, "hex");
  const encrypted = Buffer.from(dataHex, "hex");

  const decipher = crypto.createDecipheriv(AES_ALGO, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString("utf8");
}

function buildCanonicalCredentialPayload({
  credentialId,
  name,
  passportOrId,
  nationality,
  emergencyContact,
  salt,
  issuerAddress,
  validUntil,
}) {
  return {
    credentialId: String(credentialId).trim(),
    name: String(name).trim(),
    passportOrId: String(passportOrId).trim(),
    nationality: String(nationality).trim(),
    emergencyContact: String(emergencyContact).trim(),
    salt: String(salt).trim(),
    issuerAddress: String(issuerAddress).trim().toLowerCase(),
    validUntil: Number(validUntil),
  };
}

function hashCanonicalPayload(payloadObj) {
  const canonicalJson = canonicalize(payloadObj);
  return ethers.keccak256(ethers.toUtf8Bytes(canonicalJson));
}

async function signPayload(payloadObj, privateKey) {
  if (!privateKey) {
    throw new Error("Missing private key for secp256k1 signing");
  }
  const wallet = new ethers.Wallet(privateKey);
  const canonicalJson = canonicalize(payloadObj);
  return wallet.signMessage(canonicalJson);
}

function recoverSigner(payloadObj, signature) {
  const canonicalJson = canonicalize(payloadObj);
  return ethers.verifyMessage(canonicalJson, signature);
}

function hashCaptchaAnswer(answer) {
  return crypto
    .createHmac("sha256", config.captchaSecret)
    .update(String(answer).trim().toLowerCase())
    .digest("hex");
}

function createSignedCaptcha() {
  const a = crypto.randomInt(10, 45);
  const b = crypto.randomInt(2, 19);
  const useSubtraction = crypto.randomInt(0, 2) === 1;
  const question = useSubtraction ? `What is ${a} - ${b}?` : `What is ${a} + ${b}?`;
  const expected = useSubtraction ? String(a - b) : String(a + b);

  const challengeId = crypto.randomUUID();
  const answerDigest = hashCaptchaAnswer(expected);

  const captchaToken = jwt.sign(
    { challengeId, answerDigest },
    config.captchaSecret,
    { expiresIn: 180 }
  );

  return {
    captchaToken,
    question,
    expiresInSeconds: 180,
  };
}

function verifySignedCaptcha(captchaToken, userAnswer) {
  if (!captchaToken || userAnswer === undefined || userAnswer === null) {
    return { valid: false, reason: "Missing CAPTCHA token or answer" };
  }
  try {
    const decoded = jwt.verify(captchaToken, config.captchaSecret);
    const providedDigest = hashCaptchaAnswer(userAnswer);
    const expectedBuf = Buffer.from(decoded.answerDigest, "hex");
    const providedBuf = Buffer.from(providedDigest, "hex");
    if (
      expectedBuf.length !== providedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, providedBuf)
    ) {
      return { valid: false, reason: "Incorrect CAPTCHA answer" };
    }
    return { valid: true };
  } catch (err) {
    return { valid: false, reason: "CAPTCHA expired or invalid" };
  }
}

module.exports = {
  encryptPII,
  decryptPII,
  buildCanonicalCredentialPayload,
  hashCanonicalPayload,
  signPayload,
  recoverSigner,
  createSignedCaptcha,
  verifySignedCaptcha,
};
