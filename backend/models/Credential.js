const mongoose = require("mongoose");

const credentialSchema = new mongoose.Schema(
  {
    credentialId: {
      type: String,
      unique: true,
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    encryptedPii: {
      name: { type: String, required: true },
      passportOrId: { type: String, required: true },
      nationality: { type: String, required: true },
      emergencyContact: { type: String, required: true },
      salt: { type: String, required: true },
    },
    credentialHash: {
      type: String,
      unique: true,
      required: true,
      index: true,
    },
    issuerAddress: {
      type: String,
      required: true,
    },
    issuerName: {
      type: String,
      required: true,
    },
    txHash: {
      type: String,
      required: true,
    },
    validUntil: {
      type: Number,
      required: true,
    },
    revoked: {
      type: Boolean,
      default: false,
    },
    liveTrackingOptIn: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Credential", credentialSchema);
