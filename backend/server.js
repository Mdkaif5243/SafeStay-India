const http = require("http");
const config = require("./config/env");
const { connectDB } = require("./config/db");
const { createApp } = require("./app");
const { initSocketServer } = require("./sockets");

async function startServer() {
  await connectDB();

  const app = createApp();
  const httpServer = http.createServer(app);
  const io = initSocketServer(httpServer);
  app.set("io", io);

  httpServer.listen(config.port, () => {
    console.log(`[SafeStay Backend] Listening on http://127.0.0.1:${config.port}`);
    console.log(`[SafeStay Backend] Registry Contract: ${config.contract.address}`);
  });
}

startServer().catch((err) => {
  console.error("[SafeStay Backend] Startup failed:", err);
  process.exit(1);
});
