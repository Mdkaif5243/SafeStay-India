const turf = require("@turf/turf");
const config = require("../config/env");

function detectRiskZone(lat, lng, riskZones = []) {
  const pt = turf.point([Number(lng), Number(lat)]);
  for (const zone of riskZones) {
    if (!zone?.geometry?.coordinates) continue;
    const poly = turf.polygon(zone.geometry.coordinates);
    if (turf.booleanPointInPolygon(pt, poly)) {
      return zone;
    }
  }
  return null;
}

function getIstHour(timestamp = new Date()) {
  const dateObj = new Date(timestamp);
  return (dateObj.getUTCHours() + 5 + Math.floor((dateObj.getUTCMinutes() + 30) / 60)) % 24;
}

function computeRuleBasedSafetyScore({
  lat,
  lng,
  speed = 0,
  timestamp = new Date(),
  matchedZone = null,
  recentPings = [],
  localHour = null,
}) {
  let score = 95;
  const riskFlags = [];
  const factors = [];

  if (matchedZone) {
    if (matchedZone.riskLevel === "RESTRICTED") {
      score -= 55;
      riskFlags.push(`RESTRICTED_ZONE:${matchedZone.name}`);
      factors.push({
        label: "Restricted Zone Entry",
        impact: -55,
        reason: `Inside restricted zone: ${matchedZone.name}`,
      });
    } else if (matchedZone.riskLevel === "HIGH") {
      score -= 35;
      riskFlags.push(`HIGH_RISK_ZONE:${matchedZone.name}`);
      factors.push({
        label: "High-Risk Zone Entry",
        impact: -35,
        reason: `Inside high-risk zone: ${matchedZone.name}`,
      });
    }
  }

  const dateObj = new Date(timestamp);
  const istHour =
    localHour !== undefined && localHour !== null && Number.isFinite(Number(localHour))
      ? Number(localHour) % 24
      : getIstHour(dateObj);
  if (istHour >= 22 || istHour < 5) {
    score -= 10;
    riskFlags.push("LATE_NIGHT_MOVEMENT");
    factors.push({
      label: "Nighttime Movement",
      impact: -10,
      reason: `Active travel at ${String(istHour).padStart(2, "0")}:00 IST`,
    });
  }

  if (Number(speed) > 45) {
    score -= 15;
    riskFlags.push("ERRATIC_HIGH_VELOCITY");
    factors.push({
      label: "Abnormal Velocity",
      impact: -15,
      reason: `Speed ${Number(speed).toFixed(1)} m/s exceeds normal range`,
    });
  }

  if (recentPings.length > 0) {
    const prev = recentPings[0];
    if (prev?.location?.coordinates?.length === 2) {
      const distKm = turf.distance(
        turf.point(prev.location.coordinates),
        turf.point([Number(lng), Number(lat)]),
        { units: "kilometers" }
      );
      const dtHours = Math.max(
        (dateObj.getTime() - new Date(prev.timestamp).getTime()) / 3600000,
        1 / 3600
      );
      const impliedKmh = distKm / dtHours;
      if (impliedKmh > 180 && distKm > 2) {
        score -= 20;
        riskFlags.push("TELEPORT_OR_SPOOF_ANOMALY");
        factors.push({
          label: "Location Jump Anomaly",
          impact: -20,
          reason: `Implied jump of ${Math.round(distKm)} km detected`,
        });
      }
    }
  }

  if (factors.length === 0) {
    factors.push({
      label: "Normal Safe Corridor",
      impact: 0,
      reason: "No geofence or movement anomalies detected",
    });
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const recommendedAction =
    matchedZone?.riskLevel === "RESTRICTED" || score < 45
      ? "ESCALATE_POLICE"
      : riskFlags.length > 0 || score < 80
        ? "SOFT_CHECKIN"
        : "NONE";

  return { safetyScore: score, riskFlags, factors, recommendedAction };
}

async function evaluateLocationRisk({
  touristId,
  lat,
  lng,
  speed = 0,
  timestamp = new Date(),
  recentPings = [],
  riskZones = [],
  plannedRoute = [],
  localHour = null,
}) {
  const matchedZone = detectRiskZone(lat, lng, riskZones);
  const fallback = computeRuleBasedSafetyScore({
    lat,
    lng,
    speed,
    timestamp,
    matchedZone,
    recentPings,
    localHour,
  });

  let finalScore = fallback.safetyScore;
  let riskFlags = [...fallback.riskFlags];
  let factors = [...fallback.factors];
  let recommendedAction = fallback.recommendedAction;
  let anomalyDetected = riskFlags.length > 0;
  let mlAnomalyScore = null;
  let engineUsed = "rule-based-fallback";

  try {
    const formattedRecentPings = recentPings.slice(0, 15).map((p) => ({
      lat: p.location.coordinates[1],
      lng: p.location.coordinates[0],
      timestamp: new Date(p.timestamp).toISOString(),
    }));

    const formattedRoute = (plannedRoute || []).map((pt) =>
      Array.isArray(pt)
        ? { lat: Number(pt[0]), lng: Number(pt[1]) }
        : { lat: Number(pt.lat), lng: Number(pt.lng) }
    );

    const response = await fetch(`${config.aiEngineUrl}/v1/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        touristId,
        currentLocation: {
          lat: Number(lat),
          lng: Number(lng),
          speed: Number(speed),
          timestamp: new Date(timestamp).toISOString(),
        },
        recentPings: formattedRecentPings,
        plannedRoute: formattedRoute,
        zoneRisk: matchedZone ? matchedZone.riskLevel : "SAFE",
        localHour:
          localHour !== undefined && localHour !== null && Number.isFinite(Number(localHour))
            ? Number(localHour) % 24
            : getIstHour(timestamp),
      }),
      signal: AbortSignal.timeout(2000),
    });

    if (response.ok) {
      const aiResult = await response.json();
      if (typeof aiResult.safetyScore === "number") {
        finalScore = Math.max(0, Math.min(100, Math.round(aiResult.safetyScore)));
        if (matchedZone?.riskLevel === "RESTRICTED") {
          finalScore = Math.min(finalScore, 35);
        } else if (matchedZone?.riskLevel === "HIGH") {
          finalScore = Math.min(finalScore, 55);
        }

        if (Array.isArray(aiResult.anomalies)) {
          riskFlags = Array.from(new Set([...riskFlags, ...aiResult.anomalies]));
        }
        if (Array.isArray(aiResult.factors) && aiResult.factors.length > 0) {
          factors = aiResult.factors;
        }
        if (typeof aiResult.anomalyDetected === "boolean") {
          anomalyDetected = aiResult.anomalyDetected;
        }
        if (typeof aiResult.mlAnomalyScore === "number") {
          mlAnomalyScore = aiResult.mlAnomalyScore;
        }
        if (typeof aiResult.recommendedAction === "string") {
          recommendedAction = aiResult.recommendedAction;
        }
        engineUsed = "ai-engine";
      }
    }
  } catch {
    // AI Engine offline or timed out — clean deterministic fallback already computed
  }

  return {
    safetyScore: finalScore,
    anomalyDetected,
    mlAnomalyScore,
    riskFlags,
    factors,
    recommendedAction,
    matchedZone: matchedZone
      ? {
          id: matchedZone._id,
          name: matchedZone.name,
          riskLevel: matchedZone.riskLevel,
          safeExitCoords: matchedZone.safeExitCoords,
        }
      : null,
    engineUsed,
  };
}

module.exports = {
  detectRiskZone,
  computeRuleBasedSafetyScore,
  evaluateLocationRisk,
};
