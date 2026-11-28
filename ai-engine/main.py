from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional, Tuple, Union

from fastapi import FastAPI
from pydantic import BaseModel, Field

from detector import analyze_trajectory
from model import TrajectoryAnomalyModel


class LocationPoint(BaseModel):
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)
    speed: Optional[float] = 0.0
    timestamp: Optional[str] = None


class AnalyzeRequest(BaseModel):
    touristId: str
    currentLocation: LocationPoint
    recentPings: List[LocationPoint] = Field(default_factory=list)
    plannedRoute: List[Union[LocationPoint, List[float], Tuple[float, float]]] = Field(
        default_factory=list
    )
    zoneRisk: Optional[str] = "SAFE"
    localHour: Optional[int] = Field(default=None, ge=0, le=23)


class FactorItem(BaseModel):
    label: str
    impact: int
    reason: str


class AnalyzeResponse(BaseModel):
    safetyScore: int
    anomalyDetected: bool
    mlAnomalyScore: float
    anomalies: List[str]
    factors: List[FactorItem]
    recommendedAction: str
    metrics: Dict[str, Any]


model_holder: Dict[str, TrajectoryAnomalyModel] = {}


def get_model() -> TrajectoryAnomalyModel:
    if "instance" not in model_holder:
        model_holder["instance"] = TrajectoryAnomalyModel()
    return model_holder["instance"]


@asynccontextmanager
async def lifespan(_app: FastAPI):
    get_model()
    yield


app = FastAPI(
    title="SafeStay India AI Anomaly & Safety Score Engine",
    version="1.0.0",
    lifespan=lifespan,
)


def _normalize_planned_route(
    raw_route: List[Union[LocationPoint, List[float], Tuple[float, float]]],
) -> List[Tuple[float, float]]:
    normalized: List[Tuple[float, float]] = []
    for pt in raw_route:
        if isinstance(pt, LocationPoint):
            normalized.append((float(pt.lat), float(pt.lng)))
        elif isinstance(pt, (list, tuple)) and len(pt) >= 2:
            normalized.append((float(pt[0]), float(pt[1])))
    return normalized


@app.get("/health")
def health() -> Dict[str, Any]:
    model = get_model()
    return {
        "status": "ok",
        "service": "safestay-india-ai-engine",
        "modelReady": model.pipeline is not None,
        "artifactPath": str(model.model_path),
    }


@app.post("/v1/analyze", response_model=AnalyzeResponse)
def analyze(payload: AnalyzeRequest) -> AnalyzeResponse:
    model = get_model()
    result = analyze_trajectory(
        model,
        tourist_id=payload.touristId,
        current_location=payload.currentLocation.model_dump(),
        recent_pings=[p.model_dump() for p in payload.recentPings],
        planned_route=_normalize_planned_route(payload.plannedRoute),
        zone_risk=payload.zoneRisk,
        local_hour=payload.localHour,
    )
    return AnalyzeResponse(**result)
