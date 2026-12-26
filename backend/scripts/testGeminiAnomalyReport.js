const path = require("path");

// Load backend environment variables.
require("dotenv").config({
  path: path.join(__dirname, "..", ".env"),
});

const createGeminiAnomalyReportService = require(
  "../services/geminiAnomalyReportService"
);

/* =========================================================
   SYNTHETIC ANOMALY TEST
========================================================= */

const testAnomaly = {
  deviceId: "CURA-TEST-001",
  deviceName: "CURA Synthetic Test Device",

  sensorId: "TEST-TEMP-01",
  sensorName: "Temperature Test Sensor",

  metricKey: "temperature_c",
  metricLabel: "Temperature",
  unit: "°C",

  observedValue: 42,
  baselineMedian: 25,

  anomalyScore: 11.45,
  modifiedZScore: 11.45,

  sampleCount: 50,

  direction: "high",
  severity: "critical",

  occurrences: 1,

  detectedAt: new Date().toISOString(),
};

/* =========================================================
   RUN TEST
========================================================= */

async function runTest() {
  console.log("\n===================================");
  console.log(" CURA GEMINI API TEST");
  console.log("===================================\n");

  if (!process.env.GEMINI_API_KEY) {
    console.error(
      "[TEST] GEMINI_API_KEY is missing in backend/.env"
    );

    process.exitCode = 1;
    return;
  }

  console.log("[TEST] Synthetic anomaly prepared.");

  console.log("[TEST] Model:", 
    process.env.GEMINI_MODEL || "gemini-3.5-flash-lite"
  );

  console.log("[TEST] Sending request to Gemini...\n");

  const geminiService =
    createGeminiAnomalyReportService();

  try {
    const report = await geminiService.generateReport(
      testAnomaly
    );

    console.log("\n===================================");
    console.log(" GEMINI REPORT GENERATED SUCCESSFULLY");
    console.log("===================================\n");

    console.log(
      JSON.stringify(report, null, 2)
    );

    console.log("\n===================================");
    console.log(" TEST COMPLETED");
    console.log("===================================\n");

  } catch (error) {
    console.error("\n===================================");
    console.error(" GEMINI TEST FAILED");
    console.error("===================================\n");

    console.error("Error:", error.message);

    if (error.status || error.statusCode) {
      console.error(
        "HTTP Status:",
        error.status || error.statusCode
      );
    }

    process.exitCode = 1;
  }
}

runTest();