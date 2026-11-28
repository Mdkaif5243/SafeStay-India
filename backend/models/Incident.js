const mongoose = require("mongoose");

const incidentSchema = new mongoose.Schema(
  {
    incidentId: {
      type: String,
      unique: true,
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ["SOS", "GEOFENCE", "ANOMALY"],
      required: true,
    },
    status: {
      type: String,
      enum: ["ACTIVE", "RESOLVED", "CANCELLED"],
      default: "ACTIVE",
      index: true,
    },
    coordinates: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
    },
    location: {
      type: {
        type: String,
        enum: ["Point"],
        default: "Point",
      },
      coordinates: {
        type: [Number], // [lng, lat]
      },
    },
    touristDetails: {
      touristId: { type: String },
      credentialId: { type: String },
      name: { type: String },
      nationality: { type: String },
      emergencyContact: { type: String },
      txHash: { type: String },
      credentialHash: { type: String },
      issuerName: { type: String },
    },
    safetyScore: {
      type: Number,
      min: 0,
      max: 100,
    },
    notes: {
      type: String,
      default: "",
    },
    resolvedAt: Date,
    cancelledAt: Date,
  },
  { timestamps: true }
);

incidentSchema.index({ location: "2dsphere" });

module.exports = mongoose.model("Incident", incidentSchema);
