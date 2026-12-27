
const http = require("http");

// Load environment configuration first.
const config = require("./config/env");

const {
  mongoose,
  connectDatabase,
} = require("./config/database");

const createApp = require("./app");

const createTelemetryService = require("./services/telemetryService");
const createTelemetryHistoryService = require("./services/telemetryHistoryService");
const createAnomalyDetectionService = require("./services/anomalyDetectionService");

const createMqttService = require("./services/mqttService");
const createDemoSensorService = require("./services/demoSensorService");
const createFirmwareStorageService = require("./services/firmwareStorageService");
const createOtaService = require("./services/otaService");

const {
  evaluateAutomationRules,
} = require("./services/automationEngine");


// ==================================================
// APPLICATION CONFIGURATION
// ==================================================

const DEVICE_OFFLINE_AFTER_MS = 30 * 1000;


// ==================================================
// SERVICE REFERENCES
// ==================================================

let mqttService;
let otaService;

function publishDeviceCommand(deviceId, command) {
  return mqttService.publishDeviceCommand(
    deviceId,
    command
  );
}


// ==================================================
// TELEMETRY HISTORY SERVICE
// ==================================================

const telemetryHistoryService =
  createTelemetryHistoryService();


// ==================================================
// AI ANOMALY DETECTION SERVICE
// ==================================================

const anomalyDetectionService =
  createAnomalyDetectionService();


// ==================================================
// REAL SENSOR TELEMETRY SERVICE
// ==================================================

const telemetryService = createTelemetryService({
  offlineAfterMs: DEVICE_OFFLINE_AFTER_MS,

  evaluateAutomationRules,

  publishDeviceCommand,

  saveHistoricalReading:
    telemetryHistoryService.saveReading,

  analyzeAnomaly:
    anomalyDetectionService.analyzeReading,
});


// ==================================================
// DEMO SENSOR SERVICE
// ==================================================

const demoSensorService = createDemoSensorService({
  evaluateAutomationRules,
});


// ==================================================
// FIRMWARE STORAGE SERVICE
// ==================================================

const firmwareStorageService =
  createFirmwareStorageService({
    mongoose,
    bucketName: "curaFirmware",
  });


// ==================================================
// OTA DEPLOYMENT SERVICE
// ==================================================

otaService = createOtaService({
  firmwareStorageService,
  publishDeviceCommand,
});


// ==================================================
// OTA RECOVERY CALLBACK
// ==================================================

async function recoverOtaDeployments() {

  console.log(
    "[OTA] MQTT connected. Checking active deployments..."
  );

  try {

    const result =
      await otaService.recoverActiveDeployments();

    console.log(
      "[OTA] Deployment recovery result:",
      result
    );

  } catch (error) {

    console.error(
      "[OTA] Deployment recovery failed:",
      error.message
    );

  }
}


// ==================================================
// MQTT INITIALIZATION
// ==================================================

mqttService = createMqttService({
  url: config.MQTT_URL,

  username: config.MQTT_USERNAME,

  password: config.MQTT_PASSWORD,

  processTelemetry:
    telemetryService.processTelemetry,

  // ----------------------------------------------
  // OTA STATUS HANDLER
  // ----------------------------------------------

  processOtaStatus: (topic, message) => {

    if (!otaService) {

      console.warn(
        "[OTA] Service is not initialized."
      );

      return;
    }

    return otaService.processOtaStatus(
      topic,
      message
    );
  },

  // ----------------------------------------------
  // MQTT CONNECTION CALLBACK
  // ----------------------------------------------

  onConnect: recoverOtaDeployments,
});


// ==================================================
// EXPRESS APPLICATION
// ==================================================

const app = createApp({
  frontendOrigins: config.FRONTEND_ORIGINS,

  telemetryService,

  mqttService,

  demoSensorService,

  firmwareStorageService,

  otaService,

  mongoose,

  offlineAfterMs: DEVICE_OFFLINE_AFTER_MS,
});


// ==================================================
// HTTP SERVER
// ==================================================

const server = http.createServer(app);


// ==================================================
// START APPLICATION
// ==================================================

async function startServer() {

  try {

    // ----------------------------------------------
    // CONNECT DATABASE
    // ----------------------------------------------

    await connectDatabase(
      config.MONGODB_URI
    );

    console.log(
      "[CURA] Database connected."
    );


    // ----------------------------------------------
    // START MQTT
    // ----------------------------------------------

    mqttService.start();


    // ----------------------------------------------
    // START HTTP SERVER
    // ----------------------------------------------

    await new Promise((resolve, reject) => {

      server.once("error", reject);

      server.listen(
        config.PORT,
        "0.0.0.0",
        resolve
      );

    });


    // ----------------------------------------------
    // STARTUP LOGS
    // ----------------------------------------------

    console.log("-----------------------------------");

    console.log(
      "[CURA] API server started"
    );

    console.log(
      `[CURA] Port: ${config.PORT}`
    );

    console.log(
      `[CURA] Environment: ${config.NODE_ENV}`
    );

    console.log(
      `[CURA] Sensor offline threshold: ${
        DEVICE_OFFLINE_AFTER_MS / 1000
      } seconds`
    );

    console.log(
      "[CURA] Telemetry history service initialized."
    );

    console.log(
      "[CURA] AI anomaly detection service initialized."
    );

    console.log(
      "[CURA] Demo Sensor service initialized."
    );

    console.log(
      "[CURA] Firmware storage initialized."
    );

    console.log(
      "[CURA] OTA deployment service initialized."
    );

    console.log(
      "[CURA] OTA recovery callback registered."
    );

    console.log("-----------------------------------");

  } catch (error) {

    console.error(
      "[CURA] Backend startup failed:",
      error.message
    );

    try {

      demoSensorService.stop();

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


// ==================================================
// GRACEFUL SHUTDOWN
// ==================================================

let shuttingDown = false;

async function shutdown(signal) {

  if (shuttingDown) return;

  shuttingDown = true;

  console.log(
    `\n[CURA] ${signal} received. Shutting down...`
  );

  try {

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

    demoSensorService.stop();

    await mqttService.stop();

    await mongoose.disconnect();

    console.log(
      "[CURA] Shutdown complete."
    );

    process.exit(0);

  } catch (error) {

    console.error(
      "[CURA] Shutdown error:",
      error.message
    );

    process.exit(1);
  }
}


// ==================================================
// PROCESS SIGNALS
// ==================================================

process.once(
  "SIGINT",
  () => shutdown("SIGINT")
);

process.once(
  "SIGTERM",
  () => shutdown("SIGTERM")
);


// ==================================================
// APPLICATION ENTRY POINT
// ==================================================

startServer();
