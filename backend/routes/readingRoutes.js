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
  // GET SENSOR READINGS
  // GET /api/readings
  //
  // ADMIN: All active registered devices.
  // USER: Only devices owned by the authenticated user.
  // --------------------------------------------------

  router.get("/", async (req, res, next) => {
    try {
      const isAdmin = req.user?.role === "admin";

      const deviceQuery = {
        status: "active",
      };

      // Consumers can only access their own devices.
      // Admins can monitor all active registered devices.
      if (!isAdmin) {
        deviceQuery.owner = req.auth.userId;
      }

      const ownedDevices = await Device.find(deviceQuery)
        .select("deviceId")
        .lean();

      const allowedDeviceIds = new Set(
        ownedDevices.map((device) => device.deviceId)
      );

      const now = Date.now();

      // Get the latest readings from MQTT telemetry.
      const allReadings =
        telemetryService.getLatestReadings(now);

      // Filter readings based on account permissions.
      const data = allReadings.filter((reading) =>
        allowedDeviceIds.has(reading.device_id)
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
  // GET READINGS FOR A PARTICULAR DEVICE
  // GET /api/readings/:deviceId
  // --------------------------------------------------

  router.get("/:deviceId", async (req, res, next) => {
    try {
      const requestedId = req.params.deviceId;

      const isAdmin = req.user?.role === "admin";

      const deviceQuery = {
        deviceId: requestedId,
        status: "active",
      };

      // Non-admin users must own the requested device.
      if (!isAdmin) {
        deviceQuery.owner = req.auth.userId;
      }

      const device = await Device.findOne(deviceQuery)
        .select("deviceId")
        .lean();

      if (!device) {
        return res.status(404).json({
          success: false,
          message: "Device not found or access denied.",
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