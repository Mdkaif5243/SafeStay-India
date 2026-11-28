const crypto = require("crypto");
const express = require("express");
const { ethers } = require("ethers");
const Credential = require("../models/Credential");
const { authenticate, requireRole } = require("../middleware/auth");
const {
  encryptPII,
  buildCanonicalCredentialPayload,
  hashCanonicalPayload,
  signPayload,
} = require("../services/crypto.service");
const blockchainService = require("../services/blockchain.service");

const router = express.Router();

router.post(
  "/checkin",
  authenticate,
  requireRole("FRRO_ISSUER", "HOTEL_ISSUER"),
  async (req, res, next) => {
    try {
      const {
        name,
        passportOrId,
        nationality,
        emergencyContact,
        validDays = 30,
        validUntil: explicitValidUntil,
        liveTrackingOptIn = false,
        touristUserId,
      } = req.body || {};

      if (!name || !passportOrId || !nationality || !emergencyContact) {
        return res.status(400).json({
          error: "VALIDATION_ERROR",
          message: "name, passportOrId, nationality, and emergencyContact are required",
        });
      }

      const nowSec = Math.floor(Date.now() / 1000);
      const validUntil = explicitValidUntil
        ? Number(explicitValidUntil)
        : nowSec + Number(validDays) * 86400;

      if (!Number.isFinite(validUntil) || validUntil <= nowSec) {
        return res.status(400).json({
          error: "VALIDATION_ERROR",
          message: "validUntil must be a future Unix timestamp",
        });
      }

      const credentialId = `CRED-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
      const salt = crypto.randomBytes(16).toString("hex");

      const { privateKey, issuerName } = blockchainService.getIssuerConfig(req.user.role);
      const issuerAddress = new ethers.Wallet(privateKey).address;

      const canonicalPayload = buildCanonicalCredentialPayload({
        credentialId,
        name,
        passportOrId,
        nationality,
        emergencyContact,
        salt,
        issuerAddress,
        validUntil,
      });

      const credentialHash = hashCanonicalPayload(canonicalPayload);

      // Anchor keccak256 hash on Hardhat SafeStayRegistry.sol (zero PII on-chain)
      const chainResult = await blockchainService.anchorCredential(
        credentialHash,
        validUntil,
        req.user.role
      );

      // Encrypt all PII fields with AES-256-GCM before persisting in MongoDB
      const credential = await Credential.create({
        credentialId,
        userId: touristUserId || undefined,
        encryptedPii: {
          name: encryptPII(name),
          passportOrId: encryptPII(passportOrId),
          nationality: encryptPII(nationality),
          emergencyContact: encryptPII(emergencyContact),
          salt: encryptPII(salt),
        },
        credentialHash,
        issuerAddress: chainResult.issuerAddress,
        issuerName,
        txHash: chainResult.txHash,
        validUntil,
        revoked: false,
        liveTrackingOptIn: Boolean(liveTrackingOptIn),
      });

      const qrData = {
        credentialId: credential.credentialId,
        credentialHash: credential.credentialHash,
        issuerAddress: credential.issuerAddress,
        issuedAt: nowSec,
        expiresAt: nowSec + 30,
        nonce: crypto.randomBytes(8).toString("hex"),
      };
      const signature = await signPayload(qrData, privateKey);

      return res.status(201).json({
        credentialId: credential.credentialId,
        credentialHash: credential.credentialHash,
        txHash: credential.txHash,
        issuerAddress: credential.issuerAddress,
        issuerName: credential.issuerName,
        validUntil: credential.validUntil,
        qrPayload: {
          data: qrData,
          signature,
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
