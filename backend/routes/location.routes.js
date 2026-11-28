const crypto = require("crypto");
const express = require("express");
const RiskZone = require("../models/RiskZone");
const LocationPing = require("../models/LocationPing");
const Incident = require("../models/Incident");
const Credential = require("../models/Credential");
const { authenticate } = require("../middleware/auth");
const { decryptPII } = require("../services/crypto.service");
const { evaluateLocationRisk } = require("../services/risk.service");

const router = express.Router();

router.get("/zones", async (_req, res, next) => {
  try {
    const zones = await RiskZone.find().lean();
    return res.json({ zones });
  } catch (err) {
    return next(err);
  }
});

router.post("/location/ping", authenticate, async (req, res, next) => {
  try {
    const {
      touristId: bodyTouristId,
      credentialId,
      lat: rawLat,
      lng: rawLng,
      coordinates,
      speed = 0,
      plannedRoute = [],
      recentPings: bodyRecentPings,
      localHour,
    } = req.body || {};

    const lat = rawLat !== undefined ? Number(rawLat) : Number(coordinates?.[1]);
    const lng = rawLng !== undefined ? Number(rawLng) : Number(coordinates?.[0]);

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({
        error: "VALIDATION_ERROR",
        message: "Valid numeric lat and lng coordinates are required",
      });
    }

    const touristId = bodyTouristId || req.user.sub;
    const [riskZones, dbRecentPings] = await Promise.all([
      RiskZone.find().lean(),
      LocationPing.find({ touristId }).sort({ timestamp: -1 }).limit(10).lean(),
    ]);

    const recentPings =
      Array.isArray(bodyRecentPings) && bodyRecentPings.length > 0
        ? bodyRecentPings.map((p) => ({
            location: { coordinates: [Number(p.lng), Number(p.lat)] },
            timestamp: p.timestamp || new Date().toISOString(),
          }))
        : dbRecentPings;

    const assessment = await evaluateLocationRisk({
      touristId,
      lat,
      lng,
      speed,
      timestamp: new Date(),
      recentPings,
      riskZones,
      plannedRoute,
      localHour,
    });

    const ping = await LocationPing.create({
      touristId,
      credentialId,
      location: {
        type: "Point",
        coordinates: [lng, lat],
      },
      safetyScore: assessment.safetyScore,
      riskFlags: assessment.riskFlags,
      inRiskZone: assessment.matchedZone
        ? {
            name: assessment.matchedZone.name,
            riskLevel: assessment.matchedZone.riskLevel,
          }
        : { name: null, riskLevel: null },
      timestamp: new Date(),
    });

    const io = req.app.get("io");
    const livePayload = {
      touristId,
      credentialId,
      lat,
      lng,
      safetyScore: assessment.safetyScore,
      anomalyDetected: assessment.anomalyDetected,
      mlAnomalyScore: assessment.mlAnomalyScore,
      riskFlags: assessment.riskFlags,
      factors: assessment.factors,
      recommendedAction: assessment.recommendedAction,
      inRiskZone: assessment.matchedZone,
      engineUsed: assessment.engineUsed,
      timestamp: ping.timestamp,
    };

    if (io) {
      io.to("police").emit("location:update", livePayload);
      io.to(`tourist:${touristId}`).emit("location:update", livePayload);
    }

    let incidentCreated = null;
    if (
      assessment.matchedZone ||
      assessment.safetyScore < 40 ||
      assessment.recommendedAction === "ESCALATE_POLICE"
    ) {
      const incidentType = assessment.matchedZone ? "GEOFENCE" : "ANOMALY";
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
      const existing = await Incident.findOne({
        "touristDetails.touristId": touristId,
        type: incidentType,
        status: "ACTIVE",
        createdAt: { $gte: fiveMinutesAgo },
      });

      if (!existing) {
        let touristDetails = {
          touristId,
          credentialId: credentialId || "N/A",
          name: req.user.name || "Tourist",
        };

        if (credentialId) {
          const cred = await Credential.findOne({ credentialId }).lean();
          if (cred) {
            try {
              touristDetails = {
                touristId,
                credentialId: cred.credentialId,
                name: decryptPII(cred.encryptedPii.name),
                nationality: decryptPII(cred.encryptedPii.nationality),
                emergencyContact: decryptPII(cred.encryptedPii.emergencyContact),
                txHash: cred.txHash,
                credentialHash: cred.credentialHash,
                issuerName: cred.issuerName,
              };
            } catch {
              // Keep minimal snapshot if decrypt unavailable
            }
          }
        }

        incidentCreated = await Incident.create({
          incidentId: `INC-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
          type: incidentType,
          status: "ACTIVE",
          coordinates: { lat, lng },
          location: { type: "Point", coordinates: [lng, lat] },
          touristDetails,
          safetyScore: assessment.safetyScore,
          notes: assessment.matchedZone
            ? `Entered ${assessment.matchedZone.riskLevel} zone: ${assessment.matchedZone.name}`
            : `AI/Heuristic safety anomaly detected (Score: ${assessment.safetyScore})`,
        });

        if (io) {
          io.to("police").emit("alert:new", incidentCreated);
        }
      }
    }

    return res.status(201).json({
      ping,
      safetyScore: assessment.safetyScore,
      anomalyDetected: assessment.anomalyDetected,
      mlAnomalyScore: assessment.mlAnomalyScore,
      riskFlags: assessment.riskFlags,
      factors: assessment.factors,
      recommendedAction: assessment.recommendedAction,
      inRiskZone: assessment.matchedZone,
      engineUsed: assessment.engineUsed,
      incidentCreated,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
