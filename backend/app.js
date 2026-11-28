const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const config = require("./config/env");
const { errorHandler } = require("./middleware/errorHandler");

const authRoutes = require("./routes/auth.routes");
const govRoutes = require("./routes/gov.routes");
const touristRoutes = require("./routes/tourist.routes");
const verifyRoutes = require("./routes/verify.routes");
const locationRoutes = require("./routes/location.routes");
const sosRoutes = require("./routes/sos.routes");

function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: [config.clientOrigin, 'http://localhost:5173', 'http://localhost:5174', 'http://127.0.0.1:5173', 'http://127.0.0.1:5174'],
      credentials: true,
    })
  );
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/v1/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "safestay-india-backend",
      contractAddress: config.contract.address,
      timestamp: new Date().toISOString(),
    });
  });

  app.use("/api/v1/auth", authRoutes);
  app.use("/api/v1/gov", govRoutes);
  app.use("/api/v1/tourist", touristRoutes);
  app.use("/api/v1/verify", verifyRoutes);
  app.use("/api/v1", locationRoutes);
  app.use("/api/v1", sosRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: "NOT_FOUND", message: "API route not found" });
  });

  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
