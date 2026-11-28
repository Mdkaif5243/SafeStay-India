const crypto = require("crypto");
const express = require("express");
const Incident = require("../models/Incident");
const Credential = require("../models/Credential");
const { authenticate, requireRole } = require("../middleware/auth");
const {
  decryptPII,
  createSignedCaptcha,
  verifySignedCaptcha,
} = require("../services/crypto.service");
const { generateEfirPdf } = require("../services/efir.service");

const router = express.Router();

router.get("/sos/captcha", authenticate, (_req, res) => {
  const challenge = createSignedCaptcha();
  return res.json(challenge);
});

router.post("/sos/trigger", authenticate, async (req, res, next) => {
  try {
    const {
      credentialId,
      lat: rawLat,
      lng: rawLng,
      coordinates,
      notes = "Tourist triggered emergency SOS button",
    } = req.body || {};

    const lat = rawLat !== undefined ? Number(rawLat) : Number(coordinates?.lat ?? coordinates?.[1]);
    const lng = rawLng !== undefined ? Number(rawLng) : Number(coordinates?.lng ?? coordinates?.[0]);

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({
        error: "VALIDATION_ERROR",
        message: "Valid lat and lng coordinates are required to trigger SOS",
      });
    }

    let touristDetails = {
      touristId: req.user.sub,
      credentialId: credentialId || "UNLINKED",
      name: req.user.name || "Tourist",
    };

    if (credentialId) {
      const cred = await Credential.findOne({ credentialId }).lean();
      if (cred) {
        try {
          touristDetails = {
            touristId: req.user.sub,
            credentialId: cred.credentialId,
            name: decryptPII(cred.encryptedPii.name),
            nationality: decryptPII(cred.encryptedPii.nationality),
            emergencyContact: decryptPII(cred.encryptedPii.emergencyContact),
            txHash: cred.txHash,
            credentialHash: cred.credentialHash,
            issuerName: cred.issuerName,
          };
        } catch {
          touristDetails.credentialId = cred.credentialId;
          touristDetails.txHash = cred.txHash;
        }
      }
    }

    const incident = await Incident.create({
      incidentId: `SOS-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
      type: "SOS",
      status: "ACTIVE",
      coordinates: { lat, lng },
      location: { type: "Point", coordinates: [lng, lat] },
      touristDetails,
      safetyScore: 10,
      notes,
    });

    const io = req.app.get("io");
    if (io) {
      io.to("police").emit("alert:new", incident);
    }

    return res.status(201).json({ incident });
  } catch (err) {
    return next(err);
  }
});

router.post("/sos/:id/cancel", authenticate, async (req, res, next) => {
  try {
    const { captchaToken, captchaAnswer } = req.body || {};
    const verification = verifySignedCaptcha(captchaToken, captchaAnswer);

    if (!verification.valid) {
      return res.status(400).json({
        error: "INVALID_CAPTCHA",
        message: verification.reason,
      });
    }

    const query = req.params.id.startsWith("SOS-") || req.params.id.startsWith("INC-")
      ? { incidentId: req.params.id }
      : { $or: [{ incidentId: req.params.id }, { _id: req.params.id }] };

    const incident = await Incident.findOne(query);
    if (!incident) {
      return res.status(404).json({ error: "NOT_FOUND", message: "Incident not found" });
    }

    if (
      req.user.role === "TOURIST" &&
      incident.touristDetails?.touristId &&
      incident.touristDetails.touristId !== req.user.sub
    ) {
      return res.status(403).json({ error: "FORBIDDEN", message: "Cannot cancel another tourist's SOS" });
    }

    incident.status = "CANCELLED";
    incident.cancelledAt = new Date();
    await incident.save();

    const io = req.app.get("io");
    if (io) {
      io.to("police").emit("alert:updated", incident);
    }

    return res.json({ incident });
  } catch (err) {
    return next(err);
  }
});

router.get("/incidents", authenticate, async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = String(req.query.status).toUpperCase();
    if (req.query.type) filter.type = String(req.query.type).toUpperCase();

    if (req.user.role === "TOURIST") {
      filter["touristDetails.touristId"] = req.user.sub;
    }

    const incidents = await Incident.find(filter).sort({ createdAt: -1 }).limit(100).lean();
    return res.json({ incidents });
  } catch (err) {
    return next(err);
  }
});

router.patch(
  "/incidents/:id/resolve",
  authenticate,
  requireRole("OFFICER", "FRRO_ISSUER"),
  async (req, res, next) => {
    try {
      const idParam = req.params.id;
      const query =
        idParam.startsWith("SOS-") || idParam.startsWith("INC-")
          ? { incidentId: idParam }
          : {
              $or: [
                { incidentId: idParam },
                ...(idParam.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: idParam }] : []),
              ],
            };

      const incident = await Incident.findOne(query);
      if (!incident) {
        return res.status(404).json({ error: "NOT_FOUND", message: "Incident not found" });
      }

      incident.status = "RESOLVED";
      incident.resolvedAt = new Date();
      if (req.body?.notes) {
        incident.notes = String(req.body.notes);
      }
      await incident.save();

      const io = req.app.get("io");
      if (io) {
        io.to("police").emit("alert:updated", incident);
      }

      return res.json({ incident });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  "/incidents/:id/efir",
  authenticate,
  requireRole("OFFICER", "FRRO_ISSUER"),
  async (req, res, next) => {
    try {
      const incident = await Incident.findOne({
        $or: [{ incidentId: req.params.id }, { _id: req.params.id.match(/^[0-9a-fA-F]{24}$/) ? req.params.id : null }],
      }).lean();

      if (!incident) {
        return res.status(404).json({ error: "NOT_FOUND", message: "Incident not found" });
      }

      let decryptedIdentity = {};
      if (incident.touristDetails?.credentialId && incident.touristDetails.credentialId !== "UNLINKED") {
        const cred = await Credential.findOne({
          credentialId: incident.touristDetails.credentialId,
        }).lean();
        if (cred) {
          try {
            decryptedIdentity = {
              credentialId: cred.credentialId,
              name: decryptPII(cred.encryptedPii.name),
              passportOrId: decryptPII(cred.encryptedPii.passportOrId),
              nationality: decryptPII(cred.encryptedPii.nationality),
              emergencyContact: decryptPII(cred.encryptedPii.emergencyContact),
            };
          } catch {
            // Fall back to incident.touristDetails
          }
        }
      }

      const pdfBuffer = await generateEfirPdf(incident, decryptedIdentity);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="EFIR-${incident.incidentId}.pdf"`
      );
      return res.send(pdfBuffer);
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
