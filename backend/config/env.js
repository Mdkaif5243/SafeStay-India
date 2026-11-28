const path = require("path");
const fs = require("fs");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, "../.env") });

function loadContractConfig() {
  const contractPath = path.resolve(__dirname, "./contract.json");
  if (!fs.existsSync(contractPath)) {
    throw new Error(`Missing contract artifact at ${contractPath}. Run Phase 1 deploy first.`);
  }
  return JSON.parse(fs.readFileSync(contractPath, "utf8"));
}

const config = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || "development",
  mongoUri: process.env.MONGO_URI || "mongodb://127.0.0.1:27017/safestay",
  hardhatRpcUrl: process.env.HARDHAT_RPC_URL || "http://127.0.0.1:8545",
  frroPrivateKey: process.env.FRRO_PRIVATE_KEY || "",
  hotelPrivateKey: process.env.HOTEL_PRIVATE_KEY || "",
  piiEncryptionKey: process.env.PII_ENCRYPTION_KEY || "",
  jwtSecret: process.env.JWT_SECRET || "safestay_dev_fallback_secret",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "12h",
  captchaSecret: process.env.CAPTCHA_SECRET || process.env.JWT_SECRET || "safestay_captcha_secret",
  aiEngineUrl: process.env.AI_ENGINE_URL || "http://127.0.0.1:8000",
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  contract: loadContractConfig(),
};

module.exports = config;
