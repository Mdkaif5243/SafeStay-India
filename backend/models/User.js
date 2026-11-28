const mongoose = require("mongoose");

const USER_ROLES = ["TOURIST", "OFFICER", "FRRO_ISSUER", "HOTEL_ISSUER"];

const userSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: USER_ROLES,
      required: true,
    },
    email: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
    },
    badgeId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    issuerAddress: {
      type: String,
      trim: true,
    },
    issuerLabel: {
      type: String,
      trim: true,
    },
  },
  { timestamps: true }
);

module.exports = {
  User: mongoose.model("User", userSchema),
  USER_ROLES,
};
