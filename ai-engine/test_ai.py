from datetime import datetime, timedelta, timezone
import unittest

from main import AnalyzeRequest, analyze, get_model, health

# Shillong Police Bazaar -> Ward's Lake -> Lady Hydari Park planned route
SHILLONG_ROUTE = [
    {"lat": 25.5788, "lng": 91.8933},
    {"lat": 25.5750, "lng": 91.8965},
    {"lat": 25.5705, "lng": 91.8990},
]


class TestSafeStayAIEngine(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        get_model()

    def test_01_health_endpoint_and_model_ready(self) -> None:
        body = health()
        self.assertEqual(body["status"], "ok")
        self.assertTrue(body["modelReady"])
        self.assertTrue(body["artifactPath"].endswith("isolation_forest.joblib"))

    def test_02_normal_shillong_walk(self) -> None:
        now = datetime(2026, 11, 28, 9, 0, 0, tzinfo=timezone.utc)  # 14:30 IST (daytime)
        req = AnalyzeRequest.model_validate(
            {
                "touristId": "TST-SHILLONG-01",
                "currentLocation": {
                    "lat": 25.5752,
                    "lng": 91.8964,
                    "speed": 1.4,
                    "timestamp": now.isoformat(),
                },
                "recentPings": [
                    {
                        "lat": 25.5762,
                        "lng": 91.8955,
                        "timestamp": (now - timedelta(minutes=3)).isoformat(),
                    },
                    {
                        "lat": 25.5775,
                        "lng": 91.8944,
                        "timestamp": (now - timedelta(minutes=6)).isoformat(),
                    },
                ],
                "plannedRoute": SHILLONG_ROUTE,
                "zoneRisk": "SAFE",
                "localHour": 14,
            }
        )
        body = analyze(req).model_dump()
        self.assertGreaterEqual(body["safetyScore"], 85)
        self.assertFalse(body["anomalyDetected"])
        self.assertEqual(body["recommendedAction"], "NONE")
        self.assertTrue(len(body["factors"]) >= 1)

    def test_03_route_deviation_over_500m(self) -> None:
        now = datetime(2026, 11, 28, 10, 0, 0, tzinfo=timezone.utc)  # 15:30 IST
        # ~950m east off the Shillong planned corridor
        req = AnalyzeRequest.model_validate(
            {
                "touristId": "TST-SHILLONG-02",
                "currentLocation": {
                    "lat": 25.5750,
                    "lng": 91.9060,
                    "speed": 2.2,
                    "timestamp": now.isoformat(),
                },
                "recentPings": [
                    {
                        "lat": 25.5750,
                        "lng": 91.9010,
                        "timestamp": (now - timedelta(minutes=5)).isoformat(),
                    }
                ],
                "plannedRoute": SHILLONG_ROUTE,
                "zoneRisk": "SAFE",
                "localHour": 15,
            }
        )
        body = analyze(req).model_dump()
        self.assertTrue(body["anomalyDetected"])
        self.assertIn("ROUTE_DEVIATION", body["anomalies"])
        self.assertGreater(body["metrics"]["routeDeviationMeters"], 500.0)
        self.assertIn(body["recommendedAction"], ("SOFT_CHECKIN", "ESCALATE_POLICE"))
        self.assertTrue(any("Deviation" in f["label"] for f in body["factors"]))

    def test_04_prolonged_nighttime_inactivity(self) -> None:
        now = datetime(2026, 11, 28, 18, 0, 0, tzinfo=timezone.utc)  # 23:30 IST
        # < 5m movement over 30 minutes at 23:30 IST
        req = AnalyzeRequest.model_validate(
            {
                "touristId": "TST-SHILLONG-03",
                "currentLocation": {
                    "lat": 25.5730,
                    "lng": 91.8980,
                    "speed": 0.0,
                    "timestamp": now.isoformat(),
                },
                "recentPings": [
                    {
                        "lat": 25.57302,
                        "lng": 91.89802,
                        "timestamp": (now - timedelta(minutes=10)).isoformat(),
                    },
                    {
                        "lat": 25.57301,
                        "lng": 91.89801,
                        "timestamp": (now - timedelta(minutes=20)).isoformat(),
                    },
                    {
                        "lat": 25.57303,
                        "lng": 91.89799,
                        "timestamp": (now - timedelta(minutes=30)).isoformat(),
                    },
                ],
                "plannedRoute": SHILLONG_ROUTE,
                "zoneRisk": "SAFE",
                "localHour": 23,
            }
        )
        body = analyze(req).model_dump()
        self.assertTrue(body["anomalyDetected"])
        self.assertIn("PROLONGED_INACTIVITY", body["anomalies"])
        self.assertGreaterEqual(body["metrics"]["stationaryMinutes"], 20.0)
        self.assertEqual(body["recommendedAction"], "ESCALATE_POLICE")

    def test_05_kaziranga_cherrapunji_high_risk_zone_entry(self) -> None:
        now = datetime(2026, 11, 28, 17, 30, 0, tzinfo=timezone.utc)  # 23:00 IST
        req = AnalyzeRequest.model_validate(
            {
                "touristId": "TST-KAZIRANGA-04",
                "currentLocation": {
                    "lat": 26.5800,
                    "lng": 93.1750,
                    "speed": 1.1,
                    "timestamp": now.isoformat(),
                },
                "recentPings": [
                    {
                        "lat": 26.5780,
                        "lng": 93.1730,
                        "timestamp": (now - timedelta(minutes=4)).isoformat(),
                    }
                ],
                "plannedRoute": [
                    {"lat": 26.5892, "lng": 93.1404},
                    {"lat": 26.5920, "lng": 93.1450},
                ],
                "zoneRisk": "RESTRICTED",
                "localHour": 23,
            }
        )
        body = analyze(req).model_dump()
        self.assertTrue(body["anomalyDetected"])
        self.assertIn("RESTRICTED_ZONE_ENTRY", body["anomalies"])
        self.assertLessEqual(body["safetyScore"], 40)
        self.assertEqual(body["recommendedAction"], "ESCALATE_POLICE")
        self.assertTrue(any(f["impact"] < 0 for f in body["factors"]))


if __name__ == "__main__":
    unittest.main(verbosity=2)
