
const express = require("express");

function createReadingRoutes({
  telemetryService,
  offlineAfterMs = 30000,
}) {
  if (!telemetryService) {
    throw new Error(
      "Reading routes require a telemetryService."
    );
  }

  const router = express.Router();

  // ------------------------------------------------
  // GET ALL SENSOR READINGS
  // GET /api/readings
  // ------------------------------------------------

  router.get("/", (req, res) => {
    const now = Date.now();

    const data = telemetryService.getLatestReadings(now);

    const connectedCount = data.filter(
      (reading) => reading.is_connected
    ).length;

    return res.json({
      success: true,

      count: data.length,

      connected_count: connectedCount,

      offline_count: data.length - connectedCount,

      offline_after_seconds: offlineAfterMs / 1000,

      server_time: new Date(now).toISOString(),

      data,
    });
  });

  // ------------------------------------------------
  // GET READINGS FOR A DEVICE
  // GET /api/readings/:deviceId
  // ------------------------------------------------

  router.get("/:deviceId", (req, res) => {
    const requestedId = req.params.deviceId;

    const data = telemetryService.getReadingsForDevice(
      requestedId
    );

    if (data.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Device reading not found.",
      });
    }

    return res.json({
      success: true,

      count: data.length,

      data: data.length === 1
        ? data[0]
        : data,
    });
  });

  return router;
}

module.exports = createReadingRoutes;
