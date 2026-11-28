import { useEffect, useRef } from "react";
import L from "leaflet";

export default function TouristMap({
  position = { lat: 25.5752, lng: 91.8964 },
  plannedRoute = [],
  zones = [],
  safetyScore = 95,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layersRef = useRef({
    zones: null,
    route: null,
    marker: null,
  });

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [position.lat, position.lng],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    layersRef.current.zones = L.layerGroup().addTo(map);
    layersRef.current.route = L.layerGroup().addTo(map);
    layersRef.current.marker = L.layerGroup().addTo(map);

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Render MongoDB GeoJSON RiskZones
  useEffect(() => {
    const group = layersRef.current.zones;
    if (!group) return;
    group.clearLayers();

    for (const zone of zones) {
      if (!zone?.geometry?.coordinates?.[0]) continue;
      // GeoJSON is [lng, lat]; Leaflet expects [lat, lng]
      const latLngs = zone.geometry.coordinates[0].map(([lng, lat]) => [lat, lng]);
      const isRestricted = zone.riskLevel === "RESTRICTED";
      const color = isRestricted ? "#f43f5e" : "#f59e0b";

      const poly = L.polygon(latLngs, {
        color,
        weight: 2,
        fillColor: color,
        fillOpacity: isRestricted ? 0.28 : 0.2,
      });

      const exitInfo = zone.safeExitCoords
        ? `<br/><span style="color:#34d399">Safe Exit: ${zone.safeExitCoords.label} (${zone.safeExitCoords.lat.toFixed(4)}, ${zone.safeExitCoords.lng.toFixed(4)})</span>`
        : "";

      poly.bindPopup(
        `<strong>${zone.name}</strong><br/>Risk: <b>${zone.riskLevel}</b>${exitInfo}`
      );
      poly.addTo(group);
    }
  }, [zones]);

  // Render planned route polyline
  useEffect(() => {
    const group = layersRef.current.route;
    if (!group) return;
    group.clearLayers();

    if (plannedRoute.length >= 2) {
      const latLngs = plannedRoute.map((pt) => [pt.lat, pt.lng]);
      L.polyline(latLngs, {
        color: "#10b981",
        weight: 4,
        dashArray: "8, 6",
        opacity: 0.9,
      }).addTo(group);
    }
  }, [plannedRoute]);

  // Render tourist marker & fly to latest position
  useEffect(() => {
    const map = mapRef.current;
    const group = layersRef.current.marker;
    if (!map || !group || !position) return;

    group.clearLayers();
    const markerColor =
      safetyScore >= 80 ? "#10b981" : safetyScore >= 50 ? "#f59e0b" : "#f43f5e";

    L.circle([position.lat, position.lng], {
      radius: 120,
      color: markerColor,
      weight: 1,
      fillColor: markerColor,
      fillOpacity: 0.16,
    }).addTo(group);

    L.circleMarker([position.lat, position.lng], {
      radius: 8,
      color: "#ffffff",
      weight: 2,
      fillColor: markerColor,
      fillOpacity: 1,
    })
      .bindPopup(
        `<b>Live Tourist Position</b><br/>Lat: ${position.lat.toFixed(4)}, Lng: ${position.lng.toFixed(4)}<br/>Safety Score: <b>${safetyScore}/100</b>`
      )
      .addTo(group);

    map.flyTo([position.lat, position.lng], 13, { duration: 0.6 });
  }, [position, safetyScore]);

  return (
    <div
      ref={containerRef}
      className="h-72 w-full overflow-hidden rounded-xl border border-slate-800 sm:h-80"
    />
  );
}
