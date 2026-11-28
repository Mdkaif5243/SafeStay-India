from __future__ import annotations

import math
from pathlib import Path
from typing import Dict

import joblib
import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

ARTIFACT_DIR = Path(__file__).resolve().parent / "artifacts"
MODEL_PATH = ARTIFACT_DIR / "isolation_forest.joblib"

FEATURE_NAMES = [
    "route_deviation_m",
    "speed_mps",
    "stationary_minutes",
    "zone_risk_level",
    "is_nighttime",
]


def _generate_synthetic_training_data(seed: int = 42) -> np.ndarray:
    """
    Generate realistic synthetic tourist trajectory feature vectors:
    [route_deviation_m, speed_mps, stationary_minutes, zone_risk_level, is_nighttime]
    """
    rng = np.random.default_rng(seed)

    # Normal tourist trajectories (~1500 samples)
    n_normal = 1500
    norm_dev = np.clip(rng.exponential(scale=55.0, size=n_normal), 0.0, 320.0)
    norm_speed = np.clip(rng.normal(loc=2.8, scale=2.2, size=n_normal), 0.3, 16.0)
    norm_stat = np.clip(rng.exponential(scale=3.5, size=n_normal), 0.0, 14.0)
    norm_zone = rng.choice([0.0, 1.0], size=n_normal, p=[0.97, 0.03])
    norm_night = rng.choice([0.0, 1.0], size=n_normal, p=[0.88, 0.12])
    normal_X = np.column_stack([norm_dev, norm_speed, norm_stat, norm_zone, norm_night])

    # Anomalous trajectories (~180 samples)
    # 1) Route deviations (>500m)
    n_dev = 60
    anom_dev = np.column_stack([
        rng.uniform(550.0, 3500.0, size=n_dev),
        rng.uniform(0.5, 12.0, size=n_dev),
        rng.uniform(0.0, 15.0, size=n_dev),
        rng.choice([0.0, 1.0], size=n_dev, p=[0.7, 0.3]),
        rng.choice([0.0, 1.0], size=n_dev, p=[0.5, 0.5]),
    ])

    # 2) Prolonged remote / nighttime inactivity
    n_stat = 60
    anom_stat = np.column_stack([
        rng.uniform(120.0, 1200.0, size=n_stat),
        rng.uniform(0.0, 0.15, size=n_stat),
        rng.uniform(22.0, 120.0, size=n_stat),
        rng.choice([0.0, 1.0, 2.0], size=n_stat, p=[0.4, 0.4, 0.2]),
        rng.choice([0.0, 1.0], size=n_stat, p=[0.25, 0.75]),
    ])

    # 3) High-risk / restricted zone intrusion or erratic speed spikes
    n_zone = 60
    anom_zone = np.column_stack([
        rng.uniform(200.0, 2000.0, size=n_zone),
        rng.choice([0.2, 42.0], size=n_zone, p=[0.6, 0.4]) + rng.uniform(0.0, 15.0, size=n_zone),
        rng.uniform(0.0, 40.0, size=n_zone),
        rng.choice([1.0, 2.0], size=n_zone, p=[0.45, 0.55]),
        rng.choice([0.0, 1.0], size=n_zone, p=[0.4, 0.6]),
    ])

    return np.vstack([normal_X, anom_dev, anom_stat, anom_zone])


def train_and_save_model(model_path: Path = MODEL_PATH) -> Pipeline:
    X_train = _generate_synthetic_training_data(seed=42)
    pipeline = Pipeline(
        steps=[
            ("scaler", StandardScaler()),
            (
                "iforest",
                IsolationForest(
                    n_estimators=150,
                    contamination=0.11,
                    random_state=42,
                    n_jobs=1,
                ),
            ),
        ]
    )
    pipeline.fit(X_train)
    model_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(pipeline, model_path)
    return pipeline


def load_or_train_model(model_path: Path = MODEL_PATH) -> Pipeline:
    if model_path.exists():
        try:
            return joblib.load(model_path)
        except Exception:
            pass
    return train_and_save_model(model_path)


class TrajectoryAnomalyModel:
    def __init__(self, model_path: Path = MODEL_PATH) -> None:
        self.model_path = model_path
        self.pipeline: Pipeline = load_or_train_model(model_path)

    def predict(
        self,
        route_deviation_m: float,
        speed_mps: float,
        stationary_minutes: float,
        zone_risk_level: int,
        is_nighttime: int,
    ) -> Dict[str, float | bool]:
        features = np.array(
            [
                [
                    float(route_deviation_m),
                    float(speed_mps),
                    float(stationary_minutes),
                    float(zone_risk_level),
                    float(is_nighttime),
                ]
            ],
            dtype=np.float64,
        )

        # predict: 1 = inlier (normal), -1 = outlier (anomalous)
        label = int(self.pipeline.predict(features)[0])
        # decision_function: >0 normal, <0 anomalous
        decision = float(self.pipeline.decision_function(features)[0])
        # Smoothly normalize into [0.0, 1.0] where higher = more anomalous
        anomaly_prob = 1.0 / (1.0 + math.exp(6.0 * decision))

        return {
            "ml_is_outlier": label == -1,
            "ml_decision_score": round(decision, 4),
            "ml_anomaly_score": round(anomaly_prob, 4),
        }
