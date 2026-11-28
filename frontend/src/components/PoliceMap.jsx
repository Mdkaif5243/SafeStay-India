import { useEffect, useRef } from "react";
import L from "../utils/leafletSetup";
import "leaflet.heat";

// Baseline North-East tourist cluster points so leaflet.heat density is immediately visible during demos
const DEMO_HEATMAP_POINTS = [
  [25.5788, 91.8933, 0.85], // Shillong Police Bazaar
  [25.5765, 91.8950, 0.75],
  [25.5750, 91.8965, 0.9], // Ward's Lake
  [25.5705, 91.8990, 0.6],
  [25.5740, 91.8910, 0.55],
  [25.2986, 91.7145, 0.8], // Cherrapunji / Sohra
  [25.2840, 91.7010, 0.7],
  [26.5892, 93.1404, 0.85], // Kaziranga Kohora Range
  [26.5840, 93.1520, 0.65],
];

export default function PoliceMap({
  zones = [],
  liveTourists = {},
  incidents = [],
  showHeatmap = true,
  focusCoords = null,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layersRef = useRef({
    zones: null,
    heat: null,
    tourists: null,
    incidents: null,
  });

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [25.5752, 91.8964],
      zoom: 11,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    layersRef.current.zones = L.layerGroup().addTo(map);
    layersRef.current.tourists = L.layerGroup().addTo(map);
    layersRef.current.incidents = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // RiskZones layer
  useEffect(() => {
    const group = layersRef.current.zones;
    if (!group) return;
    group.clearLayers();

    for (const zone of zones) {
      if (!zone?.geometry?.coordinates?.[0]) continue;
      const latLngs = zone.geometry.coordinates[0].map(([lng, lat]) => [lat, lng]);
      const isRestricted = zone.riskLevel === "RESTRICTED";
      const color = isRestricted ? "#f43f5e" : "#f59e0b";

      const poly = L.polygon(latLngs, {
        color,
        weight: 2,
        fillColor: color,
        fillOpacity: isRestricted ? 0.3 : 0.2,
      });

      poly.bindPopup(
        `<strong>${zone.name}</strong><br/>Risk Level: <b>${zone.riskLevel}</b>${
          zone.safeExitCoords
            ? `<br/>Safe Exit: ${zone.safeExitCoords.label}`
            : ""
        }`
      );
      poly.addTo(group);
    }
  }, [zones]);

  // leaflet.heat density layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (layersRef.current.heat) {
      map.removeLayer(layersRef.current.heat);
      layersRef.current.heat = null;
    }

    if (!showHeatmap || typeof L.heatLayer !== "function") return;

    const livePoints = Object.values(liveTourists).map((t) => [
      t.lat,
      t.lng,
      t.safetyScore < 50 ? 1.0 : 0.7,
    ]);
    const incidentPoints = incidents.map((inc) => [
      inc.coordinates?.lat,
      inc.coordinates?.lng,
      inc.status === "ACTIVE" ? 1.0 : 0.5,
    ]).filter(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng));

    const allHeatPoints = [...DEMO_HEATMAP_POINTS, ...livePoints, ...incidentPoints];

    const heatLayer = L.heatLayer(allHeatPoints, {
      radius: 26,
      blur: 18,
      maxZoom: 15,
      gradient: {
        0.25: "#38bdf8",
        0.55: "#10b981",
        0.75: "#f59e0b",
        1.0: "#f43f5e",
      },
    });
    heatLayer.addTo(map);
    layersRef.current.heat = heatLayer;
  }, [showHeatmap, liveTourists, incidents]);

  // Live tourist markers
  useEffect(() => {
    const group = layersRef.current.tourists;
    if (!group) return;
    group.clearLayers();

    for (const t of Object.values(liveTourists)) {
      if (!Number.isFinite(t.lat) || !Number.isFinite(t.lng)) continue;
      const color =
        t.safetyScore >= 80 ? "#10b981" : t.safetyScore >= 50 ? "#f59e0b" : "#f43f5e";

      L.circleMarker([t.lat, t.lng], {
        radius: 8,
        color: "#ffffff",
        weight: 2,
        fillColor: color,
        fillOpacity: 1,
      })
        .bindPopup(
          `<b>Tourist: ${t.credentialId || t.touristId}</b><br/>Safety Score: <b>${t.safetyScore}/100</b><br/>Coords: ${t.lat.toFixed(4)}, ${t.lng.toFixed(4)}`
        )
        .addTo(group);
    }
  }, [liveTourists]);

  // Incident / SOS markers
  useEffect(() => {
    const group = layersRef.current.incidents;
    if (!group) return;
    group.clearLayers();

    for (const inc of incidents) {
      const lat = inc.coordinates?.lat;
      const lng = inc.coordinates?.lng;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

      const isActive = inc.status === "ACTIVE";
      const color = isActive ? "#f43f5e" : "#64748b";

      if (isActive) {
        L.circle([lat, lng], {
          radius: 350,
          color: "#f43f5e",
          weight: 1.5,
          fillColor: "#f43f5e",
          fillOpacity: 0.18,
        }).addTo(group);
      }

      L.circleMarker([lat, lng], {
        radius: isActive ? 10 : 6,
        color: "#ffffff",
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95,
      })
        .bindPopup(
          `<b>${inc.type} (${inc.incidentId})</b><br/>Status: <b>${inc.status}</b><br/>Tourist: ${inc.touristDetails?.name || "Unknown"}<br/>${lat.toFixed(4)}, ${lng.toFixed(4)}`
        )
        .addTo(group);
    }
  }, [incidents]);

  // Focus map when officer clicks "Locate on Map"
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusCoords) return;
    if (Number.isFinite(focusCoords.lat) && Number.isFinite(focusCoords.lng)) {
      map.flyTo([focusCoords.lat, focusCoords.lng], 14, { duration: 0.7 });
    }
  }, [focusCoords]);

  return (
    <div
      ref={containerRef}
      className="h-80 w-full overflow-hidden rounded-xl border border-slate-800 sm:h-96"
    />
  );
}
