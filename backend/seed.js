const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const config = require("./config/env");
const { connectDB } = require("./config/db");
const { User } = require("./models/User");
const Credential = require("./models/Credential");
const RiskZone = require("./models/RiskZone");
const LocationPing = require("./models/LocationPing");
const Incident = require("./models/Incident");
const ScanAudit = require("./models/ScanAudit");

const DEMO_PASSWORD = "Password@123";

const SEED_USERS = [
  {
    role: "FRRO_ISSUER",
    email: "frro@safestay.gov.in",
    badgeId: "FRRO-IND-01",
    name: "FRRO India Officer (Delhi Airport)",
    issuerAddress: config.contract.accounts?.frro,
    issuerLabel: "FRRO India (Gov)",
  },
  {
    role: "HOTEL_ISSUER",
    email: "concierge@tajheritage.in",
    badgeId: "HTL-TAJ-01",
    name: "Taj Heritage Hotel Concierge",
    issuerAddress: config.contract.accounts?.hotel,
    issuerLabel: "Taj Heritage Hotel (Verified Issuer)",
  },
  {
    role: "OFFICER",
    email: "inspector.sharma@police.gov.in",
    badgeId: "POL-ML-104",
    name: "Inspector R. Sharma (Tourist Police)",
  },
  {
    role: "TOURIST",
    email: "tourist@demo.com",
    badgeId: "TST-DEMO-01",
    name: "Aarav Mehta (Demo Tourist)",
  },
];

const SEED_ZONES = [
  {
    name: "Cherrapunji Steep Cliff & Monsoon Landslide Zone",
    description:
      "Slippery limestone gorge and fog-prone cliff edge near Nohkalikai Falls; restricted after dusk.",
    riskLevel: "HIGH",
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [91.682, 25.272],
          [91.705, 25.272],
          [91.705, 25.288],
          [91.682, 25.288],
          [91.682, 25.272],
        ],
      ],
    },
    safeExitCoords: {
      lat: 25.2986,
      lng: 91.7145,
      label: "Sohra Tourist Police Outpost",
    },
  },
  {
    name: "Kaziranga Core Floodplain & Rhino Corridor",
    description:
      "Protected wildlife buffer and seasonal Brahmaputra flood zone. Unauthorized entry strictly prohibited.",
    riskLevel: "RESTRICTED",
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [93.155, 26.565],
          [93.195, 26.565],
          [93.195, 26.595],
          [93.155, 26.595],
          [93.155, 26.565],
        ],
      ],
    },
    safeExitCoords: {
      lat: 26.5892,
      lng: 93.1404,
      label: "Kohora Range Forest Checkpost",
    },
  },
  {
    name: "Shillong-Mawphlang Deep Ravine & Zero-Network Pocket",
    description:
      "Steep unlit gorge trail with weak cellular coverage beyond Mawphlang ridge.",
    riskLevel: "HIGH",
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [91.735, 25.435],
          [91.762, 25.435],
          [91.762, 25.455],
          [91.735, 25.455],
          [91.735, 25.435],
        ],
      ],
    },
    safeExitCoords: {
      lat: 25.4488,
      lng: 91.7292,
      label: "Mawphlang Village Aid Station",
    },
  },
];

async function runSeed() {
  await connectDB();
  await Promise.all([
    User.init(),
    Credential.init(),
    RiskZone.init(),
    LocationPing.init(),
    Incident.init(),
    ScanAudit.init(),
  ]);
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  for (const userSpec of SEED_USERS) {
    await User.findOneAndUpdate(
      { email: userSpec.email },
      { ...userSpec, passwordHash },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }

  for (const zone of SEED_ZONES) {
    await RiskZone.findOneAndUpdate(
      { name: zone.name },
      zone,
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }

  console.log(`[Seed] Upserted ${SEED_USERS.length} RBAC users (password: ${DEMO_PASSWORD})`);
  console.log(`[Seed] Upserted ${SEED_ZONES.length} GeoJSON RiskZones`);
}

if (require.main === module) {
  runSeed()
    .then(async () => {
      await mongoose.disconnect();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error("[Seed] Failed:", err);
      await mongoose.disconnect().catch(() => {});
      process.exit(1);
    });
}

module.exports = { runSeed, SEED_USERS, SEED_ZONES, DEMO_PASSWORD };
