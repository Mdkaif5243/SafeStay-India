const mongoose = require("mongoose");
const config = require("./env");

async function connectDB(uri = config.mongoUri) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  mongoose.set("strictQuery", true);
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,
  });

  console.log(`[MongoDB] Connected to ${uri}`);
  return mongoose.connection;
}

module.exports = { connectDB };
