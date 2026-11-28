const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { User } = require("../models/User");
const config = require("../config/env");
const { authenticate } = require("../middleware/auth");

const router = express.Router();

router.post("/login", async (req, res, next) => {
  try {
    const { identifier, email, badgeId, password } = req.body || {};
    const loginKey = String(email || badgeId || identifier || "").trim();

    if (!loginKey || !password) {
      return res.status(400).json({
        error: "VALIDATION_ERROR",
        message: "Email/Badge ID and password are required",
      });
    }

    const user = await User.findOne({
      $or: [{ email: loginKey.toLowerCase() }, { badgeId: loginKey }],
    });

    if (!user) {
      return res.status(401).json({
        error: "INVALID_CREDENTIALS",
        message: "Invalid credentials",
      });
    }

    const isMatch = await bcrypt.compare(String(password), user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        error: "INVALID_CREDENTIALS",
        message: "Invalid credentials",
      });
    }

    const tokenPayload = {
      sub: user._id.toString(),
      role: user.role,
      name: user.name,
      email: user.email,
      badgeId: user.badgeId,
      issuerAddress: user.issuerAddress,
      issuerLabel: user.issuerLabel,
    };

    const token = jwt.sign(tokenPayload, config.jwtSecret, {
      expiresIn: config.jwtExpiresIn,
    });

    return res.json({
      token,
      user: {
        id: user._id.toString(),
        role: user.role,
        name: user.name,
        email: user.email,
        badgeId: user.badgeId,
        issuerAddress: user.issuerAddress,
        issuerLabel: user.issuerLabel,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.get("/me", authenticate, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.sub).select("-passwordHash").lean();
    if (!user) {
      return res.status(404).json({ error: "NOT_FOUND", message: "User not found" });
    }
    return res.json({ user });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
