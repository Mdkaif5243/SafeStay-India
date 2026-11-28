const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");
const config = require("../config/env");

function initSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: config.clientOrigin,
      methods: ["GET", "POST"],
      credentials: true,
    },
  });

  io.use((socket, next) => {
    const token =
      socket.handshake.auth?.token ||
      (socket.handshake.headers.authorization || "").replace("Bearer ", "");

    if (!token) {
      return next(new Error("Authentication token required for Socket.IO"));
    }

    try {
      const decoded = jwt.verify(token, config.jwtSecret);
      socket.user = decoded;
      return next();
    } catch {
      return next(new Error("Invalid Socket.IO JWT token"));
    }
  });

  io.on("connection", (socket) => {
    const { role, sub } = socket.user;
    if (role === "OFFICER" || role === "FRRO_ISSUER") {
      socket.join("police");
    }
    if (role === "TOURIST" && sub) {
      socket.join(`tourist:${sub}`);
    }

    socket.on("join:police", () => {
      if (role === "OFFICER" || role === "FRRO_ISSUER") {
        socket.join("police");
      }
    });

    socket.on("disconnect", () => {});
  });

  return io;
}

module.exports = { initSocketServer };
