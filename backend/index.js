
const http = require("http");

// Load environment configuration before importing application modules.
const config = require("./config/env");

const { mongoose, connectDatabase } = require("./config/database");

const createApp = require("./app");
const createTelemetryService = require("./services/telemetryService");
const createMqttService = require("./services/mqttService");

const {
  evaluateAutomationRules,
} = require("./services/automationEngine");

// --------------------------------------------------
// APPLICATION CONFIGURATION
// --------------------------------------------------

const DEVICE_OFFLINE_AFTER_MS = 30 * 1000;

// --------------------------------------------------
// MQTT SERVICE
// --------------------------------------------------

let mqttService;

function publishDeviceCommand(deviceId, command) {
  return mqttService.publishDeviceCommand(
    deviceId,
    command
  );
}

// --------------------------------------------------
// TELEMETRY SERVICE
// --------------------------------------------------

const telemetryService = createTelemetryService({
  offlineAfterMs: DEVICE_OFFLINE_AFTER_MS,
  evaluateAutomationRules,
  publishDeviceCommand,
});

// --------------------------------------------------
// MQTT INITIALIZATION
// --------------------------------------------------

mqttService = createMqttService({
  url: config.MQTT_URL,
  username: config.MQTT_USERNAME,
  password: config.MQTT_PASSWORD,
  processTelemetry: telemetryService.processTelemetry,
});

// --------------------------------------------------
// EXPRESS APPLICATION
// --------------------------------------------------

const app = createApp({
  frontendOrigins: config.FRONTEND_ORIGINS,
  telemetryService,
  mqttService,
  mongoose,
  offlineAfterMs: DEVICE_OFFLINE_AFTER_MS,
});

// --------------------------------------------------
// HTTP SERVER
// --------------------------------------------------

const server = http.createServer(app);

// --------------------------------------------------
// START APPLICATION
// --------------------------------------------------

async function startServer() {
  try {
    await connectDatabase(config.MONGODB_URI);

    mqttService.start();

    await new Promise((resolve, reject) => {
      server.once("error", reject);

      server.listen(
        config.PORT,
        "0.0.0.0",
        resolve
      );
    });

    console.log("-----------------------------------");
    console.log("[CURA] API server started");
    console.log(`[CURA] Port: ${config.PORT}`);
    console.log(
      `[CURA] Environment: ${config.NODE_ENV}`
    );
    console.log(
      `[CURA] Sensor offline threshold: ${
        DEVICE_OFFLINE_AFTER_MS / 1000
      } seconds`
    );
    console.log("-----------------------------------");
  } catch (error) {
    console.error(
      "[CURA] Backend startup failed:",
      error.message
    );

    try {
      await mqttService.stop();
      await mongoose.disconnect();
    } catch (shutdownError) {
      console.error(
        "[CURA] Startup cleanup failed:",
        shutdownError.message
      );
    }

    process.exit(1);
  }
}

// --------------------------------------------------
// GRACEFUL SHUTDOWN
// --------------------------------------------------

let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;

  console.log(
    `\n[CURA] ${signal} received. Shutting down...`
  );

  try {
    // Stop accepting new HTTP connections.
    if (server.listening) {
      await new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) {
            return reject(error);
          }

          resolve();
        });
      });
    }

    // Close MQTT connection.
    await mqttService.stop();

    // Disconnect MongoDB.
    await mongoose.disconnect();

    console.log("[CURA] Shutdown complete.");

    process.exit(0);
  } catch (error) {
    console.error(
      "[CURA] Shutdown error:",
      error.message
    );

    process.exit(1);
  }
}

// --------------------------------------------------
// PROCESS SIGNALS
// --------------------------------------------------

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));

// --------------------------------------------------
// APPLICATION ENTRY POINT
// --------------------------------------------------

startServer();
