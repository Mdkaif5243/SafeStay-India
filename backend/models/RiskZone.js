const mongoose = require("mongoose");

const riskZoneSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
    },
    riskLevel: {
      type: String,
      enum: ["HIGH", "RESTRICTED"],
      required: true,
    },
    geometry: {
      type: {
        type: String,
        enum: ["Polygon"],
        required: true,
        default: "Polygon",
      },
      coordinates: {
        type: [[[Number]]],
        required: true,
      },
    },
    safeExitCoords: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
      label: { type: String, default: "Nearest Police Aid Post" },
    },
  },
  { timestamps: true }
);

riskZoneSchema.index({ geometry: "2dsphere" });

module.exports = mongoose.model("RiskZone", riskZoneSchema);
