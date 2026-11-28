function errorHandler(err, req, res, _next) {
  const status = err.statusCode || err.status || 500;
  const payload = {
    error: err.code || "INTERNAL_ERROR",
    message: err.message || "Unexpected server error",
  };
  if (process.env.NODE_ENV !== "production" && status >= 500) {
    console.error("[Error]", err);
  }
  res.status(status).json(payload);
}

module.exports = { errorHandler };
