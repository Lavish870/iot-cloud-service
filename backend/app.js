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
const requireAdmin = require("./middleware/adminMiddleware");
const errorHandler = require("./middleware/errorHandler");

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

  app.use(
    "/api/keys",
    requireAuth,
    createApiKeyRoutes({
      frontendOrigins,
    })
  );

  // ------------------------------------------------
  // DASHBOARD ROUTES
  // ------------------------------------------------

  app.use(
    "/api/dashboards",
    requireAuth,
    dashboardRoutes
  );

  // ------------------------------------------------
  // DEVICE CONTROL ROUTES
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
  // SENSOR READING ROUTES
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