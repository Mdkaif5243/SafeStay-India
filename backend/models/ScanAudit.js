const mongoose = require("mongoose");

const scanAuditSchema = new mongoose.Schema({
  officerId: {
    type: String,
    required: true,
    index: true,
  },
  officerName: {
    type: String,
  },
  role: {
    type: String,
    required: true,
  },
  credentialId: {
    type: String,
    required: true,
    index: true,
  },
  result: {
    type: String,
    required: true,
  },
  location: {
    lat: { type: Number },
    lng: { type: Number },
  },
  timestamp: {
    type: Date,
    default: Date.now,
    index: true,
  },
});

module.exports = mongoose.model("ScanAudit", scanAuditSchema);
