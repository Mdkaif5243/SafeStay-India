from __future__ import annotations

import math
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from shapely.geometry import LineString, Point

from model import TrajectoryAnomalyModel

METERS_PER_DEG_LAT = 111320.0
ROUTE_DEVIATION_THRESHOLD_M = 500.0
INACTIVITY_DISTANCE_THRESHOLD_M = 15.0
INACTIVITY_DURATION_THRESHOLD_MIN = 20.0

ZONE_RISK_MAP = {
    "SAFE": 0,
    "LOW": 0,
    "NONE": 0,
    "HIGH": 1,
    "RESTRICTED": 2,
}


def _to_local_meters(lat: float, lng: float, ref_lat: float) -> Tuple[float, float]:
    meters_per_deg_lng = METERS_PER_DEG_LAT * max(0.1, math.cos(math.radians(ref_lat)))
    return lng * meters_per_deg_lng, lat * METERS_PER_DEG_LAT


def _parse_iso_timestamp(ts: Optional[str]) -> Optional[datetime]:
    if not ts:
        return None
    try:
        normalized = ts.replace("Z", "+00:00")
        dt = datetime.fromisoformat(normalized)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except ValueError:
        return None


def _derive_ist_hour(ts: Optional[str], explicit_hour: Optional[int]) -> int:
    if explicit_hour is not None:
        return int(explicit_hour) % 24
    dt = _parse_iso_timestamp(ts) or datetime.now(timezone.utc)
    total_minutes = dt.utctimetuple().tm_hour * 60 + dt.utctimetuple().tm_min + 330
    return (total_minutes // 60) % 24


def compute_route_deviation_meters(
    current_lat: float,
    current_lng: float,
    planned_route: List[Tuple[float, float]],
) -> float:
    if not planned_route:
        return 0.0

    ref_lat = current_lat
    cur_pt = Point(_to_local_meters(current_lat, current_lng, ref_lat))

    if len(planned_route) == 1:
        p_lat, p_lng = planned_route[0]
        target_pt = Point(_to_local_meters(p_lat, p_lng, ref_lat))
        return round(float(cur_pt.distance(target_pt)), 2)

    line_pts = [_to_local_meters(lat, lng, ref_lat) for lat, lng in planned_route]
    corridor = LineString(line_pts)
    return round(float(corridor.distance(cur_pt)), 2)


def compute_stationary_duration_minutes(
    current_lat: float,
    current_lng: float,
    current_ts: Optional[str],
    recent_pings: List[Dict[str, Any]],
) -> Tuple[float, float]:
    """
    Walk backward from current location through recent pings while all points stay
    within 15m of current location using Shapely Point.distance.
    Returns (stationary_minutes, max_displacement_meters).
    """
    if not recent_pings:
        return 0.0, 0.0

    ref_lat = current_lat
    cur_pt = Point(_to_local_meters(current_lat, current_lng, ref_lat))
    cur_dt = _parse_iso_timestamp(current_ts) or datetime.now(timezone.utc)

    # Sort newest-first so we walk backward chronologically
    parsed_pings: List[Tuple[datetime, float, float]] = []
    for p in recent_pings:
        p_dt = _parse_iso_timestamp(p.get("timestamp"))
        if p_dt is not None:
            parsed_pings.append((p_dt, float(p["lat"]), float(p["lng"])))
    parsed_pings.sort(key=lambda item: item[0], reverse=True)

    earliest_stationary_dt = cur_dt
    max_disp = 0.0

    for p_dt, p_lat, p_lng in parsed_pings:
        p_pt = Point(_to_local_meters(p_lat, p_lng, ref_lat))
        dist_m = float(cur_pt.distance(p_pt))
        if dist_m < INACTIVITY_DISTANCE_THRESHOLD_M:
            earliest_stationary_dt = min(earliest_stationary_dt, p_dt)
            max_disp = max(max_disp, dist_m)
        else:
            break

    elapsed_min = max(0.0, (cur_dt - earliest_stationary_dt).total_seconds() / 60.0)
    return round(elapsed_min, 2), round(max_disp, 2)


def analyze_trajectory(
    model: TrajectoryAnomalyModel,
    *,
    tourist_id: str,
    current_location: Dict[str, Any],
    recent_pings: List[Dict[str, Any]],
    planned_route: List[Tuple[float, float]],
    zone_risk: Optional[str] = "SAFE",
    local_hour: Optional[int] = None,
) -> Dict[str, Any]:
    cur_lat = float(current_location["lat"])
    cur_lng = float(current_location["lng"])
    speed_mps = float(current_location.get("speed") or 0.0)
    cur_ts = current_location.get("timestamp")

    zone_key = str(zone_risk or "SAFE").upper()
    zone_risk_num = ZONE_RISK_MAP.get(zone_key, 0)

    ist_hour = _derive_ist_hour(cur_ts, local_hour)
    is_nighttime = 1 if (ist_hour >= 22 or ist_hour < 5) else 0

    route_deviation_m = compute_route_deviation_meters(cur_lat, cur_lng, planned_route)
    stationary_minutes, cluster_disp_m = compute_stationary_duration_minutes(
        cur_lat, cur_lng, cur_ts, recent_pings
    )

    ml_out = model.predict(
        route_deviation_m=route_deviation_m,
        speed_mps=speed_mps,
        stationary_minutes=stationary_minutes,
        zone_risk_level=zone_risk_num,
        is_nighttime=is_nighttime,
    )

    anomalies: List[str] = []
    factors: List[Dict[str, Any]] = []
    score = 100

    # 1. Zone risk impact
    if zone_risk_num == 2:
        score -= 50
        anomalies.append("RESTRICTED_ZONE_ENTRY")
        factors.append({
            "label": "Restricted Zone Entry",
            "impact": -50,
            "reason": "Entered a RESTRICTED wildlife/hazard geofenced perimeter.",
        })
    elif zone_risk_num == 1:
        score -= 30
        anomalies.append("HIGH_RISK_ZONE_ENTRY")
        factors.append({
            "label": "High-Risk Zone Entry",
            "impact": -30,
            "reason": "Entered a HIGH-risk terrain/landslide geofenced zone.",
        })

    # 2. Route deviation impact (Shapely corridor distance > 500m)
    has_route_deviation = route_deviation_m > ROUTE_DEVIATION_THRESHOLD_M
    if route_deviation_m > 1000.0:
        score -= 25
        anomalies.append("ROUTE_DEVIATION")
        factors.append({
            "label": "Severe Route Deviation",
            "impact": -25,
            "reason": f"Moved {int(route_deviation_m)}m off the planned corridor (>500m threshold).",
        })
    elif has_route_deviation:
        score -= 18
        anomalies.append("ROUTE_DEVIATION")
        factors.append({
            "label": "Route Deviation",
            "impact": -18,
            "reason": f"Moved {int(route_deviation_m)}m off the planned corridor (>500m threshold).",
        })

    # 3. Prolonged inactivity (< 15m over >= 20 mins outside safe corridor / nighttime)
    has_prolonged_inactivity = False
    if stationary_minutes >= INACTIVITY_DURATION_THRESHOLD_MIN and cluster_disp_m < INACTIVITY_DISTANCE_THRESHOLD_M:
        outside_safe_corridor = zone_risk_num > 0 or route_deviation_m > 150.0 or is_nighttime == 1
        if outside_safe_corridor:
            has_prolonged_inactivity = True
            anomalies.append("PROLONGED_INACTIVITY")
            penalty = -30 if is_nighttime == 1 else -22
            factors.append({
                "label": "Prolonged Inactivity",
                "impact": penalty,
                "reason": (
                    f"Stationary (<15m) for {int(stationary_minutes)} mins "
                    + ("during nighttime (22:00-05:00)" if is_nighttime else "outside safe corridor")
                    + "."
                ),
            })

    # 4. Nighttime risk factor
    if is_nighttime == 1:
        if zone_risk_num > 0 or has_route_deviation or has_prolonged_inactivity:
            score -= 12
            anomalies.append("NIGHTTIME_RISK_EXPOSURE")
            factors.append({
                "label": "Nighttime Exposure",
                "impact": -12,
                "reason": f"Active risk detected during late-night hours ({ist_hour:02d}:00 IST).",
            })
        else:
            score -= 5
            factors.append({
                "label": "Late-Night Travel",
                "impact": -5,
                "reason": f"Traveling during nighttime hours ({ist_hour:02d}:00 IST).",
            })

    # 5. Speed anomaly
    if speed_mps > 40.0:
        score -= 15
        anomalies.append("ERRATIC_HIGH_VELOCITY")
        factors.append({
            "label": "Abnormal Velocity Spike",
            "impact": -15,
            "reason": f"Recorded speed {speed_mps:.1f} m/s exceeds expected tourist travel profile.",
        })

    # 6. IsolationForest ML trajectory outlier
    if ml_out["ml_is_outlier"]:
        ml_penalty = -15 if ml_out["ml_anomaly_score"] >= 0.75 else -12
        score += ml_penalty
        anomalies.append("ML_TRAJECTORY_OUTLIER")
        factors.append({
            "label": "IsolationForest ML Outlier",
            "impact": ml_penalty,
            "reason": f"Unsupervised ML model flagged trajectory outlier (anomaly score {ml_out['ml_anomaly_score']:.2f}).",
        })

    if not factors:
        factors.append({
            "label": "Normal Safe Corridor",
            "impact": 0,
            "reason": "On planned route, normal pace, and inside safe zone.",
        })

    safety_score = max(0, min(100, int(round(score))))
    anomaly_detected = len(anomalies) > 0

    # 2-Step Escalation Logic
    should_escalate_police = (
        zone_risk_num == 2
        or (zone_risk_num == 1 and (has_route_deviation or has_prolonged_inactivity or bool(ml_out["ml_is_outlier"])))
        or (has_prolonged_inactivity and is_nighttime == 1)
        or safety_score < 45
    )

    if should_escalate_police:
        recommended_action = "ESCALATE_POLICE"
    elif anomaly_detected or safety_score < 80:
        recommended_action = "SOFT_CHECKIN"
    else:
        recommended_action = "NONE"

    return {
        "safetyScore": safety_score,
        "anomalyDetected": anomaly_detected,
        "mlAnomalyScore": ml_out["ml_anomaly_score"],
        "anomalies": anomalies,
        "factors": factors,
        "recommendedAction": recommended_action,
        "metrics": {
            "touristId": tourist_id,
            "routeDeviationMeters": route_deviation_m,
            "stationaryMinutes": stationary_minutes,
            "zoneRiskLevel": zone_risk_num,
            "isNighttime": bool(is_nighttime),
            "localHour": ist_hour,
            "mlDecisionScore": ml_out["ml_decision_score"],
        },
    }
