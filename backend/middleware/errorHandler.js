
function errorHandler(error, req, res, next) {
  console.error("[CURA API ERROR]", error.message);

  if (res.headersSent) {
    return next(error);
  }

  const statusCode =
    error.message === "Origin not allowed by CORS"
      ? 403
      : 500;

  return res.status(statusCode).json({
    success: false,
    message:
      statusCode === 403
        ? "Request origin is not allowed."
        : "Internal server error.",
  });
}

module.exports = errorHandler;
