const path = require("path");

require("dotenv").config({
  path: path.join(__dirname, "..", ".env"),
});

const config = require("../config/env");

const {
  connectDatabase,
  mongoose,
} = require("../config/database");

const Device = require("../models/device");

const TelemetryReading = require(
  "../models/telemetryReading"
);

const AnomalyEvent = require(
  "../models/anomalyEvent"
);

const createAnomalyDetectionService = require(
  "../services/anomalyDetectionService"
);

/* =========================================================
   TEST CONFIGURATION
========================================================= */

const TEST_SENSOR_NAME = "CURA AI Integration Test";

/* =========================================================
   RUN END-TO-END TEST
========================================================= */

async function runTest() {
  let dbConnected = false;
  let testOwner = null;
  let testDeviceId = null;
  let testSensorId = null;
  let eventId = null;
  let keepTestData = false;

  try {
    console.log("\n===================================");
    console.log(" CURA ANOMALY PIPELINE TEST");
    console.log("===================================\n");

    // ------------------------------------------------
    // CONNECT DATABASE
    // ------------------------------------------------

    await connectDatabase(config.MONGODB_URI);
    dbConnected = true;

    // ------------------------------------------------
    // FIND AN EXISTING ACTIVE DEVICE
    // ------------------------------------------------

    const device = await Device.findOne({
      deviceId: "esp8266-001",
      status: "active",
    })
      .select("owner deviceId name")
      .lean();

    if (!device) {
      throw new Error(
        "Active device esp8266-001 not found. Check device registration."
      );
    }

    testOwner = device.owner;
    testDeviceId = device.deviceId;

    testSensorId = `CURA-AI-TEST-${Date.now()}`;

    console.log("[TEST] Device found:", testDeviceId);

    // ------------------------------------------------
    // CREATE 25 SYNTHETIC HISTORICAL READINGS
    // ------------------------------------------------

    const now = Date.now();

    const baselineReadings = Array.from(
      { length: 25 },
      (_, index) => {
        const variation = (index % 3 - 1) * 0.1;

        return {
          owner: testOwner,

          deviceId: testDeviceId,

          deviceName: device.name,

          sensorId: testSensorId,

          sensorName: TEST_SENSOR_NAME,

          metrics: {
            temperature_c: 25 + variation,
          },

          receivedAt: new Date(
            now - (25 - index) * 60000
          ),
        };
      }
    );

    await TelemetryReading.insertMany(
      baselineReadings
    );

    console.log(
      "[TEST] 25 synthetic baseline readings inserted."
    );

    // ------------------------------------------------
    // CREATE SYNTHETIC ABNORMAL READING
    // ------------------------------------------------

    const abnormalReading = {
      device_id: testDeviceId,

      device_name: device.name,

      sensor_id: testSensorId,

      sensor: TEST_SENSOR_NAME,

      temperature_c: 42,

      received_at: new Date(
        now + 5000
      ).toISOString(),
    };

    console.log(
      "[TEST] Abnormal temperature:",
      abnormalReading.temperature_c,
      "°C"
    );

    // ------------------------------------------------
    // RUN ACTUAL ANOMALY DETECTION SERVICE
    // ------------------------------------------------

    const anomalyDetectionService =
      createAnomalyDetectionService();

    console.log(
      "\n[TEST] Running statistical anomaly detection...\n"
    );

    const detectionResult =
      await anomalyDetectionService.analyzeReading(
        abnormalReading
      );

    console.log(
      "[TEST] Detection result:",
      JSON.stringify(detectionResult, null, 2)
    );

    if (detectionResult.anomalyCount < 1) {
      throw new Error(
        "Synthetic anomaly was not detected."
      );
    }

    // ------------------------------------------------
    // FIND CREATED MONGODB EVENT
    // ------------------------------------------------

    const event = await AnomalyEvent.findOne({
      owner: testOwner,

      deviceId: testDeviceId,

      sensorId: testSensorId,

      metricKey: "temperature_c",

      status: "active",
    });

    if (!event) {
      throw new Error(
        "Anomaly event was not saved in MongoDB."
      );
    }

    eventId = event._id;

    console.log(
      "\n[TEST] MongoDB anomaly event created:",
      String(eventId)
    );

    // ------------------------------------------------
    // WAIT FOR GEMINI REPORT
    // ------------------------------------------------

    console.log(
      "\n[TEST] Waiting for Gemini report..."
    );

    const timeoutAt = Date.now() + 60000;

    let finalEvent = null;

    while (Date.now() < timeoutAt) {
      finalEvent = await AnomalyEvent.findById(eventId)
        .lean();

      const reportStatus =
        finalEvent?.aiReport?.status;

      console.log(
        "[TEST] Report status:",
        reportStatus
      );

      if (
        reportStatus === "generated" ||
        reportStatus === "failed"
      ) {
        break;
      }

      await new Promise((resolve) =>
        setTimeout(resolve, 1500)
      );
    }

    // ------------------------------------------------
    // CHECK FINAL REPORT
    // ------------------------------------------------

    if (
      !finalEvent ||
      !["generated", "failed"].includes(
        finalEvent.aiReport?.status
      )
    ) {
      keepTestData = true;

      throw new Error(
        `Gemini report timed out. Test event ID: ${eventId}. Test records have been preserved for debugging.`
      );
    }

    if (finalEvent.aiReport.status === "generated") {
      console.log(
        "\n==================================="
      );

      console.log(
        " COMPLETE ANOMALY PIPELINE SUCCESS"
      );

      console.log(
        "===================================\n"
      );

      console.log(
        JSON.stringify(
          {
            eventId: String(eventId),

            anomaly: {
              observedValue: finalEvent.observedValue,
              baseline: finalEvent.baselineMedian,
              severity: finalEvent.severity,
            },

            aiReport: finalEvent.aiReport,
          },
          null,
          2
        )
      );

    } else {
      console.error(
        "\n[TEST] Anomaly was detected and stored, but Gemini report generation failed."
      );

      console.error(
        finalEvent.aiReport.errorMessage
      );

      process.exitCode = 1;
    }

  } catch (error) {
    console.error(
      "\n[TEST] Pipeline test failed:",
      error.message
    );

    process.exitCode = 1;

  } finally {

    // ------------------------------------------------
    // CLEAN UP SYNTHETIC TEST DATA
    // ------------------------------------------------

    if (
      dbConnected &&
      !keepTestData &&
      testOwner &&
      testDeviceId &&
      testSensorId
    ) {
      console.log(
        "\n[TEST] Cleaning up synthetic test records..."
      );

      await Promise.all([
        TelemetryReading.deleteMany({
          owner: testOwner,
          deviceId: testDeviceId,
          sensorId: testSensorId,
        }),

        ...(eventId
          ? [
              AnomalyEvent.deleteOne({
                _id: eventId,
              }),
            ]
          : []),
      ]);

      console.log(
        "[TEST] Synthetic records cleaned up."
      );
    } else if (keepTestData) {
      console.log(
        "[TEST] Test records preserved for debugging:",
        String(eventId)
      );
    }

    if (dbConnected) {
      await mongoose.disconnect();
    }

    console.log("\n[TEST] Test process finished.");
  }
}

runTest();