const express = require("express");
const Credential = require("../models/Credential");
const ScanAudit = require("../models/ScanAudit");
const { authenticate, requireRole } = require("../middleware/auth");
const blockchainService = require("../services/blockchain.service");
const { executeSixStepVerification } = require("../services/verify.service");

const router = express.Router();

router.post(
  "/scan",
  authenticate,
  requireRole("OFFICER", "HOTEL_ISSUER"),
  async (req, res, next) => {
    try {
      const { qrPayload, scannerLocation } = req.body || {};
      const payloadToVerify = qrPayload || req.body;

      const outcome = await executeSixStepVerification({
        qrPayload: payloadToVerify,
        scannerUser: req.user,
        scannerLocation,
        deps: {
          verifyOnChain: (hash) => blockchainService.verifyCredential(hash),
          findCredentialById: (id) => Credential.findOne({ credentialId: id }).lean(),
          recordAudit: (audit) => ScanAudit.create(audit),
        },
      });

      if (!outcome.ok) {
        return res.status(outcome.httpStatus).json({
          valid: false,
          code: outcome.code,
          message: outcome.message,
        });
      }

      return res.json({
        valid: true,
        code: outcome.code,
        scope: outcome.scope,
        credential: outcome.credential,
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  "/audits",
  authenticate,
  requireRole("OFFICER", "FRRO_ISSUER", "HOTEL_ISSUER"),
  async (req, res, next) => {
    try {
      const filter =
        req.user.role === "HOTEL_ISSUER"
          ? { officerId: req.user.badgeId || req.user.sub }
          : {};
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
      const audits = await ScanAudit.find(filter)
        .sort({ timestamp: -1 })
        .limit(limit)
        .lean();
      return res.json({ audits });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
