
const express = require("express");

function createHealthRoutes({
  mongoose,
  mqttService,
  telemetryService,
  offlineAfterMs = 30000,
}) {
  const router = express.Router();

  router.get("/", (req, res) => {
    const readings = telemetryService.getLatestReadings();

    const connectedCount = readings.filter(
      (reading) => reading.is_connected
    ).length;

    return res.json({
      status: "running",

      database_connected:
        mongoose.connection.readyState === 1,

      mqtt_connected:
        mqttService.isConnected(),

      connected_sensors: connectedCount,

      offline_after_seconds:
        offlineAfterMs / 1000,
    });
  });

  return router;
}

module.exports = createHealthRoutes;
