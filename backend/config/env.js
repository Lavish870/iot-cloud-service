const path = require("path");

require("dotenv").config({
  path: path.join(__dirname, "..", ".env"),
});

const PORT = Number(process.env.PORT) || 5000;

const MONGODB_URI = process.env.MONGODB_URI;

const AUTH_TOKEN_SECRET = process.env.AUTH_TOKEN_SECRET;

const FRONTEND_URL =
  process.env.FRONTEND_URL || "http://localhost:3000";

const FRONTEND_ORIGINS = FRONTEND_URL
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const NODE_ENV = process.env.NODE_ENV || "development";

const IS_PRODUCTION = NODE_ENV === "production";

const MQTT_URL = process.env.MQTT_URL;
const MQTT_USERNAME = process.env.MQTT_USERNAME;
const MQTT_PASSWORD = process.env.MQTT_PASSWORD;

// --------------------------------------------------
// GEMINI AI CONFIGURATION
// --------------------------------------------------

const GEMINI_API_KEY =
  process.env.GEMINI_API_KEY || "";

const GEMINI_MODEL =
  process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

// --------------------------------------------------
// VALIDATE REQUIRED CONFIGURATION
// --------------------------------------------------

if (!MONGODB_URI) {
  console.error(
    "[CURA] MONGODB_URI is missing in backend/.env"
  );

  process.exit(1);
}

if (
  !AUTH_TOKEN_SECRET ||
  Buffer.byteLength(AUTH_TOKEN_SECRET) < 32
) {
  console.error(
    "[CURA] AUTH_TOKEN_SECRET must be at least 32 bytes."
  );

  process.exit(1);
}

// --------------------------------------------------
// EXPORT CONFIGURATION
// --------------------------------------------------

module.exports = {
  PORT,
  MONGODB_URI,
  AUTH_TOKEN_SECRET,
  FRONTEND_URL,
  FRONTEND_ORIGINS,
  NODE_ENV,
  IS_PRODUCTION,

  MQTT_URL,
  MQTT_USERNAME,
  MQTT_PASSWORD,

  GEMINI_API_KEY,
  GEMINI_MODEL,
};