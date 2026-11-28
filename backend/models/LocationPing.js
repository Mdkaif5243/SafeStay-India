const mongoose = require("mongoose");

const SEVEN_DAYS_SECONDS = 7 * 24 * 60 * 60;

const locationPingSchema = new mongoose.Schema({
  touristId: {
    type: String,
    required: true,
    index: true,
  },
  credentialId: {
    type: String,
    index: true,
  },
  location: {
    type: {
      type: String,
      enum: ["Point"],
      required: true,
      default: "Point",
    },
    coordinates: {
      type: [Number], // [lng, lat]
      required: true,
    },
  },
  safetyScore: {
    type: Number,
    required: true,
    min: 0,
    max: 100,
  },
  riskFlags: {
    type: [String],
    default: [],
  },
  inRiskZone: {
    name: { type: String, default: null },
    riskLevel: { type: String, default: null },
  },
  timestamp: {
    type: Date,
    default: Date.now,
    required: true,
  },
});

locationPingSchema.index({ location: "2dsphere" });
locationPingSchema.index({ timestamp: 1 }, { expireAfterSeconds: SEVEN_DAYS_SECONDS });

module.exports = mongoose.model("LocationPing", locationPingSchema);
