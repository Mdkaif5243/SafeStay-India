export const ROUTE_PRESETS = {
  shillong: {
    id: "shillong",
    label: "Shillong Heritage Loop (Ward's Lake — Police Bazaar)",
    plannedRoute: [
      { lat: 25.5788, lng: 91.8933 },
      { lat: 25.5750, lng: 91.8965 },
      { lat: 25.5705, lng: 91.8990 },
    ],
    normalPoint: { lat: 25.5752, lng: 91.8964, speed: 1.4 },
    deviatePoint: { lat: 25.5750, lng: 91.9060, speed: 2.3 },
    nightInactivityPoint: { lat: 25.5730, lng: 91.8980, speed: 0.0 },
  },
  cherrapunji: {
    id: "cherrapunji",
    label: "Cherrapunji Eco-Trail (Sohra Outpost)",
    plannedRoute: [
      { lat: 25.2986, lng: 91.7145 },
      { lat: 25.2950, lng: 91.7110 },
      { lat: 25.2910, lng: 91.7080 },
    ],
    riskZonePoint: {
      lat: 25.2800,
      lng: 91.6930,
      speed: 1.2,
      zoneLabel: "Cherrapunji Steep Cliff (HIGH)",
    },
  },
  kaziranga: {
    id: "kaziranga",
    label: "Kaziranga Kohora Range Perimeter",
    plannedRoute: [
      { lat: 26.5892, lng: 93.1404 },
      { lat: 26.5920, lng: 93.1450 },
      { lat: 26.5945, lng: 93.1500 },
    ],
    riskZonePoint: {
      lat: 26.5800,
      lng: 93.1750,
      speed: 1.0,
      zoneLabel: "Kaziranga Core Corridor (RESTRICTED)",
    },
  },
};

export const SAMPLE_TOURIST_PROFILES = [
  {
    name: "Elena Vance",
    passportOrId: "UK-9843210",
    nationality: "United Kingdom",
    emergencyContact: "+44-7700-900123",
    validDays: 14,
    routePreset: "shillong",
  },
  {
    name: "Kenji Takahashi",
    passportOrId: "JP-7721904",
    nationality: "Japan",
    emergencyContact: "+81-90-4412-8810",
    validDays: 21,
    routePreset: "cherrapunji",
  },
  {
    name: "Aarav Mehta",
    passportOrId: "IND-DL-449012",
    nationality: "India",
    emergencyContact: "+91-98110-44219",
    validDays: 7,
    routePreset: "kaziranga",
  },
];

export const DEMO_ACCOUNTS = [
  {
    label: "FRRO India (Gov)",
    role: "FRRO_ISSUER",
    email: "frro@safestay.gov.in",
    password: "Password@123",
    badge: "FRRO-IND-01",
    accent: "emerald",
  },
  {
    label: "Taj Heritage Hotel",
    role: "HOTEL_ISSUER",
    email: "concierge@tajheritage.in",
    password: "Password@123",
    badge: "HTL-TAJ-01",
    accent: "teal",
  },
  {
    label: "Police Officer",
    role: "OFFICER",
    email: "inspector.sharma@police.gov.in",
    password: "Password@123",
    badge: "POL-ML-104",
    accent: "sky",
  },
  {
    label: "Demo Tourist",
    role: "TOURIST",
    email: "tourist@demo.com",
    password: "Password@123",
    badge: "TST-DEMO-01",
    accent: "amber",
  },
];
