const crypto = require("crypto");
const express = require("express");
const Credential = require("../models/Credential");
const { authenticate } = require("../middleware/auth");
const { signPayload } = require("../services/crypto.service");
const blockchainService = require("../services/blockchain.service");

const router = express.Router();

router.get("/credential/:id/qr", authenticate, async (req, res, next) => {
  try {
    const credential = await Credential.findOne({ credentialId: req.params.id }).lean();
    if (!credential) {
      return res.status(404).json({
        error: "NOT_FOUND",
        message: "Credential not found",
      });
    }

    if (
      req.user.role === "TOURIST" &&
      credential.userId &&
      credential.userId.toString() !== req.user.sub
    ) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "You can only generate QR codes for your own credential",
      });
    }

    const issuerPrivateKey = blockchainService.getIssuerPrivateKeyByAddress(
      credential.issuerAddress
    );
    if (!issuerPrivateKey) {
      return res.status(500).json({
        error: "ISSUER_KEY_UNAVAILABLE",
        message: "Signing key for credential issuer is not configured",
      });
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const data = {
      credentialId: credential.credentialId,
      credentialHash: credential.credentialHash,
      issuerAddress: credential.issuerAddress,
      issuedAt: nowSec,
      expiresAt: nowSec + 30,
      nonce: crypto.randomBytes(8).toString("hex"),
    };

    const signature = await signPayload(data, issuerPrivateKey);

    const isTamperedDemo = req.query.tampered === "true";
    if (isTamperedDemo) {
      // Deliberately mutate signed payload without re-signing for live fraud demo
      data.nonce = "TAMPERED_PAYLOAD_DEMO";
    }

    return res.json({
      data,
      signature,
      tampered: isTamperedDemo,
      ttlSeconds: 30,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
