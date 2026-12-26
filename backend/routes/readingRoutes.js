const express = require("express");
const Device = require("../models/device");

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

  // --------------------------------------------------
  // GET ALL SENSOR READINGS FOR THE SIGNED-IN USER
  // GET /api/readings
  // --------------------------------------------------

  router.get("/", async (req, res, next) => {
    try {
      const ownerId = req.auth.userId;
      const now = Date.now();

      // Find devices belonging to the authenticated user.
      const ownedDevices = await Device.find({
        owner: ownerId,
        status: { $ne: "disabled" },
      })
        .select("deviceId")
        .lean();

      const ownedDeviceIds = new Set(
        ownedDevices.map((device) => device.deviceId)
      );

      // Telemetry is stored in a global in-memory Map.
      // Filter readings using the authenticated user's devices.
      const data = telemetryService
        .getLatestReadings(now)
        .filter((reading) =>
          ownedDeviceIds.has(reading.device_id)
        );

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
    } catch (error) {
      return next(error);
    }
  });

  // --------------------------------------------------
  // GET READINGS FOR ONE DEVICE OWNED BY THE USER
  // GET /api/readings/:deviceId
  // --------------------------------------------------

  router.get("/:deviceId", async (req, res, next) => {
    try {
      const requestedId = req.params.deviceId;

      // Verify device ownership before retrieving telemetry.
      const device = await Device.findOne({
        deviceId: requestedId,
        owner: req.auth.userId,
        status: { $ne: "disabled" },
      })
        .select("deviceId")
        .lean();

      if (!device) {
        return res.status(404).json({
          success: false,
          message: "Device not found in your account.",
        });
      }

      const data = telemetryService.getReadingsForDevice(
        requestedId
      );

      if (data.length === 0) {
        return res.status(404).json({
          success: false,
          message: "No sensor readings found for this device.",
        });
      }

      return res.json({
        success: true,

        count: data.length,

        data: data.length === 1
          ? data[0]
          : data,
      });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

module.exports = createReadingRoutes;