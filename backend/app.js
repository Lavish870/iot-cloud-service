const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");

const authRoutes = require("./routes/authRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");

const createDeviceControlRoutes = require("./routes/deviceControlRoutes");
const createReadingRoutes = require("./routes/readingRoutes");
const createAnomalyRoutes = require("./routes/anomalyRoutes");
const createHealthRoutes = require("./routes/healthRoutes");
const createAdminRoutes = require("./routes/adminRoutes");
const createApiKeyRoutes = require("./routes/apiKeyRoutes");
const createFirmwareRoutes = require("./routes/firmwareRoutes");
const createOtaRoutes = require("./routes/otaRoutes");
const createAdminDeviceRoutes = require("./routes/adminDeviceRoutes");

const { requireAuth } = require("./middleware/authMiddleware");

const {
  authenticateApiKey,
  requireApiKeyScope,
} = require("./middleware/apiKeyAuthMiddleware");

const requireAdmin = require("./middleware/adminMiddleware");
const errorHandler = require("./middleware/errorHandler");

// ------------------------------------------------
// API KEY USER CONTEXT
// ------------------------------------------------
// Existing route handlers expect req.auth.userId.
// API Key middleware provides req.apiAuth.ownerId.
//
// This adapter allows both authentication methods
// to reuse the same route logic safely.
// ------------------------------------------------

function attachApiKeyIdentity(req, res, next) {
  const ownerId = req.apiAuth?.ownerId;

  if (!ownerId) {
    return res.status(401).json({
      success: false,
      message: "API key authentication required.",
    });
  }

  req.auth = {
    userId: ownerId,
  };

  next();
}

// ------------------------------------------------
// API KEY CONTROL ENDPOINT ALLOWLIST
// ------------------------------------------------
// API keys with control:devices permission can:
// 1. List their own devices.
// 2. Send commands to their own devices.
//
// Automation management remains available only
// through the existing authenticated dashboard API.
// ------------------------------------------------

function allowApiKeyControlEndpoints(req, res, next) {
  const isDeviceList =
    req.method === "GET" &&
    req.path === "/devices";

  const isDeviceCommand =
    req.method === "POST" &&
    /^\/devices\/[a-zA-Z0-9_-]{1,64}\/commands$/.test(
      req.path
    );

  if (!isDeviceList && !isDeviceCommand) {
    return res.status(404).json({
      success: false,
      message: "API endpoint not available.",
    });
  }

  next();
}

function createApp({
  frontendOrigins = [],
  telemetryService,
  mqttService,
  demoSensorService,
  firmwareStorageService,
  otaService,
  mongoose,
  offlineAfterMs = 30000,
}) {
  const app = express();

  // ------------------------------------------------
  // GLOBAL MIDDLEWARE
  // ------------------------------------------------

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || frontendOrigins.includes(origin)) {
          return callback(null, true);
        }

        return callback(
          new Error("Origin not allowed by CORS")
        );
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  // ------------------------------------------------
  // AUTHENTICATION ROUTES
  // ------------------------------------------------

  app.use("/api/auth", authRoutes);

  // ------------------------------------------------
  // API KEY MANAGEMENT
  // ------------------------------------------------
  // These routes still require normal user login.
  // Users manage their own API keys through the UI.
  // ------------------------------------------------

  app.use(
    "/api/keys",
    requireAuth,
    createApiKeyRoutes({
      frontendOrigins,
    })
  );

  // ------------------------------------------------
  // JWT DASHBOARD ROUTES
  // ------------------------------------------------

  app.use(
    "/api/dashboards",
    requireAuth,
    dashboardRoutes
  );

  // ------------------------------------------------
  // JWT DEVICE CONTROL ROUTES
  // ------------------------------------------------

  app.use(
    "/api/control",
    requireAuth,
    createDeviceControlRoutes({
      getDevices: telemetryService.getDeviceSnapshots,
      isDeviceOnline: telemetryService.isDeviceOnline,
      publishDeviceCommand: mqttService.publishDeviceCommand,
    })
  );

  // ------------------------------------------------
  // JWT SENSOR READING ROUTES
  // ------------------------------------------------

  app.use(
    "/api/readings",
    requireAuth,
    createReadingRoutes({
      telemetryService,
      offlineAfterMs,
    })
  );

  // ------------------------------------------------
  // API KEY SENSOR READING ROUTES
  // ------------------------------------------------
  // GET /api/v1/readings
  // GET /api/v1/readings/history
  // GET /api/v1/readings/:deviceId
  //
  // Requires: read:readings
  // ------------------------------------------------

  app.use(
    "/api/v1/readings",
    authenticateApiKey,
    requireApiKeyScope("read:readings"),
    attachApiKeyIdentity,
    createReadingRoutes({
      telemetryService,
      offlineAfterMs,
    })
  );

  // ------------------------------------------------
  // API KEY DEVICE CONTROL ROUTES
  // ------------------------------------------------
  // GET /api/v1/control/devices
  //
  // POST /api/v1/control/devices/:deviceId/commands
  //
  // Requires: control:devices
  //
  // Automation endpoints are intentionally excluded.
  // ------------------------------------------------

  app.use(
    "/api/v1/control",
    authenticateApiKey,
    requireApiKeyScope("control:devices"),
    attachApiKeyIdentity,
    allowApiKeyControlEndpoints,
    createDeviceControlRoutes({
      getDevices: telemetryService.getDeviceSnapshots,
      isDeviceOnline: telemetryService.isDeviceOnline,
      publishDeviceCommand: mqttService.publishDeviceCommand,
    })
  );

  // ------------------------------------------------
  // ANOMALY DETECTION AND AI REPORT ROUTES
  // ------------------------------------------------

  app.use(
    "/api/anomalies",
    requireAuth,
    createAnomalyRoutes()
  );

  // ------------------------------------------------
  // ADMIN FIRMWARE MANAGEMENT
  // ------------------------------------------------

  app.use(
    "/api/admin/firmware",
    requireAuth,
    requireAdmin,
    createFirmwareRoutes({
      firmwareStorageService,
    })
  );

  // ------------------------------------------------
  // ADMIN DEVICE REGISTRATION AND ASSIGNMENT
  // ------------------------------------------------

  app.use(
    "/api/admin/devices",
    requireAuth,
    requireAdmin,
    createAdminDeviceRoutes({
      isDeviceOnline: telemetryService.isDeviceOnline,
    })
  );

  // ------------------------------------------------
  // CONSUMER OTA ROUTES
  // ------------------------------------------------

  app.use(
    "/api/ota",
    requireAuth,
    createOtaRoutes({
      otaService,
      isDeviceOnline: telemetryService.isDeviceOnline,
    })
  );

  // ------------------------------------------------
  // OTHER ADMIN ROUTES
  // ------------------------------------------------

  app.use(
    "/api/admin",
    requireAuth,
    requireAdmin,
    createAdminRoutes({
      demoSensorService,
    })
  );

  // ------------------------------------------------
  // HEALTH CHECK
  // ------------------------------------------------

  app.use(
    "/api/health",
    createHealthRoutes({
      mongoose,
      mqttService,
      telemetryService,
      offlineAfterMs,
    })
  );

  // ------------------------------------------------
  // CENTRAL ERROR HANDLER
  // ------------------------------------------------

  app.use(errorHandler);

  return app;
}

module.exports = createApp;